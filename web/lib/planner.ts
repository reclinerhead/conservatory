// The Garden planner (#136), pure: what a spot needs before a picture can be
// painted, the limits, how a plant's facts are said, the plan snapshot a
// picture carries to Fern, the phrases shown while one is painted, the
// household's daily cap, and what the routes must be sent. Fern paints
// (fern/paint.py); the routes and the page only read and queue. No server
// imports: the planner's client component uses this.

import { gardenPlant, type GardenKind, type GardenPlant, type GardenSun } from "./garden-plants";
import type { GlossaryKey } from "./glossary";
import { dayLabel } from "./collection";

export const MAX_NAME = 60;
export const MIN_DESCRIPTION = 10;
export const MAX_DESCRIPTION = 300;
export const MAX_NOTE = 120;
export const MAX_PLANTS = 12;
export const MAX_PHOTOS = 12;
export const DEFAULT_DAILY_MAX = 10;

/** A plant in a spot's plan: a row of garden_plants. key is the plant list's, or null for one typed by hand. */
export type PlanPlant = { key: string | null; name: string; note: string | null };

export type Missing = "name" | "photo" | "description" | "plants";

/** What a spot still lacks before "Paint the picture" can be pressed, in the page's order; empty when it is ready. */
export function missing(spot: { name: string; description: string; photoId: number | null; plants: unknown[] }): Missing[] {
  const out: Missing[] = [];
  if (spot.name.trim() === "") out.push("name");
  if (spot.photoId === null) out.push("photo");
  const d = spot.description.trim().length;
  if (d < MIN_DESCRIPTION || d > MAX_DESCRIPTION) out.push("description");
  if (spot.plants.length === 0 || spot.plants.length > MAX_PLANTS) out.push("plants");
  return out;
}

const MISSING_WORDS: Record<Missing, string> = {
  name: "a name for the spot",
  photo: "a photo of it",
  description: "where the bed is in the photo",
  plants: "at least one plant",
};

/** "Still needed: a name for the spot, a photo of it and at least one plant." Empty when nothing is. */
export function missingLine(m: Missing[]): string {
  if (m.length === 0) return "";
  const words = m.map((k) => MISSING_WORDS[k]);
  const list = words.length === 1 ? words[0] : `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`;
  return `Still needed: ${list}.`;
}

// --- a plant's facts, as the page and the prompt say them ---------------------

const KIND_WORD: Record<GardenKind, string> = { annual: "Annual", perennial: "Perennial", biennial: "Biennial", bulb: "Bulb", shrub: "Shrub" };

/** The glossary entry behind each kind's tag. */
export const KIND_TERM: Record<GardenKind, GlossaryKey> = { annual: "annual", perennial: "perennial", biennial: "biennial", bulb: "bulb", shrub: "shrub" };

/** The kind tag: "Perennial", "Annual vine", "Climbing shrub". */
export function kindLabel(p: Pick<GardenPlant, "kind" | "vine">): string {
  if (!p.vine) return KIND_WORD[p.kind];
  return p.kind === "shrub" ? "Climbing shrub" : `${KIND_WORD[p.kind]} vine`;
}

const SUN_ORDER: GardenSun[] = ["full", "part", "shade"];
const SUN_TERMS: Record<GardenSun, GlossaryKey> = { full: "full-sun", part: "part-sun", shade: "shade" };

/** The sun tag: "Full sun", "Full or part sun", "Part sun or shade", "Sun or shade". */
export function sunLabel(sun: GardenSun[]): string {
  const has = SUN_ORDER.filter((s) => sun.includes(s)).join("+");
  return (
    {
      full: "Full sun",
      part: "Part sun",
      shade: "Shade",
      "full+part": "Full or part sun",
      "part+shade": "Part sun or shade",
      "full+shade": "Sun or shade",
      "full+part+shade": "Sun or shade",
    }[has] ?? "Sun not known"
  );
}

/** The glossary entry behind a sun tag: the sunniest exposure the plant takes. */
export function sunTerm(sun: GardenSun[]): GlossaryKey {
  return SUN_TERMS[SUN_ORDER.find((s) => sun.includes(s)) ?? "full"];
}

/** Inches as a gardener says them: "8 in" under a foot, else feet to the nearest half ("1½ ft", "3 ft"). */
function length(inches: number): { n: string; unit: "in" | "ft" } {
  if (inches < 12) return { n: String(inches), unit: "in" };
  const halves = Math.round(inches / 6);
  return { n: halves % 2 === 0 ? String(halves / 2) : `${Math.floor(halves / 2)}½`, unit: "ft" };
}

