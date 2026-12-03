// The Garden planner's advice (#137), pure and instant: whether a plant suits
// a spot's sun and the household's zone, and which plants from the list would
// suit it. All of it is worked out from the garden plant list (#135); no
// model is asked, nothing is queued, and none of it reaches the painting.

import { GARDEN_PLANTS, gardenPlant, type GardenPlant, type GardenSun } from "./garden-plants";
import { heightWords, kindLabel, sunLabel } from "./planner";

/**
 * The household's USDA zone as the environment gives it ("6a", "10B",
 * "zone 7") -> "6a", "10b", "7"; null when unset or not a zone. The rule is
 * Fern's parse_zone (fern/care.py), so both read CONSERVATORY_ZONE alike.
 */
export function parseZone(raw: string | undefined): string | null {
  const t = (raw ?? "")
    .trim()
    .toLowerCase()
    .replace(/^(usda\s*)?(zone\s*)?/, "");
  return /^(1[0-3]|[1-9])[ab]?$/.test(t) ? t : null;
}

const SUN_RANK: Record<GardenSun, number> = { shade: 0, part: 1, full: 2 };
const SPOT_IS: Record<GardenSun, string> = { full: "is full sun", part: "is part sun", shade: "is in shade" };

/** One thing about a plant and this spot that the gardener should know: what is mismatched, then what to expect. */
export type Concern = { about: "sun" | "zone"; lead: string; expect: string };

/**
 * What to say about a listed plant in this spot, sun first, then zone; empty
 * when it suits, when nothing is known of the spot, and for a plant typed by
 * hand (no facts). Sun: the spot's is set and is not one the plant does well
 * in. Zone: the household's is set and outside the plant's range; an annual
 * is replanted each year and is never checked. A concern never blocks
 * anything.
 */
export function concerns(plant: GardenPlant | undefined, sun: GardenSun | null, zone: string | null): Concern[] {
  if (!plant) return [];
  const out: Concern[] = [];
  if (sun && plant.sun.length > 0 && !plant.sun.includes(sun)) {
    const wants = sunLabel(plant.sun).toLowerCase();
    if (Math.max(...plant.sun.map((s) => SUN_RANK[s])) < SUN_RANK[sun]) {
      out.push({ about: "sun", lead: `Prefers ${wants}, and this spot ${SPOT_IS[sun]}.`, expect: "The leaves may scorch in the afternoon." });
    } else {
      out.push({
        about: "sun",
        lead: `Wants ${wants}, and this spot ${SPOT_IS[sun]}.`,
        expect: plant.vine ? "It will still climb, but expect fewer flowers." : "Expect taller, floppier stems and fewer flowers.",
      });
    }
  }
  const z = zone ? parseInt(zone, 10) : NaN;
  if (plant.kind !== "annual" && plant.zones && !Number.isNaN(z)) {
    if (z < plant.zones[0]) out.push({ about: "zone", lead: `Not hardy in zone ${zone}.`, expect: "It is unlikely to come back next spring." });
    else if (z > plant.zones[1]) out.push({ about: "zone", lead: `Wants colder winters than zone ${zone} has.`, expect: "It may not bloom well." });
  }
  return out;
}

/** What a suggestion was matched against, for the panel's heading: "Part sun, zone 6a", "Zone 6a", "Part sun", or "". */
export function matchedLine(sun: GardenSun | null, zone: string | null): string {
  const s = sun ? sunLabel([sun]) : "";
  if (!zone) return s;
  return s ? `${s}, zone ${zone}` : `Zone ${zone}`;
}

// --- suggestions ---------------------------------------------------------------

type Band = "vine" | "low" | "mid" | "tall";

/** Where a plant stands in a bed: a vine, under 1 ft, 1 to 3 ft, or over 3 ft, by its height at most. */
function band(p: GardenPlant): Band {
  if (p.vine) return "vine";
  return p.height[1] < 12 ? "low" : p.height[1] <= 36 ? "mid" : "tall";
}

/** The months a plant is in bloom; "to frost" runs through October. */
function bloomMonths(p: GardenPlant): number[] {
  const last = p.toFrost ? Math.max(p.bloom[1], 10) : p.bloom[1];
  const out: number[] = [];
  for (let m = p.bloom[0]; m <= last; m++) out.push(m);
  return out;
}

/** The months a plant blooms in that nothing in the plan does. */
function bloomGap(p: GardenPlant, plan: GardenPlant[]): number[] {
  const covered = new Set(plan.flatMap(bloomMonths));
  return bloomMonths(p).filter((m) => !covered.has(m));
}

const returns = (p: GardenPlant) => p.kind !== "annual";

/** What a plant would add to a plan, in the order suggestions are ranked by. */
function adds(p: GardenPlant, plan: GardenPlant[]): { band: boolean; bloom: boolean; kind: boolean } {
  return {
    band: !plan.some((q) => band(q) === band(p)),
    bloom: bloomGap(p, plan).length > 0,
    kind: !plan.some((q) => returns(q) === returns(p)),
  };
}

