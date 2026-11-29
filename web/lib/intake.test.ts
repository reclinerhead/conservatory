import { describe, expect, it } from "vitest";
import { intakeConfig, keyMatches, parseIntake, toggleSelected } from "./intake";

const ID = "3fa85f64-5717-4562-b3fc-2c963f66afa6";

// The body as Immich v3.4.2's webhook action builds it: { type, trigger, data }.
function body(asset: Record<string, unknown>) {
  return { type: "AssetV1", trigger: "AssetTagged", data: { asset: { id: ID, type: "IMAGE", originalFileName: "IMG_0412.heic", ...asset } } };
}

describe("parseIntake", () => {
  it("reads a tagged photo: its id and when it was taken", () => {
    const got = parseIntake(body({ localDateTime: "2026-11-20T09:03:22+00:00", exifInfo: { dateTimeOriginal: "2026-11-20T14:03:22+00:00" } }));
    expect(got).toEqual({ kind: "photo", assetId: ID, takenAt: "2026-11-20T14:03:22+00:00" });
  });

  it("falls back to Immich's own date when the photo carries none", () => {
    expect(parseIntake(body({ localDateTime: "2019-10-07T01:08:24.000Z", exifInfo: { dateTimeOriginal: null } }))).toMatchObject({ takenAt: "2019-10-07T01:08:24.000Z" });
    expect(parseIntake(body({ localDateTime: "2019-10-07T01:08:24.000Z", exifInfo: null }))).toMatchObject({ takenAt: "2019-10-07T01:08:24.000Z" });
  });

  it("has no date when neither is one", () => {
    expect(parseIntake(body({}))).toEqual({ kind: "photo", assetId: ID, takenAt: null });
    expect(parseIntake(body({ localDateTime: "yesterday", exifInfo: { dateTimeOriginal: 1763647402 } }))).toMatchObject({ kind: "photo", takenAt: null });
  });

  it("stores the id in one case, so the same asset is the same reference", () => {
    expect(parseIntake(body({ id: ID.toUpperCase() }))).toMatchObject({ kind: "photo", assetId: ID });
  });

  it("refuses a body with no asset id, or one that is not an id", () => {
    for (const b of [null, "x", {}, { data: {} }, { data: { asset: null } }, body({ id: undefined }), body({ id: 7 }), body({ id: "../../admin" }), body({ id: `${ID}/original` })]) {
      expect(parseIntake(b).kind).toBe("bad");
    }
  });

  it("ignores a video, and anything else that is not a still image", () => {
    expect(parseIntake(body({ type: "VIDEO" }))).toEqual({ kind: "ignored", reason: "not an image" });
    expect(parseIntake(body({ type: undefined })).kind).toBe("ignored");
  });
});

describe("keyMatches", () => {
  it("matches the configured key and nothing else", () => {
    expect(keyMatches("s3cret-key", "s3cret-key")).toBe(true);
    expect(keyMatches("s3cret-kez", "s3cret-key")).toBe(false);
    expect(keyMatches("s3cret", "s3cret-key")).toBe(false); // a prefix
    expect(keyMatches("s3cret-key-and-more", "s3cret-key")).toBe(false);
    expect(keyMatches("", "s3cret-key")).toBe(false);
    expect(keyMatches(null, "s3cret-key")).toBe(false); // no header sent
  });

  it("never matches when no key is configured", () => {
    expect(keyMatches("", "")).toBe(false);
    expect(keyMatches("anything", undefined)).toBe(false);
    expect(keyMatches(null, null)).toBe(false);
  });
});

describe("intakeConfig", () => {
  const all = { CONSERVATORY_INTAKE_KEY: "k", IMMICH_URL: "http://127.0.0.1:2283/", IMMICH_API_KEY: "a" };

  it("is on with all three set, the address without its trailing slash", () => {
    expect(intakeConfig(all)).toEqual({ key: "k", immichUrl: "http://127.0.0.1:2283", immichApiKey: "a" });
  });

  it("is off when any one is unset or blank", () => {
    expect(intakeConfig({})).toBeNull();
    for (const name of Object.keys(all)) {
      expect(intakeConfig({ ...all, [name]: undefined })).toBeNull();
      expect(intakeConfig({ ...all, [name]: "  " })).toBeNull();
    }
  });
});

describe("toggleSelected", () => {
  it("chooses a photo, in the order tapped, and lets it go on a second tap", () => {
    let s = toggleSelected([], 4, 5);
    expect(s).toEqual({ selected: [4], full: false });
    s = toggleSelected(s.selected, 2, 5);
    expect(s.selected).toEqual([4, 2]);
    expect(toggleSelected(s.selected, 4, 5)).toEqual({ selected: [2], full: false });
  });

  it("stops at five: a sixth tap chooses nothing and says so", () => {
    const five = [1, 2, 3, 4, 5];
    const sixth = toggleSelected(five, 6, 5);
    expect(sixth.full).toBe(true);
    expect(sixth.selected).toBe(five);
    // One of the five can still be let go.
    expect(toggleSelected(five, 3, 5)).toEqual({ selected: [1, 2, 4, 5], full: false });
  });
});
