// Photos sent from Immich (#133). In Immich a person tags photos
// "Conservatory"; a workflow there POSTs each tagged asset to
// POST /api/intake/immich, which fetches its preview and stores it as a photo
// with no job and no plant: an unsorted photo, until someone makes a plant of
// it on /unsorted. This module is everything about that which needs no I/O:
// whether intake is on, the key check, the body parse, the page's selection,
// and the two queries, which take the database they read. No node imports, so
// the page's client component can use the selection.

import type { DatabaseSync } from "node:sqlite";

export type IntakeConfig = { key: string; immichUrl: string; immichApiKey: string };

/**
 * Intake is on only when all three variables are set: the key Immich's
 * workflow sends, where Immich is, and the API key that reads a preview from
 * it. A field station has no Immich and sets none, so the route is a 404 and
 * the home page draws nothing. Takes the environment so the route can hand in
 * `process.env` (read with bracket access here, at runtime, never inlined).
 */
export function intakeConfig(env: Record<string, string | undefined>): IntakeConfig | null {
  const key = (env["CONSERVATORY_INTAKE_KEY"] ?? "").trim();
  const immichUrl = (env["IMMICH_URL"] ?? "").trim().replace(/\/+$/, "");
  const immichApiKey = (env["IMMICH_API_KEY"] ?? "").trim();
  return key && immichUrl && immichApiKey ? { key, immichUrl, immichApiKey } : null;
}

/**
 * Is `given` (the X-Conservatory-Key header) the configured key? Compared
 * without stopping at the first difference, so the time taken says nothing
 * about how much of a guess was right. No key configured, or none sent, is
 * never a match.
 */
export function keyMatches(given: string | null | undefined, expected: string | null | undefined): boolean {
  if (!expected || typeof given !== "string") return false;
  const enc = new TextEncoder();
  const a = enc.encode(given);
  const b = enc.encode(expected);
  let diff = a.length ^ b.length;
  for (let i = 0; i < b.length; i++) diff |= (a[i] ?? 0) ^ b[i];
  return diff === 0;
}

export type IntakeBody =
  | { kind: "photo"; assetId: string; takenAt: string | null }
  | { kind: "ignored"; reason: string } // answered 200, so Immich's workflow log stays clean
  | { kind: "bad"; error: string };

const ASSET_ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/;

const iso = (v: unknown): string | null => (typeof v === "string" && ISO.test(v) ? v : null);

/**
 * Read the body Immich's "Trigger Webhook" action sends (v3.4.2,
 * packages/plugin-core): `{ type: "AssetV1", trigger, data: { asset } }`. It
 * needs `data.asset.id`, a UUID, since the id goes into a URL. Anything but a
 * still image is ignored, not refused. The date is when the photo was taken
 * (`exifInfo.dateTimeOriginal`), else Immich's own date for it
 * (`localDateTime`, which falls back to the file's time), else none.
 */
export function parseIntake(body: unknown): IntakeBody {
  const asset = (body as { data?: { asset?: unknown } } | null)?.data?.asset;
  if (typeof asset !== "object" || asset === null) return { kind: "bad", error: "expected data.asset" };
  const a = asset as { id?: unknown; type?: unknown; localDateTime?: unknown; exifInfo?: { dateTimeOriginal?: unknown } | null };
  if (typeof a.id !== "string" || !ASSET_ID.test(a.id)) return { kind: "bad", error: "data.asset.id must be an asset id" };
  if (a.type !== "IMAGE") return { kind: "ignored", reason: "not an image" };
  return { kind: "photo", assetId: a.id.toLowerCase(), takenAt: iso(a.exifInfo?.dateTimeOriginal) ?? iso(a.localDateTime) };
}

/**
 * A tap on a photo of /unsorted: off if it was chosen, on if there is room.
 * One press of "Send to Fern" is one plant, and a plant is at most `max`
 * photos, so a tap past that chooses nothing and says so (`full`).
 */
export function toggleSelected(selected: number[], id: number, max: number): { selected: number[]; full: boolean } {
  if (selected.includes(id)) return { selected: selected.filter((s) => s !== id), full: false };
  if (selected.length >= max) return { selected, full: true };
  return { selected: [...selected, id], full: false };
}

/** An unsorted photo: sent from somewhere else, and on neither a job nor a plant yet. */
export const UNSORTED_SQL = "source IS NOT NULL AND job_id IS NULL AND specimen_id IS NULL";

export type UnsortedPhoto = { id: number; path: string; takenAt: string | null };

/** The unsorted photos, oldest first. */
export function unsortedPhotos(db: DatabaseSync): UnsortedPhoto[] {
  const rows = db.prepare(`SELECT id, path, taken_at FROM photos WHERE ${UNSORTED_SQL} ORDER BY id`).all() as Array<{
    id: number;
    path: string;
    taken_at: string | null;
  }>;
  return rows.map((r) => ({ id: r.id, path: r.path, takenAt: r.taken_at }));
}

export function unsortedCount(db: DatabaseSync): number {
  return (db.prepare(`SELECT COUNT(*) AS n FROM photos WHERE ${UNSORTED_SQL}`).get() as { n: number }).n;
}
