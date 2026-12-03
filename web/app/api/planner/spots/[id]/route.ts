// PATCH /api/planner/spots/:id: save a spot as it is edited (#136): name,
// description, photoId (the chosen photo, one of the spot's own), sun (full,
// part or shade; null for not said, #137), any subset. 400 for a bad body or
// a photo that is not this spot's, 404 for no such spot, 503 for sun before
// Fern has added its column (v15).
//
// DELETE, same path: the spot goes with its photos, its plan and its
// pictures, rows and files. 409 while Fern is painting one of its pictures,
// since Fern is about to write that row and its file.

import { openReadWrite } from "@/lib/db";
import { spotPatch } from "@/lib/planner";
import { hasPlanner, hasSpotSun, pictureInFlight } from "@/lib/planner-data";
import { removeStored } from "@/lib/storage";

export const dynamic = "force-dynamic";

function parseId(id: string): number | null {
  const n = Number(id);
  return Number.isInteger(n) && n > 0 ? n : null;
}

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const id = parseId((await ctx.params).id);
  if (!id) return Response.json({ error: "bad id" }, { status: 400 });
  const body = spotPatch(await req.json().catch(() => null));
  if (!body.ok) return Response.json({ error: body.error }, { status: 400 });
  let db;
  try {
    db = openReadWrite();
  } catch (err) {
    return Response.json({ error: (err as Error).message }, { status: 503 });
  }
  try {
    if (!hasPlanner(db)) return Response.json({ error: "Fern has not set up the planner yet; restart Fern." }, { status: 503 });
    if (!db.prepare("SELECT 1 FROM garden_spots WHERE id = ?").get(id)) return Response.json({ error: "no such spot" }, { status: 404 });
    if (body.photoId !== undefined && !db.prepare("SELECT 1 FROM garden_photos WHERE id = ? AND spot_id = ?").get(body.photoId, id)) {
      return Response.json({ error: "That photo is not one of this spot's." }, { status: 400 });
    }
    if (body.sun !== undefined && !hasSpotSun(db)) return Response.json({ error: "Fern has not set up the planner's advice yet; restart Fern." }, { status: 503 });
    if (body.sun !== undefined) db.prepare("UPDATE garden_spots SET sun = ? WHERE id = ?").run(body.sun, id);
    if (body.name !== undefined) db.prepare("UPDATE garden_spots SET name = ? WHERE id = ?").run(body.name, id);
    if (body.description !== undefined) db.prepare("UPDATE garden_spots SET description = ? WHERE id = ?").run(body.description, id);
    if (body.photoId !== undefined) db.prepare("UPDATE garden_spots SET photo_id = ? WHERE id = ?").run(body.photoId, id);
    return Response.json({ ok: true });
  } catch (err) {
    return Response.json({ error: (err as Error).message }, { status: 500 });
  } finally {
    db.close();
  }
}

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const id = parseId((await ctx.params).id);
  if (!id) return Response.json({ error: "bad id" }, { status: 400 });
  let db;
  try {
    db = openReadWrite();
  } catch (err) {
    return Response.json({ error: (err as Error).message }, { status: 503 });
  }
  try {
    if (!hasPlanner(db)) return Response.json({ error: "Fern has not set up the planner yet; restart Fern." }, { status: 503 });
    db.exec("BEGIN IMMEDIATE");
    if (pictureInFlight(db, id)) {
      db.exec("ROLLBACK");
      return Response.json({ error: "Fern is painting a picture of this spot; it can be deleted once that has finished." }, { status: 409 });
    }
    const files = (
      db.prepare("SELECT file FROM garden_photos WHERE spot_id = ? UNION ALL SELECT file FROM garden_pictures WHERE spot_id = ? AND file IS NOT NULL").all(id, id) as Array<{ file: string }>
    ).map((r) => r.file);
    const r = db.prepare("DELETE FROM garden_spots WHERE id = ?").run(id); // its photos, plants and pictures cascade
    db.exec("COMMIT");
    if (r.changes === 0) return Response.json({ error: "no such spot" }, { status: 404 });
    for (const file of files) await removeStored(file);
    return Response.json({ ok: true });
  } catch (err) {
    try {
      db.exec("ROLLBACK");
    } catch {
      /* nothing to roll back */
    }
    return Response.json({ error: (err as Error).message }, { status: 500 });
  } finally {
    db.close();
  }
}
