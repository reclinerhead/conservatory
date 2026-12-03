"""Garden visualizer spike: one photo of a bare bed, one sentence of what to
plant, one rendered photo back. Hand-run, throwaway, nothing here is product.

    .venv/bin/python spikes/garden/render.py spikes/garden/photos/garage.jpg \
        "a row of zinnias in mixed colours with shasta daisies behind them"

    --model   a gateway slug (default google/gemini-nano-banana-2.1); repeat
              the flag to render the same prompt on several models
    --poly    "x,y x,y x,y ..." in pixels of the photo as sent (long side
              1536, 0,0 is top left): where plants may appear. Repeat the flag
              for several areas. With one, everything outside is pasted back
              from the original, so the house cannot drift; the raw render is
              kept too. --mask-only writes the overlay and stops, to check it.

The key is AI_GATEWAY_API_KEY from the shell, else VERCEL_OIDC_TOKEN from the
shell or the repo's .env.local. Results land in spikes/garden/out/ (ignored).
"""

from __future__ import annotations

import argparse
import base64
import io
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request
import uuid
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageOps

try:  # phone photos are often HEIC
    import pillow_heif

    pillow_heif.register_heif_opener()
except ImportError:
    pass

BASE = "https://ai-gateway.vercel.sh/v1"
HERE = Path(__file__).resolve().parent
OUT = HERE / "out"
LONG_SIDE = 1536
TIMEOUT_S = 300

FRAME = (
    "Edit this photograph. Keep the camera angle, the building, its windows and "
    "doors, the pavement, the lawn and the lighting exactly as they are. Change "
    "only the planting: {what} Show the plants at mature midsummer size, rooted "
    "in the ground at realistic spacing, photorealistic, lit as the photo is lit."
)

# The models that take a mask on /images/edits; the others are sent the photo alone.
TAKES_MASK = {"bfl/flux-pro-1.0-fill", "openai/gpt-image-2"}


def key() -> str:
    for name in ("AI_GATEWAY_API_KEY", "VERCEL_OIDC_TOKEN"):
        if os.environ.get(name):
            return os.environ[name]
    env = HERE.parents[1] / ".env.local"
    if env.exists():
        for name in ("AI_GATEWAY_API_KEY", "VERCEL_OIDC_TOKEN"):
            m = re.search(rf'^{name}="?([^"\n]+)"?', env.read_text(), re.M)
            if m:
                return m.group(1)
    sys.exit("no key: set AI_GATEWAY_API_KEY in this shell")


def post(path: str, body: bytes, content_type: str) -> dict:
    req = urllib.request.Request(
        BASE + path,
        data=body,
        headers={"Authorization": f"Bearer {key()}", "Content-Type": content_type},
    )
    try:
        with urllib.request.urlopen(req, timeout=TIMEOUT_S) as r:
            return json.load(r)
    except urllib.error.HTTPError as e:
        sys.exit(f"{path} answered {e.code}: {e.read().decode(errors='replace')[:600]}")


def png(img: Image.Image) -> bytes:
    buf = io.BytesIO()
    img.save(buf, "PNG")
    return buf.getvalue()


def via_chat(model: str, prompt: str, photo: Image.Image) -> tuple[bytes, dict]:
    """Multimodal chat models (Gemini): the photo in, an image out."""
    uri = "data:image/png;base64," + base64.b64encode(png(photo)).decode()
    reply = post(
        "/chat/completions",
        json.dumps(
            {
                "model": model,
                "modalities": ["text", "image"],
                "stream": False,
                "messages": [
                    {
                        "role": "user",
                        "content": [
                            {"type": "text", "text": prompt},
                            {"type": "image_url", "image_url": {"url": uri}},
                        ],
                    }
                ],
            }
        ).encode(),
        "application/json",
    )
    msg = reply["choices"][0]["message"]
    images = msg.get("images") or []
    if not images:
        sys.exit(f"{model} sent no image, only: {str(msg.get('content'))[:400]}")
    return base64.b64decode(images[0]["image_url"]["url"].split(",", 1)[1]), reply.get("usage", {})


