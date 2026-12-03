"""The Garden planner's painting (#136): an image model paints the plants a
gardener chose onto their photo of a bed.

The web app inserts a garden_pictures row in state queued, carrying a
snapshot of the plan (where the bed is in the photo, and each plant's name,
binomial, kind, height and note), and answers at once; it never calls the
model. Fern takes the oldest queued picture on an idle tick, after a queued
health check and ahead of the thumbnail sweep, enrichment and care sheets,
because someone pressed a button and is watching the page. It sends the
spot's chosen photo at 1536 px on its long side with the prompt, and stores
the image that comes back as a JPEG with a thumbnail.

One attempt per picture. A call that fails, or a reply with no image in it,
is one loud line and a row in state failed with the reason; nothing retries
it, and the gardener can paint again. Fern never starts a picture itself.

The call is the Vercel AI Gateway's chat completions endpoint with
modalities text and image: a second call shape beside llm.py's Messages call,
which cannot return an image. urllib again, so Fern's venv gains nothing.
The model is CONSERVATORY_GARDEN_MODEL. Each picture's model, prompt version
and cost are on its row and in the journal.

Everything that decides something is pure and tested (build_prompt,
payload, parse_reply, worklist); the call is a parameter the tests replace.
"""

from __future__ import annotations

import base64
import io
import json
import logging
import os
import re
import sqlite3
import time
import urllib.error
import urllib.request
import uuid
from collections.abc import Callable, Mapping
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path

from PIL import Image, ImageOps

from . import care, llm, plantnet
from .queue import iso

log = logging.getLogger("fern")

PROMPT_PATH = Path(__file__).with_name("prompts") / "garden_picture.md"
MODEL_VAR = "CONSERVATORY_GARDEN_MODEL"
DEFAULT_MODEL = "google/gemini-3-pro-image"
GATEWAY_URL = f"https://{llm.GATEWAY_HOST}/v1/chat/completions"
TIMEOUT_S = 180
# The photo goes to the model at this size on its long side, re-encoded in
# memory for the request alone. The stored photo is never touched.
LONG_SIDE = 1536
GARDEN_DIR = "garden"


class PaintError(Exception):
    """No picture came back. The message is the journal's words."""


@dataclass
class Painting:
    image: bytes  # as the model sent it: PNG or JPEG
    cost: float | None  # dollars, when the gateway said
    images: int  # how many images the reply carried


GenerateFn = Callable[[llm.Config, str, bytes], Painting]


# ----------------------------------------------------------------------------
# Pure
# ----------------------------------------------------------------------------


def config(environ: Mapping[str, str] | None = None) -> llm.Config | None:
    """The gateway key and the painting model from the environment, or None when there is no key."""
    env = os.environ if environ is None else environ
    key = (env.get("AI_GATEWAY_API_KEY") or "").strip()
    if not key:
        return None
    return llm.Config(key=key, model=(env.get(MODEL_VAR) or "").strip() or DEFAULT_MODEL)


def _clean(v: object) -> str:
    """Text on one line, or the empty string for anything that is not text."""
    return re.sub(r"\s+", " ", v).strip() if isinstance(v, str) else ""


def plant_line(plant: object) -> str | None:
    """One plant of the plan as the prompt lists it, or None for an entry with no name.

    "- Purple coneflower (Echinacea purpurea): perennial, 2 to 4 ft tall. The owner says: at the back."
    A plant typed by hand has only its name, and the line says so, so the
    model does not take the missing facts for a mistake."""
    if not isinstance(plant, dict):
        return None
    name = _clean(plant.get("name"))
    if not name:
        return None
    scientific = _clean(plant.get("scientific"))
    facts = [t for t in (_clean(plant.get("kind")), _clean(plant.get("height"))) if t]
    line = f"- {name}" + (f" ({scientific})" if scientific else "")
    line += f": {', '.join(facts)}." if facts else ": the owner's own name for it; paint the plant usually sold under that name."
    note = _clean(plant.get("note"))
    return line + (f" The owner says: {note}" if note else " No note: put it wherever suits it.")


