// DELETE /api/planner/spots/:id/pictures/:pictureId: delete one finished
// picture of a spot (#136), row, file and thumbnail. One Fern still has
// answers 409, since Fern is about to write it. The daily cap is counted from
// the rows that exist, so deleting one of today's pictures gives that picture
// back, as deleting a health check does.

import { openReadWrite } from "@/lib/db";
import { hasPlanner } from "@/lib/planner-data";
import { removeStored } from "@/lib/storage";

export const dynamic = "force-dynamic";

function parseId(id: string): number | null {
  const n = Number(id);
  return Number.isInteger(n) && n > 0 ? n : null;
}

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string; pictureId: string }> }) {
  const params = await ctx.params;
  const spotId = parseId(params.id);
  const pictureId = parseId(params.pictureId);
  if (!spotId || !pictureId) return Response.json({ error: "bad id" }, { status: 400 });
  let db;
  try {
    db = openReadWrite();
  } catch (err) {
    return Response.json({ error: (err as Error).message }, { status: 503 });
  }
  try {
    if (!hasPlanner(db)) return Response.json({ error: "Fern has not set up the planner yet; restart Fern." }, { status: 503 });
    // One statement decides and deletes, so a picture Fern claims in between is never taken from under it.
    const gone = db.prepare("DELETE FROM garden_pictures WHERE id = ? AND spot_id = ? AND state IN ('done', 'failed') RETURNING file").all(pictureId, spotId) as Array<{ file: string | null }>;
    if (gone.length > 0) {
      for (const { file } of gone) if (file) await removeStored(file);
      return Response.json({ ok: true });
    }
    const left = db.prepare("SELECT 1 FROM garden_pictures WHERE id = ? AND spot_id = ?").get(pictureId, spotId);
    return left
      ? Response.json({ error: "Fern is still painting this one; it can be deleted once it has finished." }, { status: 409 })
      : Response.json({ error: "no such picture of this spot" }, { status: 404 });
  } catch (err) {
    return Response.json({ error: (err as Error).message }, { status: 500 });
  } finally {
    db.close();
  }
}
