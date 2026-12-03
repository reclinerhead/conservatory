import { describe, expect, it } from "vitest";
import { gardenPlant, GARDEN_PLANTS } from "./garden-plants";
import { GLOSSARY } from "./glossary";
import { capReached } from "./health";
import {
  bloomWords,
  dailyMax,
  DEFAULT_DAILY_MAX,
  factsLine,
  failureWords,
  heightWords,
  KIND_TERM,
  kindLabel,
  MAX_DESCRIPTION,
  MAX_NAME,
  MAX_NOTE,
  MAX_PLANTS,
  missing,
  missingLine,
  noteRequest,
  ownedMatch,
  paintedCaption,
  photoCaption,
  pixels,
  planSnapshot,
  plantRequest,
  spotPatch,
  sunLabel,
  sunTerm,
  waitingPhrases,
  type PlanPlant,
} from "./planner";

const DESCRIPTION = "The narrow strip between the sidewalk and the garage wall.";
const zinnia: PlanPlant = { key: "zinnia", name: "Zinnia", note: null };
const ready = { name: "Garage side", description: DESCRIPTION, photoId: 5, plants: [zinnia] };
const listed = (key: string) => {
  const p = gardenPlant(key);
  if (!p) throw new Error(`the list has no ${key}`);
  return p;
};

describe("missing", () => {
  it("is empty for a spot with a name, a chosen photo, a description and a plant", () => {
    expect(missing(ready)).toEqual([]);
    expect(missingLine([])).toBe("");
  });
  it("names each missing piece, in the page's order", () => {
    expect(missing({ ...ready, name: "  " })).toEqual(["name"]);
    expect(missing({ ...ready, photoId: null })).toEqual(["photo"]);
    expect(missing({ ...ready, plants: [] })).toEqual(["plants"]);
    expect(missing({ name: "", description: "", photoId: null, plants: [] })).toEqual(["name", "photo", "description", "plants"]);
  });
  it("wants a description of 10 to 300 characters once trimmed", () => {
    expect(missing({ ...ready, description: "  by a wall  " })).toEqual(["description"]); // 9
    expect(missing({ ...ready, description: "by the wall" })).toEqual([]);
    expect(missing({ ...ready, description: "x".repeat(MAX_DESCRIPTION) })).toEqual([]);
    expect(missing({ ...ready, description: "x".repeat(MAX_DESCRIPTION + 1) })).toEqual(["description"]);
  });
  it("takes at most 12 plants", () => {
    expect(missing({ ...ready, plants: Array(MAX_PLANTS).fill(zinnia) })).toEqual([]);
    expect(missing({ ...ready, plants: Array(MAX_PLANTS + 1).fill(zinnia) })).toEqual(["plants"]);
  });
  it("says what is still needed in a sentence", () => {
    expect(missingLine(["photo"])).toBe("Still needed: a photo of it.");
    expect(missingLine(["name", "plants"])).toBe("Still needed: a name for the spot and at least one plant.");
    expect(missingLine(["name", "photo", "description", "plants"])).toBe("Still needed: a name for the spot, a photo of it, where the bed is in the photo and at least one plant.");
  });
});

