import { describe, expect, it } from "vitest";
import { GARDEN_PLANTS, type GardenPlant } from "./garden-plants";
import { concerns, matchedLine, parseZone, suggestGardenPlants, suggestionReason, SUGGEST_AT_A_TIME } from "./planner-advice";

// Plants of the tests' own, so a corrected fact in the list never breaks a rule's test.
const plant = (over: Partial<GardenPlant>): GardenPlant => ({
  key: "test",
  common: "Test plant",
  also: [],
  scientific: "Testus plantus",
  kind: "perennial",
  vine: false,
  sun: ["full"],
  height: [24, 48],
  bloom: [6, 9],
  toFrost: false,
  zones: [3, 8],
  colours: ["pink"],
  popular: 1,
  ...over,
});
const zinnia = plant({ key: "zinnia", common: "Zinnia", kind: "annual", height: [12, 36], bloom: [6, 10], toFrost: true, zones: undefined });
const hosta = plant({ key: "hosta", common: "Hosta", sun: ["part", "shade"], height: [12, 30], bloom: [7, 8] });
const glory = plant({ key: "glory", common: "Morning glory", kind: "annual", vine: true, height: [72, 120], zones: undefined });
const astilbe = plant({ key: "astilbe", common: "Astilbe", sun: ["part", "shade"], height: [18, 36], bloom: [6, 6], zones: [4, 8] });
const leads = (p: GardenPlant | undefined, sun: Parameters<typeof concerns>[1], zone: string | null) => concerns(p, sun, zone).map((c) => `${c.lead} ${c.expect}`);

describe("parseZone", () => {
  it("reads a zone the way Fern does", () => {
    expect(parseZone("6a")).toBe("6a");
    expect(parseZone(" Zone 10B ")).toBe("10b");
    expect(parseZone("usda zone 7")).toBe("7");
    expect(parseZone("14")).toBeNull();
    expect(parseZone("6c")).toBeNull();
    expect(parseZone("")).toBeNull();
    expect(parseZone(undefined)).toBeNull();
  });
});

describe("concerns", () => {
  it("says a plant wants more sun than the spot has, and what to expect", () => {
    expect(leads(zinnia, "part", null)).toEqual(["Wants full sun, and this spot is part sun. Expect taller, floppier stems and fewer flowers."]);
    expect(leads(zinnia, "shade", null)).toEqual(["Wants full sun, and this spot is in shade. Expect taller, floppier stems and fewer flowers."]);
    expect(leads(plant({ sun: ["full", "part"] }), "shade", null)).toEqual(["Wants full or part sun, and this spot is in shade. Expect taller, floppier stems and fewer flowers."]);
  });
  it("says it in a vine's own words", () => {
    expect(leads(glory, "part", null)).toEqual(["Wants full sun, and this spot is part sun. It will still climb, but expect fewer flowers."]);
  });
  it("says a plant wants less sun than the spot has", () => {
    expect(leads(plant({ sun: ["shade"] }), "full", null)).toEqual(["Prefers shade, and this spot is full sun. The leaves may scorch in the afternoon."]);
    expect(leads(hosta, "full", null)).toEqual(["Prefers part sun or shade, and this spot is full sun. The leaves may scorch in the afternoon."]);
    expect(leads(plant({ sun: ["shade"] }), "part", null)).toEqual(["Prefers shade, and this spot is part sun. The leaves may scorch in the afternoon."]);
  });
  it("has nothing to say when the spot's sun is one the plant takes, or none was chosen", () => {
    expect(concerns(hosta, "part", null)).toEqual([]);
    expect(concerns(hosta, "shade", null)).toEqual([]);
    expect(concerns(plant({ sun: ["full", "part", "shade"] }), "shade", null)).toEqual([]);
    expect(concerns(zinnia, null, null)).toEqual([]);
  });
  it("says a plant is not hardy in a zone too cold for it, or wants colder winters", () => {
    expect(leads(plant({ zones: [7, 10] }), null, "6a")).toEqual(["Not hardy in zone 6a. It is unlikely to come back next spring."]);
    expect(leads(plant({ zones: [3, 8] }), null, "9a")).toEqual(["Wants colder winters than zone 9a has. It may not bloom well."]);
    expect(concerns(plant({ zones: [3, 8] }), null, "3")).toEqual([]);
    expect(concerns(plant({ zones: [3, 8] }), null, "8b")).toEqual([]);
    expect(concerns(plant({ kind: "bulb", zones: [8, 11] }), null, "6a")).toHaveLength(1); // a tender bulb is told it will not come back
  });
  it("never gives an annual a zone note, and gives none with no zone set", () => {
    expect(concerns(plant({ kind: "annual", zones: [9, 11] }), null, "6a")).toEqual([]);
    expect(concerns(zinnia, null, "2")).toEqual([]);
    expect(concerns(plant({ zones: [7, 10] }), null, null)).toEqual([]);
    expect(concerns(plant({ zones: undefined }), null, "6a")).toEqual([]);
  });
  it("gives both at once, sun first", () => {
    const both = concerns(plant({ sun: ["full"], zones: [7, 10] }), "shade", "6a");
    expect(both.map((c) => c.about)).toEqual(["sun", "zone"]);
    expect(both[1].lead).toBe("Not hardy in zone 6a.");
  });
  it("has nothing to say about a plant typed by hand", () => {
    expect(concerns(undefined, "shade", "6a")).toEqual([]);
  });
  it("gives the issue's garage spot its notes from the real list: part sun troubles the zinnia and the morning glory, not the coneflower", () => {
    const real = (key: string) => GARDEN_PLANTS.find((p) => p.key === key);
    expect(concerns(real("zinnia"), "part", "6a")).toHaveLength(1);
    expect(concerns(real("morning-glory"), "part", "6a")[0].expect).toBe("It will still climb, but expect fewer flowers.");
    expect(concerns(real("purple-coneflower"), "part", "6a")).toEqual([]);
  });
});

