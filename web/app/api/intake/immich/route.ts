// POST /api/intake/immich: a photo sent from Immich (#133).
//
// In Immich a person tags photos "Conservatory", and a workflow there (trigger
// AssetTagged, filter by that tag, then Trigger Webhook) POSTs each asset here
// as JSON with one header, X-Conservatory-Key. This is the one route in the
// app that something other than a person's browser calls, so the checks come
// in this order, cheapest and strictest first:
//
//   404  intake is not configured (any of the three variables unset: a station)
//   401  the key is missing or wrong
//   400  the body is not JSON, or has no asset id
//   200  a video, ignored; or an asset that is already here, with its photo id
//   502  Immich would not give the preview; nothing is stored
//   201  { photoId }
//
// The preview is fetched, not the original: a JPEG about the size the add
// page shrinks to, already rotated, so there is no HEIC to decode and no 8 MB
// file read off the NAS. The API key needs asset.view and nothing more, and
// nothing here writes to Immich. The photo is stored as an upload is
// (storeUpload, photos/yyyy/mm/<uuid>.<ext>) with its source and the asset id,
// and no job: only a person pressing "Send to Fern" on /unsorted makes one.
// The asset id is unique per source, so a workflow that fires again (it fires
// on every tag added to the asset) finds the photo and fetches nothing.

import type { DatabaseSync } from "node:sqlite";
import { openReadWrite } from "@/lib/db";
import { intakeConfig, keyMatches, parseIntake } from "@/lib/intake";
import { MAX_UPLOAD_BYTES, removeStored, storeUpload } from "@/lib/storage";

export const dynamic = "force-dynamic";

const SOURCE = "immich";
const FETCH_TIMEOUT_MS = 30_000;

function photoFor(db: DatabaseSync, assetId: string): number | null {
  const row = db.prepare("SELECT id FROM photos WHERE source = ? AND source_ref = ?").get(SOURCE, assetId) as { id: number } | undefined;
  return row?.id ?? null;
}

// Immich's webhook action does not look at the answer, so a photo that could
// not be fetched is said here, in the web unit's journal, or nowhere.
function noPreview(assetId: string, error: string): Response {
  console.warn(`intake/immich: asset ${assetId} not stored: ${error}`);
  return Response.json({ error }, { status: 502 });
}

export async function POST(req: Request) {
  const config = intakeConfig(process.env);
  if (!config) return Response.json({ error: "not found" }, { status: 404 });
  if (!keyMatches(req.headers.get("x-conservatory-key"), config.key)) {
    console.warn("intake/immich: refused, missing or wrong X-Conservatory-Key");
    return Response.json({ error: "wrong key" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "expected JSON" }, { status: 400 });
  }
  const parsed = parseIntake(body);
  if (parsed.kind === "bad") return Response.json({ error: parsed.error }, { status: 400 });
  if (parsed.kind === "ignored") return Response.json({ ignored: parsed.reason });

  let db: DatabaseSync;
  try {
    db = openReadWrite();
  } catch (err) {
    return Response.json({ error: (err as Error).message }, { status: 503 });
  }
  let rel: string | null = null;
  try {
    const have = photoFor(db, parsed.assetId);
    if (have) return Response.json({ photoId: have });

    let preview: Blob;
    try {
      const r = await fetch(`${config.immichUrl}/api/assets/${encodeURIComponent(parsed.assetId)}/thumbnail?size=preview`, {
        headers: { "x-api-key": config.immichApiKey },
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
        cache: "no-store",
      });
      if (!r.ok) return noPreview(parsed.assetId, `Immich answered ${r.status} for the preview`);
      preview = await r.blob();
    } catch (err) {
      return noPreview(parsed.assetId, `could not reach Immich: ${(err as Error).message}`);
    }
    if (preview.size === 0 || preview.size > MAX_UPLOAD_BYTES || !preview.type.startsWith("image/"))
      return noPreview(parsed.assetId, "Immich's preview is not a usable image");

    rel = await storeUpload(preview);
    try {
      const photo = db
        .prepare("INSERT INTO photos (path, taken_at, organ, source, source_ref) VALUES (?, ?, 'auto', ?, ?)")
        .run(rel, parsed.takenAt, SOURCE, parsed.assetId);
      return Response.json({ photoId: Number(photo.lastInsertRowid) }, { status: 201 });
    } catch (err) {
      // The workflow fired twice at once and the other request got there
      // first: the unique index refused this row, and that photo is the answer.
      await removeStored(rel);
      rel = null;
      const raced = photoFor(db, parsed.assetId);
      if (raced) return Response.json({ photoId: raced });
      throw err;
    }
  } catch (err) {
    if (rel) await removeStored(rel);
    return Response.json({ error: (err as Error).message }, { status: 500 });
  } finally {
    db.close();
  }
}
