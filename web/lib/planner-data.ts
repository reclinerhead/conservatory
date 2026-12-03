// The Garden planner's reads (#136). Server only: the page and the routes.
// Fern creates the four tables (schema v14); until it has, there is no planner
// and every reader says so by returning nothing.

import type { DatabaseSync } from "node:sqlite";
import { BASE_PATH } from "./base-path";
import { thumbPathFor } from "./photos";
import type { GardenSun } from "./garden-plants";
import { failureWords, type PlanPlant } from "./planner";

export function hasPlanner(db: DatabaseSync): boolean {
  return db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'garden_pictures'").get() !== undefined;
}

/** Whether garden_spots has its sun column (v15, #137); before it, every spot reads as not said and the route will not write one. */
export function hasSpotSun(db: DatabaseSync): boolean {
  return db.prepare("SELECT 1 FROM pragma_table_info('garden_spots') WHERE name = 'sun'").get() !== undefined;
}

export type SpotChip = { id: number; name: string };

/** Every spot, A to Z by name; one not named yet goes last. */
export function readSpots(db: DatabaseSync): SpotChip[] {
  if (!hasPlanner(db)) return [];
  return db.prepare("SELECT id, name FROM garden_spots ORDER BY name = '', name COLLATE NOCASE, id").all() as SpotChip[];
}

export type SpotPhoto = { id: number; url: string; width: number | null; height: number | null; takenAt: string | null; uploadedAt: string };
export type SpotPlant = PlanPlant & { id: number };
export type SpotPicture = { id: number; photoId: number | null; createdAt: string; finishedAt: string | null } & (
  | { kind: "waiting" } // queued or running: Fern is painting
  | { kind: "failed"; why: string }
  | { kind: "done"; n: number; url: string; thumbUrl: string } // n: its number among the spot's finished pictures, oldest first
);
export type Spot = { id: number; name: string; description: string; photoId: number | null; sun: GardenSun | null; photos: SpotPhoto[]; plants: SpotPlant[]; pictures: SpotPicture[] };

/** One spot whole: its photos oldest first, its plants in the plan's order, its pictures newest first. Null for no such spot. */
export function readSpot(db: DatabaseSync, id: number): Spot | null {
  if (!hasPlanner(db)) return null;
  const spot = db.prepare(`SELECT id, name, description, photo_id, ${hasSpotSun(db) ? "sun" : "NULL AS sun"} FROM garden_spots WHERE id = ?`).get(id) as
    | { id: number; name: string; description: string; photo_id: number | null; sun: GardenSun | null }
    | undefined;
  if (!spot) return null;
  const photos = (
    db.prepare("SELECT id, file, width, height, taken_at, uploaded_at FROM garden_photos WHERE spot_id = ? ORDER BY id").all(id) as Array<{
      id: number;
      file: string;
      width: number | null;
      height: number | null;
      taken_at: string | null;
      uploaded_at: string;
    }>
  ).map((p) => ({ id: p.id, url: `${BASE_PATH}/media/${p.file}`, width: p.width, height: p.height, takenAt: p.taken_at, uploadedAt: p.uploaded_at }));
  const plants = (
    db.prepare("SELECT id, plant_key, name, note FROM garden_plants WHERE spot_id = ? ORDER BY position, id").all(id) as Array<{ id: number; plant_key: string | null; name: string; note: string | null }>
  ).map((p) => ({ id: p.id, key: p.plant_key, name: p.name, note: p.note }));
  const rows = db.prepare("SELECT id, photo_id, state, file, error, created_at, finished_at FROM garden_pictures WHERE spot_id = ? ORDER BY id").all(id) as Array<{
    id: number;
    photo_id: number | null;
    state: string;
    file: string | null;
    error: string | null;
    created_at: string;
    finished_at: string | null;
  }>;
  let n = 0;
  const pictures = rows.map((r): SpotPicture => {
    const base = { id: r.id, photoId: r.photo_id, createdAt: r.created_at, finishedAt: r.finished_at };
    if (r.state === "queued" || r.state === "running") return { ...base, kind: "waiting" };
    if (r.state !== "done" || !r.file) return { ...base, kind: "failed", why: failureWords(r.error) };
    n += 1;
    return { ...base, kind: "done", n, url: `${BASE_PATH}/media/${r.file}`, thumbUrl: `${BASE_PATH}/media/${thumbPathFor(r.file)}` };
  });
  return { id: spot.id, name: spot.name, description: spot.description, photoId: spot.photo_id, sun: spot.sun, photos, plants, pictures: pictures.reverse() };
}

/** Whether Fern has, or is about to have, a picture of this spot in hand. */
export function pictureInFlight(db: DatabaseSync, spotId: number): boolean {
  return db.prepare("SELECT 1 FROM garden_pictures WHERE spot_id = ? AND state IN ('queued', 'running')").get(spotId) !== undefined;
}
