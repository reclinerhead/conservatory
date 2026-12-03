// POST /api/planner/spots: a new spot in the Garden planner (#136). The body
// may carry a name and a description, either or neither: a spot is made by
// the first thing the gardener fills in and saves as it is edited. Answers 201
// with its id. 400 for a bad body, 503 before Fern has made the tables (v14).

import { openReadWrite } from "@/lib/db";
import { spotPatch } from "@/lib/planner";
import { hasPlanner } from "@/lib/planner-data";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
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
    const r = db.prepare("INSERT INTO garden_spots (name, description) VALUES (?, ?)").run(body.name ?? "", body.description ?? "");
    return Response.json({ id: Number(r.lastInsertRowid) }, { status: 201 });
  } catch (err) {
    return Response.json({ error: (err as Error).message }, { status: 500 });
  } finally {
    db.close();
  }
}
