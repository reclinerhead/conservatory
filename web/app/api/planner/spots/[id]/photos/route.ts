// POST /api/planner/spots/:id/photos: a photo of a spot (#136). Multipart
// file and optional takenAt, with the limits of POST /api/photos, and
// optional width and height, the stored photo's size as the browser measured
// it, which the page reserves the picture's frame from. The file goes under
// garden/, and the row into garden_photos: a planner photo is no plant's
// photo and never reaches the collection, the unsorted page or Fern's
// sweeps. The first photo of a spot becomes its chosen one. 404 for no such
// spot, 409 once the spot has 12.

import { openReadWrite } from "@/lib/db";
import { MAX_PHOTOS, pixels } from "@/lib/planner";
import { hasPlanner } from "@/lib/planner-data";
import { checkUpload, removeStored, storeUpload, takenAtFrom } from "@/lib/storage";

export const dynamic = "force-dynamic";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const spotId = Number((await ctx.params).id);
  if (!Number.isInteger(spotId) || spotId <= 0) return Response.json({ error: "bad id" }, { status: 400 });
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return Response.json({ error: "expected multipart form data" }, { status: 400 });
  }
  const check = checkUpload(form);
  if (!check.ok) return Response.json({ error: check.error }, { status: check.status });
  const takenAt = takenAtFrom(form);
  const width = pixels(form.get("width"));
  const height = pixels(form.get("height"));
  let db;
  try {
    db = openReadWrite();
  } catch (err) {
    return Response.json({ error: (err as Error).message }, { status: 503 });
  }
  let rel: string | null = null;
  try {
    if (!hasPlanner(db)) return Response.json({ error: "Fern has not set up the planner yet; restart Fern." }, { status: 503 });
    if (!db.prepare("SELECT 1 FROM garden_spots WHERE id = ?").get(spotId)) return Response.json({ error: "no such spot" }, { status: 404 });
    const count = (db.prepare("SELECT COUNT(*) AS n FROM garden_photos WHERE spot_id = ?").get(spotId) as { n: number }).n;
    if (count >= MAX_PHOTOS) return Response.json({ error: `A spot holds ${MAX_PHOTOS} photos. Remove one to add another.` }, { status: 409 });

    rel = await storeUpload(check.file, new Date(), "garden");
    const r = db
      .prepare("INSERT INTO garden_photos (spot_id, file, width, height, taken_at) VALUES (?, ?, ?, ?, ?)")
      .run(spotId, rel, width && height ? width : null, width && height ? height : null, takenAt);
    const photoId = Number(r.lastInsertRowid);
    db.prepare("UPDATE garden_spots SET photo_id = ? WHERE id = ? AND photo_id IS NULL").run(photoId, spotId);
    return Response.json({ photoId }, { status: 201 });
  } catch (err) {
    if (rel) await removeStored(rel); // the spot went between the check and the insert, say
    return Response.json({ error: (err as Error).message }, { status: 500 });
  } finally {
    db.close();
  }
}
