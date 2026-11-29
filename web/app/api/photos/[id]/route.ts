// DELETE /api/photos/:id: take a photo that belongs to nothing out of the
// Conservatory, row and files (#133). It is /unsorted's "Remove", for a photo
// tagged in Immich by mistake; the photo in Immich is untouched. A photo on a
// job or on a plant answers 409: those go by "Not a plant" or from the plant's
// page, which know what else has to change. The delete carries the same
// condition, so a photo that got its job between the check and the delete
// stays.

import { openReadWrite } from "@/lib/db";
import { removeStored } from "@/lib/storage";

export const dynamic = "force-dynamic";

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const photoId = Number(id);
  if (!Number.isInteger(photoId) || photoId <= 0) return Response.json({ error: "bad id" }, { status: 400 });
  let db;
  try {
    db = openReadWrite();
  } catch (err) {
    return Response.json({ error: (err as Error).message }, { status: 503 });
  }
  try {
    const photo = db.prepare("SELECT path, job_id, specimen_id FROM photos WHERE id = ?").get(photoId) as
      | { path: string; job_id: number | null; specimen_id: number | null }
      | undefined;
    if (!photo) return Response.json({ error: "no such photo" }, { status: 404 });
    const taken = { error: "this photo is on a plant or with Fern" };
    if (photo.job_id !== null || photo.specimen_id !== null) return Response.json(taken, { status: 409 });
    const r = db.prepare("DELETE FROM photos WHERE id = ? AND job_id IS NULL AND specimen_id IS NULL").run(photoId);
    if (r.changes === 0) return Response.json(taken, { status: 409 }); // it got a job or a plant in between
    await removeStored(photo.path);
    return Response.json({ ok: true });
  } catch (err) {
    return Response.json({ error: (err as Error).message }, { status: 500 });
  } finally {
    db.close();
  }
}