describe("suggestGardenPlants", () => {
  const keys = (s: ReturnType<typeof suggestGardenPlants>) => s.map((x) => x.plant.key);
  const all = (sun: Parameters<typeof suggestGardenPlants>[0], zone: string | null, plan: Array<string | null> = []) => suggestGardenPlants(sun, zone, plan, [], 1000).map((s) => s.plant);

  it("offers three at a time", () => {
    expect(SUGGEST_AT_A_TIME).toBe(3);
    expect(suggestGardenPlants(null, null, [])).toHaveLength(3);
  });
  it("with no sun and no zone, offers anything on the list", () => {
    expect(all(null, null)).toHaveLength(GARDEN_PLANTS.length);
  });
  it("keeps to plants that do well in the spot's sun", () => {
    const shade = all("shade", null);
    expect(shade.length).toBeGreaterThan(0);
    expect(shade.every((p) => p.sun.includes("shade"))).toBe(true);
    expect(shade.length).toBeLessThan(GARDEN_PLANTS.length);
  });
  it("keeps to annuals and plants hardy in the zone", () => {
    const cold = all(null, "3a");
    expect(cold.every((p) => p.kind === "annual" || !p.zones || (p.zones[0] <= 3 && p.zones[1] >= 3))).toBe(true);
    expect(cold.some((p) => p.kind === "annual")).toBe(true);
    expect(cold.length).toBeLessThan(GARDEN_PLANTS.length);
  });
  it("applies both together", () => {
    const both = all("shade", "3a");
    expect(both.every((p) => p.sun.includes("shade") && (p.kind === "annual" || !p.zones || (p.zones[0] <= 3 && p.zones[1] >= 3)))).toBe(true);
    expect(both.length).toBeLessThan(all("shade", null).length);
  });
  it("leaves out what is already in the plan, and ignores a hand-typed plant or a key the list has lost", () => {
    const plan = ["zinnia", "marigold", null, "no-such-plant"];
    const offered = all(null, null, plan);
    expect(offered.some((p) => p.key === "zinnia" || p.key === "marigold")).toBe(false);
    expect(offered).toHaveLength(GARDEN_PLANTS.length - 2);
  });
  it("gives the next three when the first were seen, and runs out", () => {
    const first = keys(suggestGardenPlants("shade", "6a", []));
    const next = keys(suggestGardenPlants("shade", "6a", [], first));
    expect(next).toHaveLength(3);
    expect(next.some((k) => first.includes(k))).toBe(false);
    const everything = all("shade", "6a").map((p) => p.key);
    expect(suggestGardenPlants("shade", "6a", [], everything)).toEqual([]);
    expect(suggestGardenPlants("shade", "6a", [], everything.slice(2))).toHaveLength(2);
  });
  it("for an empty plan, starts with the commonest plants and makes the three different", () => {
    const three = suggestGardenPlants("full", "6a", []).map((s) => s.plant);
    expect(three[0].popular).toBe(1);
    // Each pick counts as planted when the next is chosen: no two stand at the same height.
    const band = (p: GardenPlant) => (p.vine ? "vine" : p.height[1] < 12 ? "low" : p.height[1] <= 36 ? "mid" : "tall");
    expect(new Set(three.map(band)).size).toBe(3);
  });
  it("puts a height the plan lacks first", () => {
    // Coneflower (over 3 ft) and zinnia (1 to 3 ft): the plan has nothing low and no vine.
    const [first, second] = suggestGardenPlants("full", "6a", ["purple-coneflower", "zinnia"]).map((s) => s.plant);
    expect(first.vine || first.height[1] < 12).toBe(true);
    expect(second.vine || second.height[1] < 12).toBe(true);
    expect(first.vine).not.toBe(second.vine);
  });
  it("then bloom in months the plan does not cover, then a kind it has none of, then how common the plant is", () => {
    // A plan with every height: one low, one middling, one tall and a vine, all annuals in bloom June to frost.
    const plan = ["sweet-alyssum", "zinnia", "cosmos", "morning-glory"];
    const ranked = all(null, null, plan);
    const months = (p: GardenPlant) => p.bloom[0] < 5 || (!p.toFrost && p.bloom[1] > 10); // sweet alyssum starts in May
    const firstWithout = ranked.findIndex((p) => !months(p));
    expect(firstWithout).toBeGreaterThan(0);
    expect(ranked.slice(0, firstWithout).every(months)).toBe(true);
    // The plan is all annuals, so the first pick comes back each year.
    expect(ranked[0].kind).not.toBe("annual");
    expect(ranked[0].popular).toBe(Math.min(...ranked.filter((p) => months(p) && p.kind !== "annual").map((p) => p.popular)));
  });
});

