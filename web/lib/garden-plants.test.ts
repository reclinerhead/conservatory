import { describe, expect, it } from "vitest";
import { GARDEN_PLANTS, GARDEN_SEARCH_MAX, gardenPlant, searchGardenPlants } from "./garden-plants";

const names = (query: string, owned: string[] = []) => searchGardenPlants(query, owned).map((m) => m.plant.common);

describe("the garden plant list", () => {
  it("holds about 150 plants", () => {
    expect(GARDEN_PLANTS.length).toBeGreaterThanOrEqual(140);
  });

  it("has well-formed entries", () => {
    const keys = new Set<string>();
    for (const p of GARDEN_PLANTS) {
      const at = p.key;
      expect(p.key, at).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      expect(keys.has(p.key), `duplicate key ${at}`).toBe(false);
      keys.add(p.key);
      expect(p.common.trim(), at).not.toBe("");
      expect(p.scientific.trim(), at).not.toBe("");
      expect(["annual", "perennial", "biennial", "bulb", "shrub"], at).toContain(p.kind);
      expect(typeof p.vine, at).toBe("boolean");
      expect(p.sun.length, at).toBeGreaterThanOrEqual(1);
      expect(new Set(p.sun).size, at).toBe(p.sun.length);
      for (const s of p.sun) expect(["full", "part", "shade"], at).toContain(s);
      expect(p.height[0], at).toBeGreaterThan(0);
      expect(p.height[0], at).toBeLessThanOrEqual(p.height[1]);
      for (const m of p.bloom) {
        expect(Number.isInteger(m), at).toBe(true);
        expect(m, at).toBeGreaterThanOrEqual(1);
        expect(m, at).toBeLessThanOrEqual(12);
      }
      expect(p.bloom[0], at).toBeLessThanOrEqual(p.bloom[1]);
      if (p.kind === "annual") expect(p.zones, at).toBeUndefined();
      else {
        expect(p.zones, at).toBeDefined();
        const [cold, warm] = p.zones!;
        expect(cold, at).toBeGreaterThanOrEqual(1);
        expect(warm, at).toBeLessThanOrEqual(13);
        expect(cold, at).toBeLessThanOrEqual(warm);
      }
      expect(p.colours.length, at).toBeGreaterThanOrEqual(1);
      expect([1, 2, 3], at).toContain(p.popular);
    }
  });

  it("gives no two plants the same name", () => {
    const seen = new Map<string, string>();
    for (const p of GARDEN_PLANTS) {
      for (const name of [p.common, ...p.also]) {
        const n = name.toLowerCase();
        expect(seen.get(n), `"${name}" names both ${seen.get(n)} and ${p.key}`).toBeUndefined();
        seen.set(n, p.key);
      }
    }
  });

  it("finds a plant by its key", () => {
    expect(gardenPlant("purple-coneflower")?.scientific).toBe("Echinacea purpurea");
    expect(gardenPlant("no-such-plant")).toBeUndefined();
  });
});

describe("searchGardenPlants", () => {
  it("matches the start of a word in the common name", () => {
    expect(names("bla")).toEqual(["Black-eyed Susan", "Blanket flower", "Blazing star"]);
    expect(names("susan")).toEqual(["Black-eyed Susan"]);
    expect(names("eyed")).toEqual(["Black-eyed Susan"]);
  });

  it("does not match the middle of a word", () => {
    expect(names("innia")).toEqual([]);
    expect(names("lack")).toEqual([]);
  });

  it("matches a name the plant is also called by", () => {
    expect(names("echin")).toContain("Purple coneflower");
    expect(names("million")).toEqual(["Calibrachoa"]);
  });

  it("matches the start of the scientific name, and only its start", () => {
    expect(names("rudb")).toEqual(["Black-eyed Susan"]);
    expect(names("hylo")).toEqual(["Sedum"]);
    expect(names("purpurea")).toEqual([]);
  });

  it("ignores case, accents, apostrophes and the hybrid sign", () => {
    expect(names("ZINN")).toEqual(["Zinnia"]);
    expect(names("zínn")).toEqual(["Zinnia"]);
    expect(names("lambs")).toEqual(["Lamb's ear"]);
    expect(names("leucanthemum sup")).toEqual(["Shasta daisy"]);
  });

  it("takes more than one word", () => {
    expect(names("black e")).toEqual(["Black-eyed Susan"]);
    expect(names("  morning   glory ")).toEqual(["Morning glory"]);
  });

  it("orders by where it matched, then how common, then A to Z", () => {
    // "sal": no common name starts with it; "Blue salvia" has it as a later
    // word; Meadow sage and Scarlet sage are also called salvias (both
    // popular 1, so A to Z); Salvia yangii matches by its scientific name.
    expect(names("sal")).toEqual(["Blue salvia", "Meadow sage", "Scarlet sage", "Russian sage"]);
    // "hy": the first word of the common name (popular 1, 1, then 3), then a
    // later word (popular 1, then 2 and 2 A to Z, then 3), then Sedum by its
    // scientific name, Hylotelephium.
    expect(names("hy")).toEqual(["Hyacinth", "Hydrangea", "Hyacinth bean", "Panicle hydrangea", "Grape hyacinth", "Smooth hydrangea", "Anise hyssop", "Sedum"]);
  });

  it("returns at most eight", () => {
    expect(searchGardenPlants("s", []).length).toBe(0);
    const many = searchGardenPlants("sw", []);
    expect(many.length).toBeLessThanOrEqual(GARDEN_SEARCH_MAX);
    expect(searchGardenPlants("co", []).length).toBe(GARDEN_SEARCH_MAX);
  });

  it("returns nothing for an empty or one-letter query", () => {
    expect(names("")).toEqual([]);
    expect(names("   ")).toEqual([]);
    expect(names("z")).toEqual([]);
    expect(names("'")).toEqual([]);
  });

  it("marks what the household already grows", () => {
    const owned = ["Rudbeckia hirta", "Hosta sieboldiana", "Ficus elastica"];
    const bla = searchGardenPlants("bla", owned);
    expect(bla.map((m) => m.owned)).toEqual([true, false, false]);
    // An entry named by its genus is theirs when they grow a species of it.
    expect(searchGardenPlants("hosta", owned)[0].owned).toBe(true);
    // A species-level entry is not theirs for a different species of the genus.
    expect(searchGardenPlants("siberian iris", ["Iris germanica"])[0].owned).toBe(false);
    // The hybrid sign and case do not get in the way.
    expect(searchGardenPlants("bearded", ["iris × germanica"])[0].owned).toBe(true);
  });
});
