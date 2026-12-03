import { describe, expect, it } from "vitest";
import { contentTypeFor, coverPathFor, extForMime, isOrgan, mediaRelPath, originalsForThumb, referenceUrls, relPathFor, thumbPathFor, tileUrls } from "./photos";

describe("relPathFor", () => {
  it("files by upload year and month in UTC", () => {
    expect(relPathFor("abc", "jpg", new Date("2026-10-31T23:30:00Z"))).toBe("photos/2026/10/abc.jpg");
    expect(relPathFor("abc", "heic", new Date("2026-01-05T00:00:00Z"))).toBe("photos/2026/01/abc.heic");
    expect(relPathFor("abc", "jpg", new Date("2026-12-03T10:00:00Z"), "garden")).toBe("garden/2026/12/abc.jpg");
  });
});

describe("thumbPathFor", () => {
  it("mirrors Fern's thumb_path", () => {
    expect(thumbPathFor("photos/2026/10/abc.jpg")).toBe("photos/2026/10/abc.thumb.jpg");
    expect(thumbPathFor("photos/2026/10/abc.heic")).toBe("photos/2026/10/abc.thumb.jpg");
  });
});

describe("coverPathFor", () => {
  it("mirrors Fern's cover_path, and the media route serves it", () => {
    expect(coverPathFor("photos/2026/10/abc.jpg")).toBe("photos/2026/10/abc.cover.jpg");
    expect(coverPathFor("photos/2026/10/abc.heic")).toBe("photos/2026/10/abc.cover.jpg");
    expect(mediaRelPath(coverPathFor("photos/2026/10/abc.jpg").split("/"))).toBe("photos/2026/10/abc.cover.jpg");
  });
});

describe("originalsForThumb", () => {
  it("names the originals a photo's missing thumbnail can fall back to, in every extension uploads get", () => {
    expect(originalsForThumb("photos/2026/10/abc.thumb.jpg")).toEqual(["photos/2026/10/abc.jpg", "photos/2026/10/abc.png", "photos/2026/10/abc.heic"]);
    for (const ext of ["jpg", "png", "heic"]) expect(originalsForThumb(thumbPathFor(`photos/2026/10/abc.${ext}`))).toContain(`photos/2026/10/abc.${ext}`);
  });
  it("has nothing for an original or a reference thumbnail", () => {
    expect(originalsForThumb("photos/2026/10/abc.jpg")).toEqual([]);
    expect(originalsForThumb("reference/1.thumb.jpg")).toEqual([]);
  });
});

describe("extForMime and isOrgan", () => {
  it("maps known types and falls back to jpg", () => {
    expect(extForMime("image/jpeg")).toBe("jpg");
    expect(extForMime("image/HEIC")).toBe("heic");
    expect(extForMime("application/octet-stream")).toBe("jpg");
    expect(extForMime(null)).toBe("jpg");
  });
  it("accepts only the five organ tags", () => {
    expect(isOrgan("leaf")).toBe(true);
    expect(isOrgan("auto")).toBe(true);
    expect(isOrgan("root")).toBe(false);
    expect(isOrgan(3)).toBe(false);
  });
});

describe("mediaRelPath", () => {
  it("accepts exactly the shape relPathFor writes", () => {
    expect(mediaRelPath(["photos", "2026", "10", "abc.jpg"])).toBe("photos/2026/10/abc.jpg");
    expect(mediaRelPath(["photos", "2026", "10", "abc.thumb.jpg"])).toBe("photos/2026/10/abc.thumb.jpg");
    expect(mediaRelPath(["garden", "2026", "12", "abc.jpg"])).toBe("garden/2026/12/abc.jpg");
    expect(mediaRelPath(["garden", "2026", "12", "abc.thumb.jpg"])).toBe("garden/2026/12/abc.thumb.jpg");
    expect(mediaRelPath(["garden", "2026", "abc.jpg"])).toBeNull();
    expect(mediaRelPath(["garden", "..", "12", "abc.jpg"])).toBeNull();
  });
  it("refuses anything else", () => {
    expect(mediaRelPath(["photos", "2026", "abc.jpg"])).toBeNull();
    expect(mediaRelPath(["clips", "2026", "10", "abc.jpg"])).toBeNull();
    expect(mediaRelPath(["photos", "..", "10", "abc.jpg"])).toBeNull();
    expect(mediaRelPath(["photos", "2026", "10", ".abc.jpg"])).toBeNull();
    expect(mediaRelPath(["photos", "2026", "10", "abc.exe"])).toBeNull();
    expect(mediaRelPath(["photos", "2026", "10", "a b.jpg"])).toBeNull();
  });
  it("accepts a species' reference image and its thumbnail, exactly as Fern names them", () => {
    expect(mediaRelPath(["reference", "1.jpg"])).toBe("reference/1.jpg");
    expect(mediaRelPath(["reference", "12.thumb.jpg"])).toBe("reference/12.thumb.jpg");
  });
  it("refuses anything else under reference/", () => {
    expect(mediaRelPath(["reference", "a.jpg"])).toBeNull();
    expect(mediaRelPath(["reference", "1.png"])).toBeNull();
    expect(mediaRelPath(["reference", "..", "1.jpg"])).toBeNull();
    expect(mediaRelPath(["reference", "1.jpg.exe"])).toBeNull();
    expect(mediaRelPath(["reference", ".1.jpg"])).toBeNull();
    expect(mediaRelPath(["reference"])).toBeNull();
    expect(mediaRelPath(["reference", "2026", "10", "1.jpg"])).toBeNull();
  });
});

describe("referenceUrls", () => {
  it("carries the enrichment stamp so a re-fetched image is a new URL", () => {
    expect(referenceUrls("reference/1.jpg", "2026-10-31T19:39:24.355Z")).toEqual({
      url: "/media/reference/1.jpg?v=2026-10-31T19%3A39%3A24.355Z",
      thumbUrl: "/media/reference/1.thumb.jpg?v=2026-10-31T19%3A39%3A24.355Z",
    });
    expect(referenceUrls("reference/1.jpg", null)).toEqual({ url: "/media/reference/1.jpg", thumbUrl: "/media/reference/1.thumb.jpg" });
    expect(referenceUrls(null, "x")).toBeNull();
  });
});

describe("contentTypeFor", () => {
  it("knows the three servable types", () => {
    expect(contentTypeFor("photos/2026/10/a.jpg")).toBe("image/jpeg");
    expect(contentTypeFor("photos/2026/10/a.png")).toBe("image/png");
    expect(contentTypeFor("photos/2026/10/a.heic")).toBe("image/heic");
  });
});

describe("tileUrls", () => {
  it("gives an owner's photo as its thumbnail and its full file, ahead of the reference", () => {
    expect(tileUrls("photos/2026/10/abc.jpg", "reference/1.jpg", "x")).toEqual({
      thumbUrl: "/media/photos/2026/10/abc.thumb.jpg",
      imageUrl: "/media/photos/2026/10/abc.jpg",
    });
  });
  it("falls back to the reference image, both files carrying its version", () => {
    expect(tileUrls(null, "reference/1.jpg", "x")).toEqual({ thumbUrl: "/media/reference/1.thumb.jpg?v=x", imageUrl: "/media/reference/1.jpg?v=x" });
  });
  it("is empty when the species has neither", () => {
    expect(tileUrls(null, null, null)).toEqual({ thumbUrl: null, imageUrl: null });
  });
});
