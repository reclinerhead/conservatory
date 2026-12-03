"use client";

import { BASE_PATH } from "@/lib/base-path";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { OpenPhoto, PhotoLightbox, type PhotoSlide } from "@/components/lightbox";
import { Term } from "@/components/term";
import { LeafMark } from "@/components/topbar";
import { shortDay } from "@/lib/collection";
import { exifTakenAt } from "@/lib/exif";
import { gardenPlant, searchGardenPlants, type GardenSun } from "@/lib/garden-plants";
import {
  factsLine,
  KIND_TERM,
  kindLabel,
  MAX_DESCRIPTION,
  MAX_NAME,
  MAX_NOTE,
  MAX_PHOTOS,
  MAX_PLANTS,
  missing,
  missingLine,
  ownedMatch,
  paintedCaption,
  photoCaption,
  sunLabel,
  sunTerm,
  waitingPhrases,
} from "@/lib/planner";
import { concerns, matchedLine, suggestGardenPlants, suggestionReason, SUGGEST_AT_A_TIME, type Concern } from "@/lib/planner-advice";
import type { Spot, SpotPicture, SpotPlant } from "@/lib/planner-data";
import { NoRetry, withRetry } from "@/lib/retry";
import { shrinkToJpeg } from "@/lib/shrink";

// The Garden planner (#136): the three steps on the left (the spot, what to
// plant, see it) and the picture on the right. Every edit saves as it is
// made: the name and the description when their field is left, a photo, a
// plant or a note at once, each through its own route, followed by a refresh
// so the page is always what the server holds. A new spot is made by the
// first thing filled in. "Paint the picture" only queues a row; Fern paints
// (fern/paint.py), and the page asks again every few seconds until the
// picture is there, as the health check does.
//
// The advice (#137) is worked out here from the plant list, at once and with
// no model: a spot's sun, an amber note on a plant that will not like the
// spot's sun or the household's zone, and "Suggest something". None of it
// blocks the button or reaches the painting.

export type OwnedSpecies = { scientificName: string; thumbUrl: string | null };

type Done = Extract<SpotPicture, { kind: "done" }>;

const POLL_MS = 2500;
const POLL_TICKS = 144; // six minutes: twice the model call's own timeout
const PHRASE_MS = 3200;
const TILE_TINTS = ["bg-tile-4", "bg-tile-5", "bg-tile-1", "bg-tile-2", "bg-tile-3"];
const TEXTAREA = "block w-full resize-y rounded-tile border border-line-2 bg-surface px-4 py-3 text-body text-ink placeholder:text-ink-3 focus:border-line-strong";
const QUESTION = "font-bold";
const SUNS: Array<{ value: GardenSun; label: string; hours: string }> = [
  { value: "full", label: "Full sun", hours: "6 hours or more" },
  { value: "part", label: "Part sun", hours: "3 to 6 hours" },
  { value: "shade", label: "Shade", hours: "under 3" },
];