describe("a plant's facts", () => {
  it("says the kind, and a vine with it", () => {
    expect(kindLabel({ kind: "perennial", vine: false })).toBe("Perennial");
    expect(kindLabel({ kind: "annual", vine: true })).toBe("Annual vine");
    expect(kindLabel({ kind: "perennial", vine: true })).toBe("Perennial vine");
    expect(kindLabel({ kind: "shrub", vine: true })).toBe("Climbing shrub");
    expect(kindLabel({ kind: "bulb", vine: false })).toBe("Bulb");
  });
  it("says every sun exposure a plant takes, whatever order the list gives them in", () => {
    expect(sunLabel(["full"])).toBe("Full sun");
    expect(sunLabel(["full", "part"])).toBe("Full or part sun");
    expect(sunLabel(["part", "full"])).toBe("Full or part sun");
    expect(sunLabel(["part"])).toBe("Part sun");
    expect(sunLabel(["part", "shade"])).toBe("Part sun or shade");
    expect(sunLabel(["full", "part", "shade"])).toBe("Sun or shade");
    expect(sunTerm(["part", "full"])).toBe("full-sun");
    expect(sunTerm(["part", "shade"])).toBe("part-sun");
    expect(sunTerm(["shade"])).toBe("shade");
  });
  it("says heights in feet to the nearest half, and in inches under a foot", () => {
    expect(heightWords({ height: [24, 48], vine: false })).toBe("2 to 4 ft tall");
    expect(heightWords({ height: [12, 36], vine: false })).toBe("1 to 3 ft tall");
    expect(heightWords({ height: [8, 18], vine: false })).toBe("8 in to 1½ ft tall");
    expect(heightWords({ height: [4, 8], vine: false })).toBe("4 to 8 in tall");
    expect(heightWords({ height: [12, 40], vine: false })).toBe("1 to 3½ ft tall");
    expect(heightWords({ height: [6, 6], vine: false })).toBe("6 in tall");
    expect(heightWords({ height: [72, 120], vine: true })).toBe("climbs 6 to 10 ft");
  });
  it("says the bloom months, to frost, and a single month", () => {
    expect(bloomWords({ bloom: [6, 9], toFrost: false })).toBe("in bloom June to September");
    expect(bloomWords({ bloom: [7, 10], toFrost: true })).toBe("in bloom July to frost");
    expect(bloomWords({ bloom: [5, 5], toFrost: false })).toBe("in bloom in May");
  });
  it("puts the height and the bloom on one line for a plant from the list", () => {
    expect(factsLine(listed("zinnia"))).toBe("1 to 3 ft tall, in bloom June to frost");
    const vine = GARDEN_PLANTS.find((p) => p.vine);
    expect(vine && factsLine(vine)).toMatch(/^Climbs .+ ft, in bloom /);
  });
  it("has a glossary entry behind every kind and every sun tag in the list", () => {
    for (const p of GARDEN_PLANTS) {
      expect(GLOSSARY[KIND_TERM[p.kind]], p.key).toBeDefined();
      expect(GLOSSARY[sunTerm(p.sun)], p.key).toBeDefined();
      expect(sunLabel(p.sun), p.key).not.toBe("Sun not known");
    }
  });
  it("finds the household's own species for a listed plant, a genus entry included", () => {
    const owned = [{ scientificName: "Echinacea purpurea", id: 1 }, { scientificName: "Tagetes patula", id: 2 }];
    expect(ownedMatch("Echinacea purpurea", owned)?.id).toBe(1);
    expect(ownedMatch("echinacea  PURPUREA", owned)?.id).toBe(1);
    expect(ownedMatch("Tagetes", owned)?.id).toBe(2); // the list names marigolds by their genus
    expect(ownedMatch("Zinnia elegans", owned)).toBeUndefined();
    expect(ownedMatch("Echinacea", [{ scientificName: "Echinaceae" }])).toBeUndefined();
  });
});

describe("planSnapshot", () => {
  it("copies each plant's facts from the list, in the plan's order", () => {
    const z = listed("zinnia");
    const snap = planSnapshot({
      name: " Garage side ",
      description: `  ${DESCRIPTION}  `,
      plants: [
        { key: null, name: "Grandma's pink rose", note: " by the door " },
        { key: "zinnia", name: "Zinnia", note: null },
      ],
    });
    expect(snap).toEqual({
      spot: "Garage side",
      description: DESCRIPTION,
      plants: [
        { name: "Grandma's pink rose", scientific: null, kind: null, height: null, note: "by the door" },
        { name: "Zinnia", scientific: z.scientific, kind: "annual", height: "1 to 3 ft tall", note: null },
      ],
    });
  });
  it("says a vine's kind and how high it climbs", () => {
    const vine = GARDEN_PLANTS.find((p) => p.vine && p.kind === "annual");
    if (!vine) throw new Error("the list has no annual vine");
    const [p] = planSnapshot({ name: "x", description: DESCRIPTION, plants: [{ key: vine.key, name: vine.common, note: "" }] }).plants;
    expect(p.kind).toBe("annual vine");
    expect(p.height).toMatch(/^climbs /);
    expect(p.note).toBeNull();
  });
  it("treats a key the list no longer has as a plant typed by hand", () => {
    const [p] = planSnapshot({ name: "x", description: DESCRIPTION, plants: [{ key: "no-such-plant", name: "Mystery", note: null }] }).plants;
    expect(p).toEqual({ name: "Mystery", scientific: null, kind: null, height: null, note: null });
  });
});