describe("the reasons", () => {
  it("say the kind and height, then when it blooms, for an empty plan", () => {
    expect(suggestionReason(hosta, [])).toBe("Perennial, 1 to 2½ ft. In bloom July and August.");
    expect(suggestionReason(glory, [])).toBe("Annual vine, climbs 6 to 10 ft. In bloom June to September.");
    expect(suggestionReason(zinnia, [])).toBe("Annual, 1 to 3 ft. In bloom June to frost.");
    expect(suggestionReason(astilbe, [])).toBe("Perennial, 1½ to 3 ft. In bloom in June.");
  });
  it("say which height the plan has none of", () => {
    expect(suggestionReason(glory, [zinnia])).toBe("Annual vine, climbs 6 to 10 ft. Your plan has no climber yet.");
    expect(suggestionReason(plant({ height: [4, 8] }), [zinnia])).toBe("Perennial, 4 to 8 in. Your plan has nothing under a foot yet.");
    expect(suggestionReason(plant({ height: [24, 48] }), [zinnia])).toBe("Perennial, 2 to 4 ft. Your plan has nothing over 3 ft yet.");
    expect(suggestionReason(zinnia, [plant({ height: [24, 48] })])).toBe("Annual, 1 to 3 ft. Your plan has nothing between 1 and 3 ft yet.");
  });
  it("name one of the plan's own plants when the bloom gap is the reason", () => {
    const late = plant({ common: "Bee balm", height: [18, 36], bloom: [7, 8] });
    expect(suggestionReason(late, [astilbe])).toBe("Perennial, 1½ to 3 ft. In bloom July and August, after your astilbe has finished.");
    const early = plant({ common: "Bleeding heart", height: [18, 36], bloom: [4, 5] });
    expect(suggestionReason(early, [astilbe])).toBe("Perennial, 1½ to 3 ft. In bloom April and May, before your astilbe starts.");
  });
  it("say a kind the plan has none of when the height and the months are covered", () => {
    const perennial = plant({ height: [12, 36], bloom: [7, 8] });
    expect(suggestionReason(perennial, [zinnia])).toBe("Perennial, 1 to 3 ft. It comes back each year, where the rest of your plan is annuals.");
    const annual = plant({ kind: "annual", height: [18, 36], bloom: [6, 6], zones: undefined });
    expect(suggestionReason(annual, [astilbe])).toBe("Annual, 1½ to 3 ft. It blooms all season, where the rest of your plan comes and goes.");
  });
  it("fall back to when it blooms when it adds nothing new", () => {
    expect(suggestionReason(plant({ kind: "annual", height: [12, 24], bloom: [7, 8], zones: undefined }), [zinnia])).toBe("Annual, 1 to 2 ft. In bloom July and August.");
  });
  it("come with every suggestion", () => {
    for (const s of suggestGardenPlants("part", "6a", ["purple-coneflower"])) expect(s.reason).toMatch(/^[A-Z].+\.$/);
  });
  it("say what was matched", () => {
    expect(matchedLine("part", "6a")).toBe("Part sun, zone 6a");
    expect(matchedLine(null, "6a")).toBe("Zone 6a");
    expect(matchedLine("shade", null)).toBe("Shade");
    expect(matchedLine(null, null)).toBe("");
  });
});
