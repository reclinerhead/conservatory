// POST /api/planner/spots/:id/plants: add a plant to a spot's plan (#136).
// The body is { key }, a plant from the garden plant list (#135), or { name },
// one typed by hand. It goes to the end of the plan. 400 for a bad body, 404
// for no such spot, 409 once the spot has 12 plants or already has that one.

import { openReadWrite } from "@/lib/db";
import { MAX_PLANTS, plantRequest } from "@/lib/planner";
import { hasPlanner } from "@/lib/planner-data";

export const dynamic = "force-dynamic";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const spotId = Number((await ctx.params).id);
  if (!Number.isInteger(spotId) || spotId <= 0) return Response.json({ error: "bad id" }, { status: 400 });
  const body = plantRequest(await req.json().catch(() => null));
  if (!body.ok) return Response.json({ error: body.error }, { status: 400 });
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
    if (!db.prepare("SELECT 1 FROM garden_spots WHERE id = ?").get(spotId)) return refuse(404, "no such spot");
    const plan = db.prepare("SELECT plant_key, name, position FROM garden_plants WHERE spot_id = ?").all(spotId) as Array<{ plant_key: string | null; name: string; position: number }>;
    if (plan.length >= MAX_PLANTS) return refuse(409, `A spot holds ${MAX_PLANTS} plants. Remove one to add another.`);
    const same = plan.some((p) => (body.key ? p.plant_key === body.key : p.plant_key === null && p.name.toLowerCase() === body.name.toLowerCase()));
    if (same) return refuse(409, `${body.name} is already in this plan.`);
    const position = plan.reduce((hi, p) => Math.max(hi, p.position + 1), 0);
    const r = db.prepare("INSERT INTO garden_plants (spot_id, plant_key, name, position) VALUES (?, ?, ?, ?)").run(spotId, body.key, body.name, position);
    db.exec("COMMIT");
    return Response.json({ id: Number(r.lastInsertRowid) }, { status: 201 });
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