function suits(p: GardenPlant, sun: GardenSun | null, zone: string | null): boolean {
  if (sun && !p.sun.includes(sun)) return false;
  const z = zone ? parseInt(zone, 10) : NaN;
  if (p.kind !== "annual" && p.zones && !Number.isNaN(z) && (z < p.zones[0] || z > p.zones[1])) return false;
  return true;
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const BAND_LACK: Record<Band, string> = {
  vine: "Your plan has no climber yet.",
  low: "Your plan has nothing under a foot yet.",
  mid: "Your plan has nothing between 1 and 3 ft yet.",
  tall: "Your plan has nothing over 3 ft yet.",
};
const lowerFirst = (s: string) => s[0].toLowerCase() + s.slice(1);

/** "In bloom July and August", "In bloom June to September", "In bloom in May", "In bloom July to frost". */
function bloomSentence(p: GardenPlant): string {
  const first = MONTHS[p.bloom[0] - 1];
  if (p.toFrost) return `In bloom ${first} to frost`;
  if (p.bloom[0] === p.bloom[1]) return `In bloom in ${first}`;
  return `In bloom ${first} ${p.bloom[1] - p.bloom[0] === 1 ? "and" : "to"} ${MONTHS[p.bloom[1] - 1]}`;
}

/**
 * Why a plant is suggested, from its facts alone: its kind and height, then
 * the first thing it adds to the plan. A height the plan has none of; or
 * bloom in months the plan does not cover, said against one of the plan's
 * own plants ("In bloom July and August, after your astilbe has finished.");
 * or a kind the plan has none of. With an empty plan, or nothing to add, it
 * says when it blooms.
 */
export function suggestionReason(p: GardenPlant, plan: GardenPlant[]): string {
  const facts = `${kindLabel(p)}, ${heightWords(p).replace(/ tall$/, "")}.`;
  const a = adds(p, plan);
  if (plan.length === 0 || (!a.band && !a.bloom && !a.kind)) return `${facts} ${bloomSentence(p)}.`;
  if (a.band) return `${facts} ${BAND_LACK[band(p)]}`;
  if (a.bloom) {
    const first = Math.min(...bloomGap(p, plan));
    // Every plant in the plan has either finished before the gap's first month or not started by it.
    const before = plan.filter((q) => Math.max(...bloomMonths(q)) < first).sort((x, y) => Math.max(...bloomMonths(y)) - Math.max(...bloomMonths(x)))[0];
    if (before) return `${facts} ${bloomSentence(p)}, after your ${lowerFirst(before.common)} has finished.`;
    const after = [...plan].sort((x, y) => x.bloom[0] - y.bloom[0])[0];
    return `${facts} ${bloomSentence(p)}, before your ${lowerFirst(after.common)} starts.`;
  }
  return returns(p) ? `${facts} It comes back each year, where the rest of your plan is annuals.` : `${facts} It blooms all season, where the rest of your plan comes and goes.`;
}

export const SUGGEST_AT_A_TIME = 3;

export type Suggestion = { plant: GardenPlant; reason: string };

/**
 * Plants from the list that suit this spot, best first: those that do well
 * in the spot's sun (any, with none chosen), that are annuals or hardy in the
 * household's zone (any, with none set), and that are neither in the plan nor
 * in seen (the ones already offered). They are ranked by what the plan
 * lacks: first a height it has none of (under 1 ft, 1 to 3 ft, over 3 ft, a
 * vine), then bloom in months it does not cover, then a kind it has none of
 * (an annual among perennials, or the other way), then by how common the
 * plant is, then A to Z. Each pick counts as planted when the next is
 * chosen, so three suggestions are three different things and not three
 * vines. planKeys are the plan's rows: a null (typed by hand) or a key the
 * list no longer has is ignored.
 */
export function suggestGardenPlants(sun: GardenSun | null, zone: string | null, planKeys: Array<string | null>, seen: string[] = [], max = SUGGEST_AT_A_TIME): Suggestion[] {
  const plan = planKeys.flatMap((k) => (k ? (gardenPlant(k) ?? []) : []));
  const skip = new Set([...plan.map((p) => p.key), ...seen]);
  let left = GARDEN_PLANTS.filter((p) => !skip.has(p.key) && suits(p, sun, zone));
  const growing = [...plan];
  const out: Suggestion[] = [];
  while (out.length < max && left.length > 0) {
    const score = (p: GardenPlant) => {
      const a = adds(p, growing);
      return (a.band ? 4 : 0) + (a.bloom ? 2 : 0) + (a.kind ? 1 : 0);
    };
    const best = left.reduce((x, y) => {
      const d = score(y) - score(x) || x.popular - y.popular || x.common.localeCompare(y.common);
      return d > 0 ? y : x;
    });
    out.push({ plant: best, reason: suggestionReason(best, plan) });
    growing.push(best);
    left = left.filter((p) => p !== best);
  }
  return out;
}
