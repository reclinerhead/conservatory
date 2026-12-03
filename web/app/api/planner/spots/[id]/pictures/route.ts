// POST /api/planner/spots/:id/pictures: "Paint the picture" (#136). Queues
// one picture: a garden_pictures row in state queued, carrying a snapshot of
// the plan as it stands (planSnapshot: the description and each plant's name,
// binomial, kind, height and note) and the spot's chosen photo. Fern takes it
// on its next idle tick, calls the image model once and writes the file on
// the row (fern/paint.py); the web app never calls the model and this request
// never waits on one.
//
// Refused without inserting: 404 for no such spot, 400 for a spot missing its
// name, photo, description or plants, 503 with no AI_GATEWAY_API_KEY or
// before Fern has made the tables, 409 while this spot has a picture queued
// or running, and 429 once the household has started
// CONSERVATORY_GARDEN_DAILY_MAX pictures today by the station's calendar. The
// checks are read inside the write transaction, so two presses cannot both
// get through.

import { openReadWrite } from "@/lib/db";
import { capReached } from "@/lib/health";
import { dailyMax, missing, missingLine, planSnapshot } from "@/lib/planner";
import { hasPlanner, pictureInFlight, readSpot } from "@/lib/planner-data";
import { careModelConfigured } from "@/lib/species";

export const dynamic = "force-dynamic";

export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const id = Number((await ctx.params).id);
  if (!Number.isInteger(id) || id <= 0) return Response.json({ error: "bad id" }, { status: 400 });
  let db;
  try {
    db = openReadWrite();
  } catch (err) {
    return Response.json({ error: (err as Error).message }, { status: 503 });
  }
  try {
    if (!hasPlanner(db)) return Response.json({ error: "Fern has not set up the planner yet; restart Fern." }, { status: 503 });
    db.exec("BEGIN IMMEDIATE");
    const refuse = (status: number, error: string) => {
      db.exec("ROLLBACK");
      return Response.json({ error }, { status });
    };
    const spot = readSpot(db, id);
    if (!spot) return refuse(404, "no such spot");
    const lacks = missing(spot);
    if (lacks.length > 0) return refuse(400, missingLine(lacks));
    // Both units read the same environment file, so the key's presence here says Fern has a model.
    if (!careModelConfigured()) return refuse(503, "The planner's painting is off: this box has no AI_GATEWAY_API_KEY.");
    if (pictureInFlight(db, id)) return refuse(409, "Fern is already painting this spot. The picture will show here when it is done.");

    // The household's cap, counted by the station's own day, over every spot.
    // Two days back covers every timezone's "today"; the count is done in local time.
    const max = dailyMax(process.env["CONSERVATORY_GARDEN_DAILY_MAX"]);
    const recent = (
      db.prepare("SELECT created_at FROM garden_pictures WHERE created_at >= strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-2 days')").all() as Array<{ created_at: string }>
    ).map((r) => r.created_at);
    if (capReached(recent, new Date(), max)) {
      return refuse(429, `The household has painted today's ${max} picture${max === 1 ? "" : "s"}. They come back at midnight.`);
    }

    const r = db.prepare("INSERT INTO garden_pictures (spot_id, photo_id, plan) VALUES (?, ?, ?)").run(id, spot.photoId, JSON.stringify(planSnapshot(spot)));
    db.exec("COMMIT");
    return Response.json({ picture: { id: Number(r.lastInsertRowid), state: "queued" } }, { status: 201 });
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