async function call(path: string, init?: RequestInit): Promise<Record<string, unknown>> {
  const r = await fetch(`${BASE_PATH}${path}`, init);
  const data = (await r.json().catch(() => ({}))) as Record<string, unknown>;
  if (!r.ok) throw new Error(typeof data.error === "string" ? data.error : `The server answered ${r.status}.`);
  return data;
}
const sending = (method: string, body: unknown): RequestInit => ({ method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
const words = (err: unknown) => (err instanceof Error ? err.message : "it did not go through");

export function Planner({ spot, owned, enabled, zone, today }: { spot: Spot | null; owned: OwnedSpecies[]; enabled: boolean; zone: string | null; today: string }) {
  const router = useRouter();
  const ids = useId();
  const fileInput = useRef<HTMLInputElement>(null);
  const making = useRef<Promise<number> | null>(null);
  const [name, setName] = useState(spot?.name ?? "");
  const [description, setDescription] = useState(spot?.description ?? "");
  // Shown from the tap, saved behind it: the notes on the plan's rows follow at once.
  const [sun, setSun] = useState<GardenSun | null>(spot?.sun ?? null);
  const [photoNote, setPhotoNote] = useState<{ kind: "busy" | "error"; text: string } | null>(null);
  const [planError, setPlanError] = useState<string | null>(null);
  const [sendingPaint, setSendingPaint] = useState(false);
  const [paintError, setPaintError] = useState<string | null>(null);
  // Which picture the frame shows: the latest by default, the photo itself ("today"), or one chosen from the strip.
  const [view, setView] = useState<"auto" | "today" | number>("auto");
  const pictures = spot?.pictures ?? [];
  const newest = pictures[0];
  const waitingId = newest?.kind === "waiting" ? newest.id : null;
  // The picture this page is waiting on: when it lands it dissolves in. One already there when the page opens does not.
  const [watching, setWatching] = useState<number | null>(waitingId);
  const [gaveUp, setGaveUp] = useState<number | null>(null);

  // While Fern has the picture, ask again every few seconds; it arrives as a refreshed page.
  useEffect(() => {
    if (waitingId === null) return;
    let n = 0;
    const t = setInterval(() => {
      n += 1;
      if (n > POLL_TICKS) {
        clearInterval(t);
        setGaveUp(waitingId);
      } else router.refresh();
    }, POLL_MS);
    return () => clearInterval(t);
  }, [waitingId, router]);

  /** The spot's id, making the spot first if this is a new one. One request however many edits ask at once. */
  function spotId(): Promise<number> {
    if (spot) return Promise.resolve(spot.id);
    making.current ??= call("/api/planner/spots", sending("POST", { name, description })).then((d) => d.id as number);
    return making.current;
  }
  /** After an edit: the page as the server now holds it. A spot just made takes its place in the address, under the same key. */
  function settle(id: number) {
    if (spot) router.refresh();
    else router.replace(`/planner?spot=${id}&k=${new URLSearchParams(window.location.search).get("k") ?? "new"}`);
  }

  /** Save the name and the description if either differs from what the server holds. */
  async function saveText() {
    const changed = spot ? name.trim() !== spot.name || description.trim() !== spot.description : name.trim() !== "" || description.trim() !== "";
    if (!changed) return;
    const id = await spotId(); // a new spot is made with both
    if (spot) await call(`/api/planner/spots/${id}`, sending("PATCH", { name, description }));
    settle(id);
  }
  const leaveText = () => void saveText().catch((err) => setPhotoNote({ kind: "error", text: `Not saved: ${words(err)}` }));

  async function addPhoto(file: File, where: string, id: number) {
    setPhotoNote({ kind: "busy", text: `Adding${where}…` }); // before the shrink, which takes a moment on a phone
    const takenAt = exifTakenAt(await file.arrayBuffer());
    const { blob, mime } = await shrinkToJpeg(file);
    // The stored photo's size, so the picture's frame can be reserved before the photo loads.
    const size = await createImageBitmap(blob).then(
      (b) => {
        const s = { width: b.width, height: b.height };
        b.close();
        return s;
      },
      () => null,
    );
    await withRetry(
      async (attempt) => {
        if (attempt > 1) setPhotoNote({ kind: "busy", text: `Adding${where} (try ${attempt})…` });
        const form = new FormData();
        form.append("file", new File([blob], file.name, { type: mime }));
        if (takenAt) form.append("takenAt", takenAt);
        if (size) {
          form.append("width", String(size.width));
          form.append("height", String(size.height));
        }
        const r = await fetch(`${BASE_PATH}/api/planner/spots/${id}/photos`, { method: "POST", body: form });
        if (r.status >= 400 && r.status < 500 && r.status !== 408 && r.status !== 429) {
          throw new NoRetry(((await r.json().catch(() => ({}))) as { error?: string }).error ?? `rejected (${r.status})`);
        }
        if (!r.ok) throw new Error(`server ${r.status}`);
      },
      { attempts: 4, baseMs: 800 },
    );
  }

  async function addPhotos(files: File[]) {
    let added = 0;
    let firstError: string | null = null;
    let id: number;
    try {
      id = await spotId();
    } catch (err) {
      setPhotoNote({ kind: "error", text: `Could not add ${files.length === 1 ? "it" : "them"}: ${words(err)}` });
      return;
    }
    for (const [i, file] of files.entries()) {
      try {
        await addPhoto(file, files.length > 1 ? ` ${i + 1} of ${files.length}` : "", id);
        added++;
      } catch (err) {
        firstError ??= words(err);
      }
    }
    setPhotoNote(firstError ? { kind: "error", text: added ? `Added ${added} of ${files.length}: ${firstError}` : `Could not add ${files.length === 1 ? "it" : "them"}: ${firstError}` } : null);
    if (added > 0) settle(id);
  }

  /** One edit to the spot through its route, then the refreshed page; a refusal goes to the line it belongs to. */
  async function edit(path: (id: number) => string, init: RequestInit, onError: (text: string) => void) {
    try {
      const id = await spotId();
      await call(path(id), init);
      settle(id);
    } catch (err) {
      onError(words(err));
    }
  }
  const photoFailed = (text: string) => setPhotoNote({ kind: "error", text });

  function chooseSun(next: GardenSun | null) {
    const was = sun;
    setSun(next);
    void edit(
      (id) => `/api/planner/spots/${id}`,
      sending("PATCH", { sun: next }),
      (text) => {
        setSun(was);
        setPhotoNote({ kind: "error", text: `Not saved: ${text}` });
      },
    );
  }

  async function paint() {
    if (!spot) return;
    setSendingPaint(true);
    setPaintError(null);
    try {
      await saveText(); // a field still in hand when the button is pressed
      const d = await call(`/api/planner/spots/${spot.id}/pictures`, { method: "POST" });
      setWatching((d.picture as { id: number }).id);
      setView("auto");
      router.refresh();
      // On a phone the button is at the foot of the form and the frame is below it; where it is already on screen, nothing scrolls.
      document.getElementById("planner-frame")?.scrollIntoView({ block: "nearest", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    } catch (err) {
      setPaintError(words(err));
    } finally {
      setSendingPaint(false);
    }
  }

  const photos = spot?.photos ?? [];
  const plants = spot?.plants ?? [];
  const chosen = photos.find((p) => p.id === spot?.photoId) ?? null;
  const done = pictures.filter((p): p is Done => p.kind === "done");
  const waiting = waitingId !== null;
  const failed = newest?.kind === "failed" ? newest : null;
  const shown: Done | null = view === "today" ? null : view === "auto" ? (waiting || failed ? null : (done[0] ?? null)) : (done.find((p) => p.id === view) ?? null);
  // The frame takes its proportions from the photo under what it shows.
  const base = (shown ? photos.find((p) => p.id === shown.photoId) : null) ?? chosen;
  const sized = base !== null && base.width !== null && base.height !== null;
  const portrait = sized && (base.height as number) > (base.width as number);

  const lacks = missing({ name, description, photoId: spot?.photoId ?? null, plants });
  const canPaint = enabled && lacks.length === 0 && !waiting && !sendingPaint;
  const paintLine = !enabled
    ? "The planner's painting is off on this box. It needs AI_GATEWAY_API_KEY in the environment Fern and the web app read."
    : (paintError ?? (lacks.length > 0 ? missingLine(lacks) : "Takes about half a minute. Every painting comes out a little different, so paint it again if you'd like another look."));

  const slides: PhotoSlide[] = [
    ...(chosen ? [{ key: "photo", src: chosen.url, alt: "The spot today", caption: photoCaption(chosen) }] : []),
    ...done.map((p) => ({ key: `picture-${p.id}`, src: p.url, alt: `Picture ${p.n} of this spot, painted from the plan`, caption: paintedCaption(p.finishedAt, p.n) })),
  ];
  const title = name.trim() || "This spot";

  return (
    <div className="flex flex-wrap items-start gap-5 sm:gap-7">
      {/* The three steps */}
      <section aria-label="Plan this spot" className="card w-full p-5 sm:max-w-[480px] sm:flex-[1_1_400px] sm:px-8 sm:py-7">
        <Step n={1} title="The spot" first>
          <label className="flex flex-col gap-2">
            <span className={QUESTION}>What do you call it?</span>
            <input type="text" value={name} maxLength={MAX_NAME} onChange={(e) => setName(e.target.value)} onBlur={leaveText} placeholder="Garage side, mailbox bed…" autoComplete="off" className="field w-full" />
          </label>

          <div className="flex flex-col gap-2">
            <span className={QUESTION}>Photos of it</span>
            <p className="text-meta text-ink-2">Stand where you&rsquo;d stop to admire it. The picture is painted on the photo you choose.</p>
            <div className="flex flex-wrap gap-2.5">
              {photos.map((p, i) => {
                const on = p.id === spot?.photoId;
                return (
                  <button
                    key={p.id}
                    type="button"
                    aria-pressed={on}
                    aria-label={`Photo ${i + 1}${on ? ", chosen" : ""}`}
                    onClick={() => (on ? undefined : void edit((id) => `/api/planner/spots/${id}`, sending("PATCH", { photoId: p.id }), photoFailed))}
                    className={`relative h-24 w-24 flex-none cursor-pointer overflow-hidden rounded-tile bg-sage ${on ? "outline outline-[3px] outline-offset-2 outline-moss" : ""}`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={p.url} alt="" loading="lazy" className="h-full w-full object-cover" />
                    {on ? (
                      <span aria-hidden className="absolute bottom-1.5 right-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-moss text-white">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M6 12.5l4 4 8-9" />
                        </svg>
                      </span>
                    ) : null}
                  </button>
                );
              })}
              {photos.length < MAX_PHOTOS ? (
                <button
                  type="button"
                  disabled={photoNote?.kind === "busy"}
                  onClick={() => fileInput.current?.click()}
                  className="flex h-24 w-24 flex-none cursor-pointer flex-col items-center justify-center gap-1 rounded-tile border border-dashed border-line-strong bg-sage text-tag font-bold text-moss-deep disabled:cursor-default disabled:opacity-60"
                >
                  <svg aria-hidden width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-moss">
                    <path d="M4 8h3l2-3h6l2 3h3v11H4z" />
                    <circle cx="12" cy="13" r="3.5" />
                  </svg>
                  Add a photo
                </button>
              ) : null}
            </div>
            {/* Reserved: the upload's progress or a refusal at the left, the chosen photo's Remove at the right, one height in every state. */}
            <div className="flex min-h-11 items-center gap-3">
              <p role="status" aria-live="polite" className={`min-w-0 flex-1 text-meta leading-snug ${photoNote?.kind === "error" ? "text-warn-ink" : "text-ink-2"}`}>
                {photoNote?.text ?? (photos.length > 1 ? "Tap a photo to paint on that one." : "")}
              </p>
              {chosen ? (
                <TwoTap
                  key={chosen.id}
                  label="Remove the chosen photo"
                  armed="Yes, remove it"
                  busy="Removing…"
                  onConfirm={() => call(`/api/planner/spots/${spot?.id}/photos/${chosen.id}`, { method: "DELETE" }).then(() => router.refresh())}
                />
              ) : null}
            </div>
            {/* No capture: a phone offers the camera or the library from one picker, a laptop a file dialog. */}
            <input
              ref={fileInput}
              type="file"
              accept="image/*,.heic,.heif"
              multiple
              className="hidden"
              onChange={(e) => {
                const files = Array.from(e.target.files ?? []).slice(0, MAX_PHOTOS - photos.length);
                e.target.value = "";
                if (files.length > 0) void addPhotos(files);
              }}
            />
          </div>

          <label className="flex flex-col gap-2">
            <span className={`flex items-baseline justify-between gap-3 ${QUESTION}`}>
              Where in the photo is the bed?
              <span className="whitespace-nowrap text-meta font-normal text-ink-2 tabular-nums">
                {description.length} of {MAX_DESCRIPTION}
              </span>
            </span>
            <textarea rows={3} maxLength={MAX_DESCRIPTION} value={description} onChange={(e) => setDescription(e.target.value)} onBlur={leaveText} className={TEXTAREA} />
            <span className="text-meta text-ink-2">Say it the way you&rsquo;d point it out to a neighbour.</span>
          </label>

          <div className="flex flex-col gap-2">
            <span className={`flex items-baseline justify-between gap-3 ${QUESTION}`}>
              <span id={`${ids}-sun`}>
                <Term k="summer-sun">How much sun in summer?</Term>
              </span>
              <span className="whitespace-nowrap text-meta font-normal text-ink-2">If you know</span>
            </span>
            <div role="group" aria-labelledby={`${ids}-sun`} className="flex flex-wrap gap-2">
              {SUNS.map((s) => (
                <button key={s.value} type="button" aria-pressed={sun === s.value} onClick={() => chooseSun(sun === s.value ? null : s.value)} className={`chip ${sun === s.value ? "chip-on" : ""}`}>
                  {s.label} <span className="font-normal opacity-80">{s.hours}</span>
                </button>
              ))}
            </div>
            <span className="text-meta text-ink-2">
              {zone ? (
                <>
                  You garden in <Term k="hardiness">zone {zone}</Term>. Plants are checked against both.
                </>
              ) : (
                "Plants are checked against this."
              )}
            </span>
          </div>
        </Step>

        <Step n={2} title="What to plant">
          <PlantPicker
            owned={owned}
            inPlan={plants.flatMap((p) => p.key ?? [])}
            full={plants.length >= MAX_PLANTS}
            error={planError}
            onAdd={(plant) => {
              setPlanError(null);
              void edit((id) => `/api/planner/spots/${id}/plants`, sending("POST", plant), setPlanError);
            }}
          />
          {plants.length === 0 ? (
            <p className="rounded-tile bg-ground px-4 py-3 text-meta text-ink-2">Nothing in the plan yet. Add what you&rsquo;d like to see here, from one plant to {MAX_PLANTS}.</p>
          ) : (
            <ul className="flex flex-col">
              {plants.map((p, i) => (
                <PlanRow
                  key={p.id}
                  plant={p}
                  thumbUrl={ownedThumb(p, owned)}
                  notes={concerns(p.key ? gardenPlant(p.key) : undefined, sun, zone)}
                  tint={TILE_TINTS[i % TILE_TINTS.length]}
                  first={i === 0}
                  onNote={(note) => void edit((id) => `/api/planner/spots/${id}/plants/${p.id}`, sending("PATCH", { note }), setPlanError)}
                  onRemove={() => void edit((id) => `/api/planner/spots/${id}/plants/${p.id}`, { method: "DELETE" }, setPlanError)}
                />
              ))}
            </ul>
          )}
          <Suggestions
            key={sun ?? "any"}
            sun={sun}
            zone={zone}
            planKeys={plants.map((p) => p.key)}
            full={plants.length >= MAX_PLANTS}
            onAdd={(key) => {
              setPlanError(null);
              void edit((id) => `/api/planner/spots/${id}/plants`, sending("POST", { key }), setPlanError);
            }}
          />
        </Step>

        <Step n={3} title="See it">
          <button type="button" onClick={() => void paint()} disabled={!canPaint} aria-busy={waiting || sendingPaint} className="btn btn-primary min-h-[52px] w-full text-lead">
            <svg aria-hidden width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M14.5 4.5l5 5L10 19H5v-5z" />
              <path d="M12 7l5 5" />
            </svg>
            {waiting || sendingPaint ? "Painting…" : "Paint the picture"}
          </button>
          {/* Reserved: three lines, so what is still needed, a refusal and the usual line are one height. */}
          <p role="status" aria-live="polite" className={`min-h-[3lh] text-meta ${paintError && enabled ? "text-warn-ink" : "text-ink-2"}`}>
            {paintLine}
          </p>
          {spot ? (
            <div className="flex min-h-[60px] items-center border-t border-sage pt-4">
              <TwoTap
                label="Delete this spot"
                armed="Yes, delete it and its pictures"
                busy="Deleting…"
                onConfirm={() =>
                  call(`/api/planner/spots/${spot.id}`, { method: "DELETE" }).then(() => {
                    router.push("/planner");
                    router.refresh();
                  })
                }
              />
            </div>
          ) : null}
        </Step>
      </section>

      {/* The picture */}
      <PhotoLightbox slides={slides} title={`Pictures of ${title}`}>
        <section aria-labelledby={`${ids}-pic`} className="card flex w-full min-w-0 flex-col gap-4 p-5 sm:flex-[999_1_560px] sm:px-8 sm:py-7">
          <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-3">
            <h2 id={`${ids}-pic`} className="min-w-0 text-section leading-tight">
              {title}, in summer
            </h2>
            <div role="group" aria-label="Which picture to show" className="flex gap-2">
              <button type="button" aria-pressed={shown === null} onClick={() => setView("today")} className={`chip ${shown === null ? "chip-on" : ""}`}>
                Today
              </button>
              <button type="button" aria-pressed={shown !== null} disabled={done.length === 0} onClick={() => setView(done[0].id)} className={`chip ${shown !== null ? "chip-on" : ""}`}>
                Planted
              </button>
            </div>
          </div>

          {/* The frame: the photo whole, at its own proportions, reserved from the moment a photo is chosen (its
              width and height stand in until it loads). A picture lies over it in the same box. With no photo yet
              it holds the usual 4 to 3. A portrait is kept to a width that fits its height on the screen. */}
          <div id="planner-frame" className={`relative scroll-mt-4 overflow-hidden rounded-[22px] bg-sage ${sized ? "" : "aspect-[4/3]"} ${portrait ? "mx-auto w-full max-w-[60dvh]" : ""}`}>
            {base === null ? null : sized ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={base.url} width={base.width as number} height={base.height as number} alt="The spot today" className="block h-auto w-full" />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={base.url} alt="The spot today" className="absolute inset-0 h-full w-full object-cover" />
            )}
            {shown ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                key={shown.id}
                src={shown.url}
                alt={`Picture ${shown.n}: the same view painted with ${plants.length > 0 ? plants.map((p) => p.name).join(", ") : "the plan"}`}
                className={`absolute inset-0 h-full w-full object-cover ${shown.id === watching ? "planner-dissolve" : ""}`}
              />
            ) : null}
            {base === null && shown === null ? (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 px-6 text-center">
                <LeafMark size={34} className="text-line-strong" />
                <p className="max-w-[34ch] text-body text-ink-2">Your photo of the spot shows here once you add one, and the picture is painted on it.</p>
              </div>
            ) : null}
            {view === "auto" && waiting ? (
              <div role="status" className="absolute inset-0 flex items-center justify-center bg-ground/85 p-6">
                {gaveUp === waitingId ? (
                  <p className="max-w-[40ch] text-body text-ink-2">Fern hasn&rsquo;t finished yet. If Fern is running, the picture will be here when you reload the page.</p>
                ) : (
                  <Painting plants={plants} seed={waitingId ?? 0} />
                )}
              </div>
            ) : view === "auto" && failed ? (
              <div role="status" className="absolute inset-0 flex items-center justify-center bg-ground/85 p-6">
                <div className="flex max-w-[44ch] flex-col items-start gap-2">
                  <span className="tag">Didn&rsquo;t finish</span>
                  <p className="text-body text-ink">{failed.why} It won&rsquo;t be tried again; paint it again when you like.</p>
                </div>
              </div>
            ) : base !== null || shown !== null ? (
              <span className="absolute bottom-3.5 left-3.5 max-w-[calc(100%-28px)] truncate rounded-pill bg-[rgba(30,42,28,.78)] px-3 py-1.5 text-meta font-semibold text-white">
                {shown ? paintedCaption(shown.finishedAt, shown.n) : chosen ? photoCaption(chosen) : "Your photo"}
              </span>
            ) : null}
          </div>

          <div className="flex min-h-11 flex-wrap items-center gap-2.5">
            <button type="button" onClick={() => void paint()} disabled={!canPaint || pictures.length === 0} className="btn btn-soft">
              <svg aria-hidden width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4 12a8 8 0 0 1 14-5.3L20 9" />
                <path d="M20 4v5h-5" />
                <path d="M20 12a8 8 0 0 1-14 5.3L4 15" />
                <path d="M4 20v-5h5" />
              </svg>
              Paint it again
            </button>
            {slides.length > 0 ? (
              <OpenPhoto slideKey={shown ? `picture-${shown.id}` : chosen ? "photo" : slides[0].key} label="See it full size" className="btn btn-ghost">
                See it full size
              </OpenPhoto>
            ) : (
              <button type="button" disabled className="btn btn-ghost">
                See it full size
              </button>
            )}
            {shown && spot ? (
              <span className="ml-auto">
                <TwoTap
                  key={shown.id}
                  label="Delete this picture"
                  armed="Yes, delete it"
                  busy="Deleting…"
                  onConfirm={() =>
                    call(`/api/planner/spots/${spot.id}/pictures/${shown.id}`, { method: "DELETE" }).then(() => {
                      setView("auto");
                      router.refresh();
                    })
                  }
                />
              </span>
            ) : null}
          </div>

          <div className="flex flex-col gap-2.5 border-t border-sage pt-4">
            <h3 className="text-h3">Every picture of this spot</h3>
            <ul className="strip">
              {done.length === 0 ? (
                <li>
                  <div className="flex aspect-square items-center justify-center rounded-[16px] border border-dashed border-line-2 bg-ground px-3 text-center">
                    <p className="text-tag leading-snug text-ink-2">Each picture you paint is kept here.</p>
                  </div>
                </li>
              ) : null}
              {done.map((p) => (
                <li key={p.id}>
                  <figure className="m-0">
                    <button
                      type="button"
                      aria-pressed={shown?.id === p.id}
                      aria-label={`Show picture ${p.n}`}
                      onClick={() => setView(p.id)}
                      className={`block aspect-square w-full cursor-pointer overflow-hidden rounded-[16px] border border-line bg-sage ${shown?.id === p.id ? "outline outline-[3px] -outline-offset-[3px] outline-moss" : ""}`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={p.thumbUrl} alt="" loading="lazy" className="h-full w-full object-cover" />
                    </button>
                    <figcaption className="mt-1.5 truncate text-center text-meta text-ink-2 tabular-nums">
                      Picture {p.n} · {shortDay(p.finishedAt ?? p.createdAt, today) ?? ""}
                    </figcaption>
                  </figure>
                </li>
              ))}
            </ul>
          </div>

          <p className="border-t border-sage pt-3.5 text-meta text-ink-2">
            A model&rsquo;s painting over your photo, not a promise. Everything is shown full-grown and in bloom at once, and it may tidy other things too, like greening up the lawn.
          </p>
        </section>
      </PhotoLightbox>
    </div>
  );
}

/** The household's own photo of a listed plant, when they grow it. */
function ownedThumb(p: SpotPlant, owned: OwnedSpecies[]): string | null {
  const listed = p.key ? gardenPlant(p.key) : undefined;
  return listed ? (ownedMatch(listed.scientific, owned)?.thumbUrl ?? null) : null;
}

/** One numbered step of the form: the numeral in a sage disc, the title, and what it holds under a hairline. */
function Step({ n, title, first = false, children }: { n: number; title: string; first?: boolean; children: React.ReactNode }) {
  return (
    <div className={`flex flex-col gap-4 ${first ? "pb-6" : "border-t border-sage py-6 last:pb-0"}`}>
      <div className="flex items-center gap-3">
        <span aria-hidden className="flex h-8 w-8 flex-none items-center justify-center rounded-full bg-sage font-display text-lead font-semibold text-moss-deep">
          {n}
        </span>
        <h2 className="text-[22px] leading-tight">
          <span className="sr-only">Step {n}: </span>
          {title}
        </h2>
      </div>
      {children}
    </div>
  );
}

/**
 * "Add a plant": a text field with the app's own list under it, the Location
 * list's recipe (DESIGN.md §4), fed by the garden plant list's search. A row
 * is the common name with the typed letters in bold, the italic binomial,
 * and "Yours" for a species the household already grows. The last row adds
 * the text just as it was typed, for a plant the list does not have. Arrows
 * move, Enter adds the row they are on (the first to begin with), Escape
 * closes. The list lies over the page, so opening it moves nothing.
 */
function PlantPicker({
  owned,
  inPlan,
  full,
  error,
  onAdd,
}: {
  owned: OwnedSpecies[];
  inPlan: string[]; // the keys already in the plan, left out of the list
  full: boolean;
  error: string | null;
  onAdd: (plant: { key: string } | { name: string }) => void;
}) {
  const id = useId();
  const list = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const typed = query.replace(/\s+/g, " ").trim();
  const matches = searchGardenPlants(
    query,
    owned.map((o) => o.scientificName),
  ).filter((m) => !inPlan.includes(m.plant.key));
  const asTyped = typed.length >= 2 && !matches.some((m) => m.plant.common.toLowerCase() === typed.toLowerCase());
  const rows = matches.length + (asTyped ? 1 : 0);
  const shown = open && rows > 0;
  const optionId = (i: number) => `${id}-option-${i}`;

  // Keep the keyboard's row, and on opening the list itself, in view: a phone's keyboard can cover it.
  useEffect(() => {
    if (!shown) return;
    (document.getElementById(`${id}-option-${active}`) ?? list.current)?.scrollIntoView({ block: "nearest" });
  }, [shown, active, id]);

  function add(i: number) {
    if (i < matches.length) onAdd({ key: matches[i].plant.key });
    else if (asTyped) onAdd({ name: typed });
    else return;
    setQuery("");
    setOpen(false);
    setActive(0);
  }

  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className={QUESTION}>
        Add a plant
      </label>
      <div className="relative">
        <span aria-hidden className="pointer-events-none absolute inset-y-0 left-0 flex w-11 items-center justify-center text-ink-2">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <circle cx="11" cy="11" r="7" />
            <path d="M20 20l-3.5-3.5" />
          </svg>
        </span>
        <input
          id={id}
          type="text"
          role="combobox"
          aria-expanded={shown}
          aria-controls={`${id}-list`}
          aria-autocomplete="list"
          aria-activedescendant={shown ? optionId(active) : undefined}
          value={query}
          disabled={full}
          maxLength={MAX_NAME}
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={(e) => {
            if ((e.key === "ArrowDown" || e.key === "ArrowUp") && rows > 0) {
              e.preventDefault();
              setOpen(true);
              setActive((active + (e.key === "ArrowDown" ? 1 : -1) + rows) % rows);
            } else if (e.key === "Enter" && shown) {
              e.preventDefault();
              add(active);
            } else if (e.key === "Escape" && open) {
              e.preventDefault();
              setOpen(false);
            }
          }}
          placeholder={full ? `A spot holds ${MAX_PLANTS} plants` : "Type a flower, shrub or vine"}
          autoComplete="off"
          className="field w-full pl-11"
        />
        <div
          ref={list}
          hidden={!shown}
          onMouseDown={(e) => e.preventDefault()}
          className="absolute inset-x-0 top-full z-20 mt-1.5 max-h-[min(420px,60dvh)] scroll-my-3 overflow-y-auto rounded-card border border-line bg-surface p-1.5 shadow-hover"
        >
          <ul id={`${id}-list`} role="listbox" aria-label="Plants that match">
            {matches.map((m, i) => {
              const at = boldAt(m.plant.common, typed);
              return (
                <li
                  key={m.plant.key}
                  id={optionId(i)}
                  role="option"
                  aria-selected={i === active}
                  onClick={() => add(i)}
                  onMouseMove={() => setActive(i)}
                  className={`flex min-h-[44px] cursor-pointer flex-wrap items-baseline gap-x-2 rounded-[22px] px-3.5 py-2 text-ink ${i === active ? "bg-sage" : ""}`}
                >
                  <span>
                    {at === null ? (
                      m.plant.common
                    ) : (
                      <>
                        {m.plant.common.slice(0, at)}
                        <b>{m.plant.common.slice(at, at + typed.length)}</b>
                        {m.plant.common.slice(at + typed.length)}
                      </>
                    )}
                  </span>
                  <span className="sp">{m.plant.scientific}</span>
                  {m.owned ? <span className="tag ml-auto self-center">Yours</span> : null}
                </li>
              );
            })}
            {asTyped ? (
              <li
                id={optionId(matches.length)}
                role="option"
                aria-selected={active === matches.length}
                onClick={() => add(matches.length)}
                onMouseMove={() => setActive(matches.length)}
                className={`flex min-h-[44px] cursor-pointer items-center rounded-[22px] px-3.5 py-2 text-meta text-ink-2 ${matches.length > 0 ? "mt-1 border-t border-sage" : ""} ${active === matches.length ? "bg-sage" : ""}`}
              >
                {matches.length > 0 ? <>Not here? Add &ldquo;{typed}&rdquo; just as you typed it.</> : <>Not here? Press Enter to add &ldquo;{typed}&rdquo; just as you typed it.</>}
              </li>
            ) : null}
          </ul>
        </div>
      </div>
      {/* Reserved: one line, for a refusal from the plan's routes. */}
      <p role="status" aria-live="polite" className="min-h-[1lh] text-meta text-warn-ink">
        {error ?? ""}
      </p>
    </div>
  );
}

/** Where the typed letters start a word of the name, to set them in bold; null when they do not. */
function boldAt(name: string, typed: string): number | null {
  if (!typed) return null;
  const at = name.toLowerCase().indexOf(typed.toLowerCase());
  return at === 0 || (at > 0 && /[\s-]/.test(name[at - 1])) ? at : null;
}

/**
 * A plant in the plan: the household's own photo of the species when they
 * grow it, else a tinted tile; the name and binomial; a tag for its kind and
 * one for its sun, each with its info mark; its height and bloom; Remove; and
 * under it the one optional field, saved when it is left. A plant typed by
 * hand has its name alone.
 */
function PlanRow({
  plant,
  thumbUrl,
  notes,
  tint,
  first,
  onNote,
  onRemove,
}: {
  plant: SpotPlant;
  thumbUrl: string | null;
  notes: Concern[];
  tint: string;
  first: boolean;
  onNote: (note: string) => void;
  onRemove: () => void;
}) {
  const listed = plant.key ? gardenPlant(plant.key) : undefined;
  const [note, setNote] = useState(plant.note ?? "");
  return (
    <li className={`grid grid-cols-[56px_minmax(0,1fr)] gap-x-3.5 gap-y-2 ${first ? "pb-4 pt-1" : "border-t border-sage py-4"} last:pb-0`}>
      {thumbUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={thumbUrl} alt="" loading="lazy" width={56} height={56} className="h-14 w-14 rounded-thumb object-cover" />
      ) : (
        <span aria-hidden className={`flex h-14 w-14 items-center justify-center rounded-thumb ${tint}`}>
          <LeafMark size={28} className="text-moss" />
        </span>
      )}
      <div className="min-w-0">
        <div className="flex items-start justify-between gap-2.5">
          <div className="min-w-0">
            <div className="text-lead font-bold leading-tight">{plant.name}</div>
            {listed ? <div className="sp">{listed.scientific}</div> : null}
          </div>
          <button type="button" onClick={onRemove} aria-label={`Remove ${plant.name} from the plan`} className="btn btn-ghost btn-compact flex-none">
            Remove
          </button>
        </div>
        {listed ? (
          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1.5">
            <span className="tag">
              <Term k={KIND_TERM[listed.kind]}>{kindLabel(listed)}</Term>
            </span>
            <span className="tag bg-sun text-sun-ink">
              <Term k={sunTerm(listed.sun)}>{sunLabel(listed.sun)}</Term>
            </span>
            <span className="text-meta text-ink-2">{factsLine(listed)}</span>
          </div>
        ) : null}
      </div>
      {/* The heads-up (#137): amber's third meaning. It comes and goes only when the gardener changes the sun or the plan. */}
      {notes.length > 0 ? (
        <p className="col-span-2 flex items-start gap-2.5 rounded-[14px] bg-warn px-3.5 py-2.5 text-meta leading-snug text-warn-ink">
          <svg aria-hidden width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mt-px flex-none">
            {notes[0].about === "sun" ? (
              <>
                <circle cx="12" cy="12" r="4" />
                <path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M19 5l-1.5 1.5M6.5 17.5L5 19" />
              </>
            ) : (
              <path d="M12 2v20M3.5 7l17 10M20.5 7l-17 10" />
            )}
          </svg>
          <span>
            <span className="sr-only">A heads-up about {plant.name}: </span>
            {notes.map((c, i) => (
              <span key={c.about}>
                {i > 0 ? " " : ""}
                <b>{c.lead}</b> {c.expect}
              </span>
            ))}
          </span>
        </p>
      ) : null}
      <input
        type="text"
        value={note}
        maxLength={MAX_NOTE}
        onChange={(e) => setNote(e.target.value)}
        onBlur={() => (note.trim() !== (plant.note ?? "") ? onNote(note) : undefined)}
        placeholder="Where, or what colours? (if you like)"
        aria-label={`Where should the ${plant.name} go, or what colours?`}
        autoComplete="off"
        className="field col-span-2 w-full"
      />
    </li>
  );
}

/**
 * "Suggest something" (#137): three plants from the list that suit the spot's
 * sun and the household's zone and are not in the plan, each with its reason
 * and "Add". The panel opens on the press, under the button. Adding one moves
 * it into the plan and the next candidate takes its row; "Show three others"
 * replaces all three; nothing is offered twice. It is remounted when the sun
 * changes, since what suits the spot has.
 */
function Suggestions({ sun, zone, planKeys, full, onAdd }: { sun: GardenSun | null; zone: string | null; planKeys: Array<string | null>; full: boolean; onAdd: (key: string) => void }) {
  const [shown, setShown] = useState<string[] | null>(null); // null: not asked yet
  const [seen, setSeen] = useState<string[]>([]);

  function offer(n: number, keep: string[], plan: Array<string | null>) {
    const next = suggestGardenPlants(sun, zone, plan, seen, n).map((s) => s.plant.key);
    setShown([...keep, ...next]);
    setSeen([...seen, ...next]);
  }
  const plan = planKeys.flatMap((k) => (k ? (gardenPlant(k) ?? []) : []));
  const rows = (shown ?? []).flatMap((k) => (planKeys.includes(k) ? [] : (gardenPlant(k) ?? [])));
  const more = shown !== null && suggestGardenPlants(sun, zone, planKeys, seen, 1).length > 0;
  const matched = matchedLine(sun, zone);

  return (
    <div className="flex flex-col gap-3 border-t border-sage pt-4">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <span className={QUESTION}>Can&rsquo;t think of anything else?</span>
        <button type="button" aria-expanded={shown !== null} onClick={() => (shown === null ? offer(SUGGEST_AT_A_TIME, [], planKeys) : setShown(null))} className="btn btn-ghost btn-compact">
          Suggest something
        </button>
      </div>
      {shown !== null ? (
        <div className="flex flex-col rounded-[14px] bg-sage p-4">
          <p className="pb-2">
            <b>{rows.length === SUGGEST_AT_A_TIME ? "Three that suit this spot" : "Plants that suit this spot"}</b>
            {matched ? <span className="ml-2 text-meta text-ink-2">{matched}</span> : null}
          </p>
          <ul>
            {rows.map((p) => (
              <li key={p.key} className="flex items-center gap-3 border-t border-sage-2 py-3">
                <div className="min-w-0 flex-1">
                  <div className="font-bold">
                    {p.common} <span className="sp font-normal">{p.scientific}</span>
                  </div>
                  <div className="text-meta text-ink-2">{suggestionReason(p, plan)}</div>
                </div>
                <button
                  type="button"
                  disabled={full}
                  aria-label={`Add ${p.common} to the plan`}
                  onClick={() => {
                    onAdd(p.key);
                    offer(
                      1,
                      (shown ?? []).filter((k) => k !== p.key),
                      [...planKeys, p.key],
                    );
                  }}
                  className="btn btn-soft btn-compact flex-none bg-surface"
                >
                  Add
                </button>
              </li>
            ))}
          </ul>
          {rows.length === 0 ? <p className="border-t border-sage-2 py-3 text-meta text-ink-2">That is everything on the list that suits this spot.</p> : null}
          <div className="border-t border-sage-2 pt-3">
            <button type="button" disabled={!more} onClick={() => offer(SUGGEST_AT_A_TIME, [], planKeys)} className="btn btn-ghost btn-compact">
              Show three others
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

/**
 * The wait, over the photo: a 44 px disc holding a swaying leaf, beside a
 * phrase that changes every few seconds and names the plan's own plants. It
 * starts from the picture's id, so the server and the browser draw the same
 * first phrase. A screen reader hears "Fern is painting" once; the phrases
 * are for the eye. Reduced motion stills the leaf and the phrase's fade.
 */
function Painting({ plants, seed }: { plants: SpotPlant[]; seed: number }) {
  const phrases = waitingPhrases(plants);
  const [n, setN] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setN((v) => v + 1), PHRASE_MS);
    return () => clearInterval(t);
  }, []);
  return (
    <div className="flex max-w-[420px] items-center gap-3.5">
      <span aria-hidden className="flex h-11 w-11 flex-none items-center justify-center rounded-full bg-sage-2">
        <LeafMark size={24} className="fern-sway text-moss-deep" />
      </span>
      <p className="min-w-0">
        <span className="sr-only">Fern is painting the picture. </span>
        <span aria-hidden key={n} className="fern-phrase block font-bold text-ink">
          {phrases[(seed + n) % phrases.length]}
        </span>
        <span className="block text-meta text-ink-2">About half a minute. You can leave this page; the picture will be here when you come back.</span>
      </p>
    </div>
  );
}

const DISARM_MS = 5000;

/**
 * A delete in two taps, as "Not a plant" and a health check's Delete are: the
 * first arms it (the soft button, saying what the second will do), the second
 * does it. A tap anywhere else, Escape, or five seconds put it back. A
 * refusal shows in its place until it disarms.
 */
function TwoTap({ label, armed, busy, onConfirm }: { label: string; armed: string; busy: string; onConfirm: () => Promise<unknown> }) {
  const ref = useRef<HTMLButtonElement>(null);
  const [state, setState] = useState<"rest" | "armed" | "busy" | "error">("rest");
  const [error, setError] = useState("");

  useEffect(() => {
    if (state !== "armed" && state !== "error") return;
    const timer = window.setTimeout(() => setState("rest"), state === "error" ? DISARM_MS * 2 : DISARM_MS);
    const outside = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setState("rest");
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") setState("rest");
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [state]);

  async function press() {
    if (state === "busy") return;
    if (state !== "armed") {
      setState("armed");
      return;
    }
    setState("busy");
    try {
      await onConfirm();
      setState("rest");
    } catch (err) {
      setError(words(err));
      setState("error");
    }
  }

  return (
    <span className="flex min-w-0 items-center gap-2">
      <button ref={ref} type="button" onClick={() => void press()} aria-busy={state === "busy"} className={`btn btn-compact flex-none text-meta ${state === "armed" ? "btn-soft" : "btn-ghost"}`}>
        {{ rest: label, armed, busy, error: label }[state]}
      </button>
      <span role="status" aria-live="polite" className={state === "error" ? "min-w-0 text-meta text-warn-ink" : "sr-only"}>
        {state === "armed" ? "Press again to confirm." : state === "error" ? error : ""}
      </span>
    </span>
  );
}