def via_edits(model: str, prompt: str, photo: Image.Image, mask: Image.Image | None) -> tuple[bytes, dict]:
    """Image-only models (FLUX, GPT Image): multipart to /images/edits."""
    boundary = uuid.uuid4().hex
    parts: list[bytes] = []
    for name, value in (("model", model), ("prompt", prompt)):
        parts.append(f'--{boundary}\r\nContent-Disposition: form-data; name="{name}"\r\n\r\n{value}\r\n'.encode())
    files = [("image", "source.png", png(photo))]
    if mask is not None:
        files.append(("mask", "mask.png", png(mask)))
    for name, filename, data in files:
        parts.append(
            f'--{boundary}\r\nContent-Disposition: form-data; name="{name}"; filename="{filename}"\r\n'
            f"Content-Type: image/png\r\n\r\n".encode()
            + data
            + b"\r\n"
        )
    parts.append(f"--{boundary}--\r\n".encode())
    reply = post("/images/edits", b"".join(parts), f"multipart/form-data; boundary={boundary}")
    return base64.b64decode(reply["data"][0]["b64_json"]), reply.get("usage", {})


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("photo", type=Path)
    ap.add_argument("what", help="what to plant, in plain words")
    ap.add_argument("--model", action="append")
    ap.add_argument("--poly", action="append", help='"x,y x,y x,y": an area plants may appear in')
    ap.add_argument("--mask-only", action="store_true")
    ap.add_argument("--raw-prompt", action="store_true", help="send the words as they are, without the framing")
    args = ap.parse_args()

    photo = ImageOps.exif_transpose(Image.open(args.photo)).convert("RGB")
    photo.thumbnail((LONG_SIDE, LONG_SIDE))
    w, h = photo.size
    prompt = args.what if args.raw_prompt else FRAME.format(what=args.what)

    OUT.mkdir(exist_ok=True)
    stamp = time.strftime("%H%M%S")
    photo.save(OUT / f"{args.photo.stem}-{stamp}-0-original.jpg", quality=92)

    area = None  # white where plants may appear
    api_mask = None
    if args.poly:
        area = Image.new("L", (w, h), 0)
        draw = ImageDraw.Draw(area)
        for poly in args.poly:
            draw.polygon([tuple(float(v) for v in pt.split(",")) for pt in poly.split()], fill=255)
        # The edits endpoint's convention: transparent pixels are the ones to replace.
        api_mask = Image.new("RGBA", (w, h), (255, 255, 255, 255))
        api_mask.putalpha(area.point(lambda v: 255 - v))
        overlay = Image.composite(Image.blend(photo, Image.new("RGB", (w, h), (255, 0, 160)), 0.45), photo, area)
        overlay.save(OUT / f"{args.photo.stem}-{stamp}-0-mask.jpg", quality=88)
        print(f"  {OUT / f'{args.photo.stem}-{stamp}-0-mask.jpg'}")
    if args.mask_only:
        return

    for model in args.model or ["google/gemini-nano-banana-2.1"]:
        started = time.monotonic()
        if model.startswith("google/"):
            data, usage = via_chat(model, prompt, photo)
        else:
            data, usage = via_edits(model, prompt, photo, api_mask if model in TAKES_MASK else None)
        took = time.monotonic() - started
        slug = model.split("/", 1)[1]
        render = Image.open(io.BytesIO(data)).convert("RGB")
        raw = OUT / f"{args.photo.stem}-{stamp}-{slug}-raw.jpg"
        render.save(raw, quality=92)
        print(f"{model}: {took:.0f}s, came back {render.size[0]}x{render.size[1]} (sent {w}x{h}), usage {usage}")
        print(f"  {raw}")
        if area:
            # Outside the planting area the original's own pixels, with a soft edge.
            soft = area.filter(ImageFilter.GaussianBlur(8))
            kept = OUT / f"{args.photo.stem}-{stamp}-{slug}-composited.jpg"
            Image.composite(render.resize((w, h)), photo, soft).save(kept, quality=92)
            print(f"  {kept}")


if __name__ == "__main__":
    main()