describe("waitingPhrases", () => {
  it("names the plan's own plants, a vine in its own words, then three that name none", () => {
    const vine = GARDEN_PLANTS.find((p) => p.vine);
    if (!vine) throw new Error("the list has no vine");
    const phrases = waitingPhrases([
      { key: "zinnia", name: "Zinnia", note: null },
      { key: vine.key, name: "Morning glory", note: null },
      { key: null, name: "Grandma's pink rose", note: null },
    ]);
    expect(phrases.slice(0, 3)).toEqual(["Planting the zinnia…", "Training the morning glory up its support…", "Tucking in the grandma's pink rose…"]);
    expect(phrases).toHaveLength(6);
    expect(phrases.slice(3).every((p) => p.endsWith("…") && !/zinnia|glory|rose/.test(p))).toBe(true);
  });
  it("still has something to say for an empty plan", () => {
    expect(waitingPhrases([])).toHaveLength(3);
  });
});

describe("the daily cap", () => {
  it("defaults to 10 a day and reads a whole number", () => {
    expect(DEFAULT_DAILY_MAX).toBe(10);
    expect(dailyMax(undefined)).toBe(10);
    expect(dailyMax("")).toBe(10);
    expect(dailyMax("ten")).toBe(10);
    expect(dailyMax(" 4 ")).toBe(4);
    expect(dailyMax("0")).toBe(0);
  });
  it("counts the pictures started on the station's own day against it", () => {
    const now = new Date(2026, 11, 3, 23, 30); // 11:30 pm on Dec 3, local
    const at = (h: number, day = 3) => new Date(2026, 11, day, h, 0).toISOString();
    const today = Array.from({ length: 9 }, (_, i) => at(8 + i));
    expect(capReached(today, now, dailyMax(undefined))).toBe(false);
    expect(capReached([...today, at(22)], now, dailyMax(undefined))).toBe(true);
    expect(capReached([...today, at(22, 2)], now, dailyMax(undefined))).toBe(false); // yesterday's does not count
    expect(capReached([], now, 0)).toBe(true); // zero turns painting off
  });
});