/** "2 to 4 ft tall", "6 in to 3 ft tall", "8 in tall"; for a vine, "climbs 6 to 10 ft". */
export function heightWords(p: Pick<GardenPlant, "height" | "vine">): string {
  const lo = length(p.height[0]);
  const hi = length(p.height[1]);
  const span = lo.n === hi.n && lo.unit === hi.unit ? `${hi.n} ${hi.unit}` : lo.unit === hi.unit ? `${lo.n} to ${hi.n} ${hi.unit}` : `${lo.n} ${lo.unit} to ${hi.n} ${hi.unit}`;
  return p.vine ? `climbs ${span}` : `${span} tall`;
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** "in bloom June to September", "in bloom July to frost", "in bloom in May". */
export function bloomWords(p: Pick<GardenPlant, "bloom" | "toFrost">): string {
  const first = MONTHS[p.bloom[0] - 1];
  if (p.toFrost) return `in bloom ${first} to frost`;
  return p.bloom[0] === p.bloom[1] ? `in bloom in ${first}` : `in bloom ${first} to ${MONTHS[p.bloom[1] - 1]}`;
}

/** A plan row's meta line: "2 to 4 ft tall, in bloom June to September", "Climbs 6 to 10 ft, in bloom July to frost". */
export function factsLine(p: GardenPlant): string {
  const h = heightWords(p);
  return `${h[0].toUpperCase()}${h.slice(1)}, ${bloomWords(p)}`;
}

/** Lower case, accents and the hybrid sign dropped: the plant list's own comparison, for matching a species the household grows. */
function plain(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[×']/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/**
 * Which of the household's species a listed plant is, by the rule the
 * picker's "Yours" tag uses: the same scientific name, or, for an entry named
 * by its genus alone, a species of that genus. The first match, or undefined.
 */
export function ownedMatch<T extends { scientificName: string }>(scientific: string, owned: T[]): T | undefined {
  const sci = plain(scientific);
  return owned.find((o) => {
    const mine = plain(o.scientificName);
    return mine === sci || (!sci.includes(" ") && mine.startsWith(sci + " "));
  });
}

// --- the plan a picture carries ------------------------------------------------

export type SnapshotPlant = { name: string; scientific: string | null; kind: string | null; height: string | null; note: string | null };
export type PlanSnapshot = { spot: string; description: string; plants: SnapshotPlant[] };

/**
 * The plan as a picture carries it to Fern, fixed at the moment the button is
 * pressed: the description, and each plant in the plan's order with the facts
 * copied from the plant list, so a later edit to the spot or the list does
 * not change what a picture was painted from. A plant typed by hand, or one
 * whose key the list no longer has, carries its name and note alone.
 */
export function planSnapshot(spot: { name: string; description: string; plants: PlanPlant[] }): PlanSnapshot {
  return {
    spot: spot.name.trim(),
    description: spot.description.trim(),
    plants: spot.plants.map((p) => {
      const listed = p.key ? gardenPlant(p.key) : undefined;
      const note = (p.note ?? "").trim() || null;
      if (!listed) return { name: p.name, scientific: null, kind: null, height: null, note };
      return { name: p.name, scientific: listed.scientific, kind: kindLabel(listed).toLowerCase(), height: heightWords(listed), note };
    }),
  };
}

// --- the wait ------------------------------------------------------------------

const PLANTING = ["Planting the", "Finding room for the", "Tucking in the", "Watering in the"];
const CLOSING = ["Letting it all grow in…", "Waiting for midsummer…", "Stepping back for a look…"];

/**
 * What the frame says while a picture is painted, one phrase every few
 * seconds: each of the plan's plants by name ("Planting the purple
 * coneflower…", a vine "Training the morning glory up its support…"), then
 * three that name none. They pass the time; none reports a real step.
 */
export function waitingPhrases(plants: PlanPlant[]): string[] {
  const named = plants.map((p, i) => {
    const name = p.name.trim();
    const said = name ? name[0].toLowerCase() + name.slice(1) : "next plant";
    const vine = p.key ? gardenPlant(p.key)?.vine : false;
    return vine ? `Training the ${said} up its support…` : `${PLANTING[i % PLANTING.length]} ${said}…`;
  });
  return [...named, ...CLOSING];
}

// --- the daily cap -------------------------------------------------------------

/** CONSERVATORY_GARDEN_DAILY_MAX as a whole number of pictures a day; the default when unset or not one. Zero is allowed and turns painting off. */
export function dailyMax(raw: string | undefined): number {
  const t = (raw ?? "").trim();
  return /^\d+$/.test(t) ? Number(t) : DEFAULT_DAILY_MAX;
}

// --- what the routes must be sent ----------------------------------------------

export type SpotPatch = { ok: true; name?: string; description?: string; photoId?: number; sun?: GardenSun | null } | { ok: false; error: string };

/**
 * What POST /api/planner/spots and PATCH /api/planner/spots/[id] may carry,
 * any subset: name (at most 60 characters once trimmed), description (at
 * most 300) and, for PATCH, photoId (the chosen photo) and sun (full, part
 * or shade, how much the spot gets in summer; null for not said). An empty name or
 * description is allowed: a spot saves as it is edited, and the picture
 * route is what insists on them.
 */
export function spotPatch(body: unknown): SpotPatch {
  const b = (body && typeof body === "object" ? body : {}) as { name?: unknown; description?: unknown; photoId?: unknown; sun?: unknown };
  const out: { ok: true; name?: string; description?: string; photoId?: number; sun?: GardenSun | null } = { ok: true };
  if (b.name !== undefined) {
    if (typeof b.name !== "string") return { ok: false, error: "name must be text" };
    const name = b.name.replace(/\s+/g, " ").trim();
    if (name.length > MAX_NAME) return { ok: false, error: `the name is at most ${MAX_NAME} characters` };
    out.name = name;
  }
  if (b.description !== undefined) {
    if (typeof b.description !== "string") return { ok: false, error: "description must be text" };
    const description = b.description.trim();
    if (description.length > MAX_DESCRIPTION) return { ok: false, error: `the description is at most ${MAX_DESCRIPTION} characters` };
    out.description = description;
  }
  if (b.photoId !== undefined) {
    if (!Number.isInteger(b.photoId) || (b.photoId as number) <= 0) return { ok: false, error: "photoId must be a photo id" };
    out.photoId = b.photoId as number;
  }
  if (b.sun !== undefined) {
    if (b.sun !== null && b.sun !== "full" && b.sun !== "part" && b.sun !== "shade") return { ok: false, error: "sun must be full, part or shade" };
    out.sun = b.sun;
  }
  return out;
}

export type PlantRequest = { ok: true; key: string | null; name: string } | { ok: false; error: string };

/**
 * What POST /api/planner/spots/[id]/plants must carry: key, a plant from the
 * list, whose common name becomes the row's name; or name, a plant typed by
 * hand, at most 60 characters once trimmed.
 */
export function plantRequest(body: unknown): PlantRequest {
  const b = (body && typeof body === "object" ? body : {}) as { key?: unknown; name?: unknown };
  if (b.key !== undefined && b.key !== null) {
    const listed = typeof b.key === "string" ? gardenPlant(b.key) : undefined;
    return listed ? { ok: true, key: listed.key, name: listed.common } : { ok: false, error: "no such plant in the list" };
  }
  if (typeof b.name !== "string") return { ok: false, error: "name the plant" };
  const name = b.name.replace(/\s+/g, " ").trim();
  if (name === "") return { ok: false, error: "name the plant" };
  if (name.length > MAX_NAME) return { ok: false, error: `a plant's name is at most ${MAX_NAME} characters` };
  return { ok: true, key: null, name };
}

export type NoteRequest = { ok: true; note: string | null } | { ok: false; error: string };

/** What PATCH /api/planner/spots/[id]/plants/[plantId] must carry: note, at most 120 characters once trimmed; empty or null clears it. */
export function noteRequest(body: unknown): NoteRequest {
  const b = (body && typeof body === "object" ? body : {}) as { note?: unknown };
  if (b.note === null) return { ok: true, note: null };
  if (typeof b.note !== "string") return { ok: false, error: "note must be text" };
  const note = b.note.replace(/\s+/g, " ").trim();
  if (note.length > MAX_NOTE) return { ok: false, error: `the note is at most ${MAX_NOTE} characters` };
  return { ok: true, note: note || null };
}

/** A photo's width or height as the browser reported it: a whole number of pixels, or null. */
export function pixels(raw: unknown): number | null {
  const n = typeof raw === "string" && /^\d{1,5}$/.test(raw) ? Number(raw) : NaN;
  return n >= 1 && n <= 20000 ? n : null;
}

// --- a stored picture, as the page says it -------------------------------------

/**
 * Why a picture failed, in plain words. Fern stores "<Kind>: <its words>"
 * (fern/paint.py); the kind picks the sentence and the gateway's own words
 * are kept, since each names a different thing to go and fix.
 */
export function failureWords(error: string | null): string {
  const e = (error ?? "").trim();
  const rest = e.replace(/^[A-Za-z]+:\s*/, "").replace(/[.\s]+$/, "");
  if (e.startsWith("PaintError:")) return `Fern couldn't get a picture from the model: ${rest}.`;
  if (e.startsWith("LookupError:")) return "The photo this picture was to be painted on was removed or could not be read.";
  if (e.startsWith("Interrupted:")) return "Fern was restarted while it was painting.";
  if (e.startsWith("Off:")) return "The planner's painting is off on this box: Fern has no model key.";
  return e ? `Something went wrong before Fern could finish: ${rest || e}.` : "Something went wrong before Fern could finish.";
}

/** The frame's caption over a painted picture: "Painted Dec 2, 2026 · picture 2". */
export function paintedCaption(finishedAt: string | null, n: number): string {
  const day = dayLabel(finishedAt);
  return `Painted${day ? ` ${day}` : ""} · picture ${n}`;
}

/** The frame's caption over the photo itself: "Your photo · Dec 2, 2026", by when it was taken, else uploaded. */
export function photoCaption(photo: { takenAt: string | null; uploadedAt: string }): string {
  const day = dayLabel(photo.takenAt ?? photo.uploadedAt);
  return day ? `Your photo · ${day}` : "Your photo";
}
