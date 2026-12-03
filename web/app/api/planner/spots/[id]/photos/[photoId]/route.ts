// DELETE /api/planner/spots/:id/photos/:photoId: take one photo off a spot
// (#136), row and file. When it was the chosen one, the spot's newest
// remaining photo is chosen in its place, or none. Pictures already painted
// on it are kept. 404 for no such photo on the spot, 409 while Fern is
// painting on it.

import { openReadWrite } from "@/lib/db";
import { hasPlanner } from "@/lib/planner-data";
import { removeStored } from "@/lib/storage";

export const dynamic = "force-dynamic";

function parseId(id: string): number | null {
  const n = Number(id);
  return Number.isInteger(n) && n > 0 ? n : null;
}

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string; photoId: string }> }) {
  const params = await ctx.params;
  const spotId = parseId(params.id);
  const photoId = parseId(params.photoId);
  if (!spotId || !photoId) return Response.json({ error: "bad id" }, { status: 400 });
  let db;
  try {
    db = openReadWrite();
  } catch (err) {
    return Response.json({ error: (err as Error).message }, { status: 503 });
  }
  try {
    if (!hasPlanner(db)) return Response.json({ error: "Fern has not set up the planner yet; restart Fern." }, { status: 503 });
    db.exec("BEGIN IMMEDIATE");
    const photo = db.prepare("SELECT file FROM garden_photos WHERE id = ? AND spot_id = ?").get(photoId, spotId) as { file: string } | undefined;
    if (!photo) {
      db.exec("ROLLBACK");
      return Response.json({ error: "no such photo on this spot" }, { status: 404 });
    }
    if (db.prepare("SELECT 1 FROM garden_pictures WHERE photo_id = ? AND state IN ('queued', 'running')").get(photoId)) {
      db.exec("ROLLBACK");
      return Response.json({ error: "Fern is painting on this photo; it can be removed once the picture has finished." }, { status: 409 });
    }
    db.prepare("DELETE FROM garden_photos WHERE id = ?").run(photoId); // the spot's photo_id goes NULL with it if this was the chosen one
    db.prepare("UPDATE garden_spots SET photo_id = (SELECT MAX(id) FROM garden_photos WHERE spot_id = ?) WHERE id = ? AND photo_id IS NULL").run(spotId, spotId);
    db.exec("COMMIT");
    await removeStored(photo.file);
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