describe("what the routes take", () => {
  it("takes any subset of a spot's name, description and chosen photo", () => {
    expect(spotPatch({})).toEqual({ ok: true });
    expect(spotPatch({ name: "  Garage   side ", description: ` ${DESCRIPTION} `, photoId: 5 })).toEqual({ ok: true, name: "Garage side", description: DESCRIPTION, photoId: 5 });
    expect(spotPatch({ name: "" })).toEqual({ ok: true, name: "" }); // a spot saves as it is edited
    expect(spotPatch({ name: "x".repeat(MAX_NAME) })).toMatchObject({ ok: true });
  });
  it("refuses a name or a description that is too long or not text, and a bad photo id", () => {
    expect(spotPatch({ name: "x".repeat(MAX_NAME + 1) })).toEqual({ ok: false, error: "the name is at most 60 characters" });
    expect(spotPatch({ description: "x".repeat(MAX_DESCRIPTION + 1) })).toEqual({ ok: false, error: "the description is at most 300 characters" });
    expect(spotPatch({ name: 3 }).ok).toBe(false);
    expect(spotPatch({ photoId: "5" }).ok).toBe(false);
    expect(spotPatch({ photoId: 0 }).ok).toBe(false);
    expect(spotPatch({ sun: "sunny" })).toEqual({ ok: false, error: "sun must be full, part or shade" });
  });
  it("takes how much sun the spot gets, and null to clear it", () => {
    expect(spotPatch({ sun: "part" })).toEqual({ ok: true, sun: "part" });
    expect(spotPatch({ sun: null })).toEqual({ ok: true, sun: null });
  });
  it("adds a plant from the list by its key, under its common name", () => {
    expect(plantRequest({ key: "zinnia" })).toEqual({ ok: true, key: "zinnia", name: "Zinnia" });
    expect(plantRequest({ key: "zinnia", name: "ignored" })).toEqual({ ok: true, key: "zinnia", name: "Zinnia" });
    expect(plantRequest({ key: "no-such-plant" })).toEqual({ ok: false, error: "no such plant in the list" });
  });
  it("adds a plant as it was typed", () => {
    expect(plantRequest({ name: "  Grandma's   pink rose " })).toEqual({ ok: true, key: null, name: "Grandma's pink rose" });
    expect(plantRequest({ name: "   " }).ok).toBe(false);
    expect(plantRequest({}).ok).toBe(false);
    expect(plantRequest({ name: "x".repeat(MAX_NAME + 1) }).ok).toBe(false);
  });
  it("takes a note of at most 120 characters, and an empty one clears it", () => {
    expect(noteRequest({ note: "  At the back,\n against the wall " })).toEqual({ ok: true, note: "At the back, against the wall" });
    expect(noteRequest({ note: "" })).toEqual({ ok: true, note: null });
    expect(noteRequest({ note: null })).toEqual({ ok: true, note: null });
    expect(noteRequest({ note: "x".repeat(MAX_NOTE) })).toMatchObject({ ok: true });
    expect(noteRequest({ note: "x".repeat(MAX_NOTE + 1) })).toEqual({ ok: false, error: "the note is at most 120 characters" });
    expect(noteRequest({}).ok).toBe(false);
  });
  it("reads a photo's size only from a whole number of pixels", () => {
    expect(pixels("1280")).toBe(1280);
    expect(pixels("0")).toBeNull();
    expect(pixels("12.5")).toBeNull();
    expect(pixels("999999")).toBeNull();
    expect(pixels(null)).toBeNull();
  });
});

describe("a picture on the page", () => {
  it("says why one failed, keeping the gateway's own words", () => {
    expect(failureWords("PaintError: the gateway has no credits to bill (402)")).toBe("Fern couldn't get a picture from the model: the gateway has no credits to bill (402).");
    expect(failureWords("PaintError: the model sent no picture, only words: I can't do that.")).toBe("Fern couldn't get a picture from the model: the model sent no picture, only words: I can't do that.");
    expect(failureWords("LookupError: the photo this picture was to be painted on has been removed")).toBe("The photo this picture was to be painted on was removed or could not be read.");
    expect(failureWords("Interrupted: Fern stopped while this picture was being painted")).toBe("Fern was restarted while it was painting.");
    expect(failureWords("Off: Fern has no AI_GATEWAY_API_KEY")).toBe("The planner's painting is off on this box: Fern has no model key.");
    expect(failureWords("ValueError: the plan has no plants")).toBe("Something went wrong before Fern could finish: the plan has no plants.");
    expect(failureWords(null)).toBe("Something went wrong before Fern could finish.");
  });
  it("captions the painting and the photo", () => {
    expect(paintedCaption("2026-12-02T18:20:00.000Z", 2)).toBe("Painted Dec 2, 2026 · picture 2");
    expect(paintedCaption(null, 1)).toBe("Painted · picture 1");
    expect(photoCaption({ takenAt: "2026-12-02T13:14:00", uploadedAt: "2026-12-03T09:00:00.000Z" })).toBe("Your photo · Dec 2, 2026");
    expect(photoCaption({ takenAt: null, uploadedAt: "2026-12-03T09:00:00.000Z" })).toBe("Your photo · Dec 3, 2026");
  });
});