def build_prompt(instructions: str, plan: object) -> str:
    """The text sent with the photo: the instructions, then this plan.

    plan is the snapshot the web app stored: description (where the bed is,
    the owner's words) and plants (each a name and, from the plant list, its
    binomial, kind and height, with the owner's note). Raises ValueError for
    a plan with no description or no plants, which the route never stores."""
    if not isinstance(plan, dict):
        raise ValueError("the plan is not an object")
    description = _clean(plan.get("description"))
    if not description:
        raise ValueError("the plan does not say where the bed is")
    plants = plan.get("plants")
    lines = [line for line in (plant_line(p) for p in plants) if line] if isinstance(plants, list) else []
    if not lines:
        raise ValueError("the plan has no plants")
    return (
        instructions.strip()
        + "\n\nWhere the bed is in the photograph, in the owner's words (between the marks):\n<<<\n"
        + description
        + "\n>>>\n\nWhat to plant there:\n"
        + "\n".join(lines)
    )


def payload(model: str, prompt: str, photo: bytes) -> dict:
    """Exactly what leaves the box: the model, both output kinds asked for, the prompt and the photo as a data URI."""
    uri = "data:image/jpeg;base64," + base64.standard_b64encode(photo).decode("ascii")
    return {
        "model": model,
        "modalities": ["text", "image"],
        "stream": False,
        "messages": [{"role": "user", "content": [{"type": "text", "text": prompt}, {"type": "image_url", "image_url": {"url": uri}}]}],
    }


def _cost(body: dict) -> float | None:
    """What the gateway says the call cost, in dollars, or None. Its chat
    completions docs do not name the field, so this looks where its replies
    have carried one and the row keeps NULL when none is there."""
    usage = body.get("usage") if isinstance(body.get("usage"), dict) else {}
    meta = body.get("providerMetadata") if isinstance(body.get("providerMetadata"), dict) else {}
    gateway = meta.get("gateway") if isinstance(meta.get("gateway"), dict) else {}
    for v in (usage.get("cost"), usage.get("total_cost"), gateway.get("cost")):
        if isinstance(v, bool):
            continue
        if isinstance(v, (int, float)):
            return float(v)
        if isinstance(v, str):
            try:
                return float(v)
            except ValueError:
                continue
    return None


def parse_reply(body: object) -> Painting:
    """The reply's picture, or PaintError.

    The image is in choices[0].message.images, each an image_url whose url is
    a base64 data URI. A reply can carry more than one (the spike's streamed
    replies carried two); the last is kept, since a model that sends an
    earlier one sends it as a draft of the last. A reply with text and no
    image is the model declining or describing instead of painting, and its
    words are the reason."""
    if not isinstance(body, dict):
        raise PaintError("the gateway answered with something that is not a completion")
    choices = body.get("choices")
    message = choices[0].get("message") if isinstance(choices, list) and choices and isinstance(choices[0], dict) else None
    if not isinstance(message, dict):
        raise PaintError("the gateway's answer has no message in it")
    urls = []
    for im in message.get("images") or []:
        url = im.get("image_url", {}).get("url") if isinstance(im, dict) and isinstance(im.get("image_url"), dict) else None
        if isinstance(url, str) and url.startswith("data:") and "," in url:
            urls.append(url)
    if not urls:
        said = _clean(message.get("content"))
        raise PaintError("the model sent no picture" + (f", only words: {said[:200]}" if said else ""))
    try:
        image = base64.b64decode(urls[-1].split(",", 1)[1], validate=False)
    except ValueError:
        raise PaintError("the model's picture could not be decoded") from None
    if not image:
        raise PaintError("the model's picture was empty")
    return Painting(image=image, cost=_cost(body), images=len(urls))


def status_line(code: int, detail: str = "") -> str:
    """llm.status_line, but a 404 names this module's variable."""
    if code == 404:
        return f"the gateway knows no such model ({MODEL_VAR}) (404)" + (f": {detail}" if detail else "")
    return llm.status_line(code, detail)


