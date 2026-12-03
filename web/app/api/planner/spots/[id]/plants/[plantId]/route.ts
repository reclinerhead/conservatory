// PATCH /api/planner/spots/:id/plants/:plantId: a plant's note (#136), where
// it should go or what colours: { note }, at most 120 characters; empty or
// null clears it. DELETE, same path: take the plant out of the plan. 404 for
// no such plant in the spot's plan.

import { openReadWrite } from "@/lib/db";
import { noteRequest } from "@/lib/planner";
import { hasPlanner } from "@/lib/planner-data";

export const dynamic = "force-dynamic";

function parseId(id: string): number | null {
  const n = Number(id);
  return Number.isInteger(n) && n > 0 ? n : null;
}

type Ctx = { params: Promise<{ id: string; plantId: string }> };

export async function PATCH(req: Request, ctx: Ctx) {
  const params = await ctx.params;
  const spotId = parseId(params.id);
  const plantId = parseId(params.plantId);
  if (!spotId || !plantId) return Response.json({ error: "bad id" }, { status: 400 });
  const body = noteRequest(await req.json().catch(() => null));
  if (!body.ok) return Response.json({ error: body.error }, { status: 400 });
  let db;
  try {
    db = openReadWrite();
  } catch (err) {
    return Response.json({ error: (err as Error).message }, { status: 503 });
  }
  try {
    if (!hasPlanner(db)) return Response.json({ error: "Fern has not set up the planner yet; restart Fern." }, { status: 503 });
    const r = db.prepare("UPDATE garden_plants SET note = ? WHERE id = ? AND spot_id = ?").run(body.note, plantId, spotId);
    return r.changes > 0 ? Response.json({ ok: true }) : Response.json({ error: "no such plant in this plan" }, { status: 404 });
  } catch (err) {
    return Response.json({ error: (err as Error).message }, { status: 500 });
  } finally {
    db.close();
  }
}

export async function DELETE(_req: Request, ctx: Ctx) {
  const params = await ctx.params;
  const spotId = parseId(params.id);
  const plantId = parseId(params.plantId);
  if (!spotId || !plantId) return Response.json({ error: "bad id" }, { status: 400 });
  let db;
  try {
    db = openReadWrite();
  } catch (err) {
    return Response.json({ error: (err as Error).message }, { status: 503 });
  }
  try {
    if (!hasPlanner(db)) return Response.json({ error: "Fern has not set up the planner yet; restart Fern." }, { status: 503 });
    const r = db.prepare("DELETE FROM garden_plants WHERE id = ? AND spot_id = ?").run(plantId, spotId);
    return r.changes > 0 ? Response.json({ ok: true }) : Response.json({ error: "no such plant in this plan" }, { status: 404 });
  } catch (err) {
    return Response.json({ error: (err as Error).message }, { status: 500 });
  } finally {
    db.close();
  }
}