def picture_path(now: datetime, name: str) -> str:
    """garden/2026/12/<name>.jpg, relative to CONSERVATORY_DATA: where the web app's planner photos live too."""
    return f"{GARDEN_DIR}/{now.astimezone(timezone.utc):%Y/%m}/{name}.jpg"


def thumb_path(rel: str) -> str:
    """garden/2026/12/abc.jpg -> garden/2026/12/abc.thumb.jpg, the web app's thumbPathFor."""
    p = Path(rel)
    return str(p.with_name(p.stem + ".thumb.jpg")).replace("\\", "/")


def cost_words(cost: float | None) -> str:
    """The journal's words for a picture's cost."""
    return "cost not reported" if cost is None else "$" + f"{cost:.3f}"


def worklist(conn: sqlite3.Connection, limit: int = 1) -> list[sqlite3.Row]:
    """Queued pictures, oldest first. One per idle tick."""
    return conn.execute("SELECT * FROM garden_pictures WHERE state = 'queued' ORDER BY id LIMIT ?", (limit,)).fetchall()


# ----------------------------------------------------------------------------
# The call, and one picture
# ----------------------------------------------------------------------------


def prepare_photo(path: Path) -> bytes:
    """The stored photo as the model gets it: a JPEG at most LONG_SIDE on its long side, orientation applied, made in memory."""
    with Image.open(path) as im:
        im = ImageOps.exif_transpose(im).convert("RGB")
        im.thumbnail((LONG_SIDE, LONG_SIDE))
        buf = io.BytesIO()
        im.save(buf, "JPEG", quality=90)
        return buf.getvalue()


def generate(cfg: llm.Config, prompt: str, photo: bytes) -> Painting:
    """One blocking call. Raises PaintError, never anything else."""
    req = urllib.request.Request(
        GATEWAY_URL,
        data=json.dumps(payload(cfg.model, prompt, photo)).encode("utf-8"),
        headers={"Content-Type": "application/json", "Authorization": f"Bearer {cfg.key}"},
    )
    try:
        with urllib.request.urlopen(req, timeout=TIMEOUT_S) as resp:
            body = json.load(resp)
    except urllib.error.HTTPError as e:
        detail = ""
        try:
            detail = str(json.loads(e.read().decode("utf-8")).get("error", {}).get("message", ""))
        except Exception:  # noqa: BLE001  (the status is the message; the detail is a bonus)
            pass
        raise PaintError(status_line(e.code, detail[:200])) from None
    except Exception as e:  # noqa: BLE001  (unreachable, timed out, unreadable body)
        raise PaintError(f"{llm.GATEWAY_HOST} unreachable ({type(e).__name__}: {e})") from None
    return parse_reply(body)


def store_picture(image: bytes, data_dir: Path, rel: str) -> None:
    """Write the model's image as a JPEG at rel, with its thumbnail beside it. PaintError when the bytes are not a picture."""
    dst = data_dir / rel
    try:
        with Image.open(io.BytesIO(image)) as im:
            im = im.convert("RGB")
            dst.parent.mkdir(parents=True, exist_ok=True)
            im.save(dst, "JPEG", quality=90)
    except Exception as exc:  # noqa: BLE001  (whatever Pillow made of it, there is no picture)
        raise PaintError(f"the model's picture could not be read ({type(exc).__name__})") from None
    plantnet.write_thumbnail(dst, data_dir / thumb_path(rel))


def run_picture(
    conn: sqlite3.Connection,
    picture: sqlite3.Row,
    data_dir: Path,
    cfg: llm.Config,
    now: datetime,
    generate: GenerateFn = generate,
    prompt_path: Path = PROMPT_PATH,
) -> str:
    """Paint one claimed picture and write it on the row. Returns the journal
    line; raises PaintError, LookupError or anything else, which the caller records."""
    spot = conn.execute("SELECT name FROM garden_spots WHERE id = ?", (picture["spot_id"],)).fetchone()
    photo = conn.execute("SELECT file FROM garden_photos WHERE id = ? AND spot_id = ?", (picture["photo_id"], picture["spot_id"])).fetchone()
    if photo is None:
        raise LookupError("the photo this picture was to be painted on has been removed")
    try:
        sent = prepare_photo(data_dir / photo["file"])
    except Exception as exc:  # noqa: BLE001  (missing or not a picture: either way there is nothing to paint on)
        raise LookupError(f"the photo could not be read ({type(exc).__name__})") from None
    try:
        plan = json.loads(picture["plan"])
    except json.JSONDecodeError:
        plan = None
    version, instructions = care.load_prompt(prompt_path)
    prompt = build_prompt(instructions, plan)
    started = time.monotonic()
    painting = generate(cfg, prompt, sent)
    took = time.monotonic() - started
    rel = picture_path(now, uuid.uuid4().hex)
    store_picture(painting.image, data_dir, rel)
    with conn:
        conn.execute(
            "UPDATE garden_pictures SET state = 'done', file = ?, model = ?, prompt_version = ?, cost = ?, error = NULL, finished_at = ? WHERE id = ?",
            (rel, cfg.model, version, painting.cost, iso(now), picture["id"]),
        )
    n = len(plan["plants"])
    return (
        f"garden picture {picture['id']} (spot {picture['spot_id']}, {spot['name'] if spot and spot['name'] else 'unnamed'}): "
        f"{n} plant{'s' if n != 1 else ''}, by {cfg.model}, prompt v{version}, {cost_words(painting.cost)}, {took:.0f} s"
        + (f", the last of {painting.images} images kept" if painting.images > 1 else "")
    )


def record_failure(conn: sqlite3.Connection, picture_id: int, model: str | None, now: datetime, error: str) -> None:
    """The picture failed, for good: nothing retries it. The gardener can paint again."""
    with conn:
        conn.execute(
            "UPDATE garden_pictures SET state = 'failed', error = ?, model = ?, finished_at = ? WHERE id = ?",
            (error[:300], model, iso(now), picture_id),
        )


def fail_interrupted(conn: sqlite3.Connection, now: datetime | None = None) -> int:
    """On start: a picture left running was cut off when Fern last stopped.
    Nothing would ever finish it, and it would block its spot's next picture,
    so it is failed with the reason. Returns how many."""
    now = now or datetime.now(timezone.utc)
    with conn:
        cur = conn.execute(
            "UPDATE garden_pictures SET state = 'failed', error = 'Interrupted: Fern stopped while this picture was being painted', finished_at = ? WHERE state = 'running'",
            (iso(now),),
        )
    if cur.rowcount:
        log.warning("garden pictures: %d left running by the last stop, marked failed", cur.rowcount)
    return cur.rowcount


def run_once(
    conn: sqlite3.Connection,
    data_dir: Path,
    cfg: llm.Config | None,
    now: datetime | None = None,
    generate: GenerateFn = generate,
    prompt_path: Path = PROMPT_PATH,
) -> bool:
    """The oldest queued picture, if there is one: one attempt, then done or failed. Returns whether there was one."""
    rows = worklist(conn)
    if not rows:
        return False
    now = now or datetime.now(timezone.utc)
    picture = rows[0]
    if cfg is None:
        # The web app queues nothing without the key, so this is a key removed
        # from Fern's environment alone. Say so on the row, not by silence.
        error = "Off: Fern has no AI_GATEWAY_API_KEY, so the planner's painting is off"
        log.error("garden picture %d (spot %d) FAILED: %s", picture["id"], picture["spot_id"], error)
        record_failure(conn, picture["id"], None, now, error)
        return True
    with conn:
        conn.execute("UPDATE garden_pictures SET state = 'running', model = ? WHERE id = ?", (cfg.model, picture["id"]))
    try:
        log.info("%s", run_picture(conn, picture, data_dir, cfg, now, generate, prompt_path))
    except Exception as exc:  # noqa: BLE001  (one loud line per failure, whatever it was)
        error = f"{type(exc).__name__}: {exc}"
        log.error("garden picture %d (spot %d) FAILED: %s", picture["id"], picture["spot_id"], error[:300])
        record_failure(conn, picture["id"], cfg.model, now, error)
    return True
