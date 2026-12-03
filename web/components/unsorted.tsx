"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { BASE_PATH } from "@/lib/base-path";
import { toggleSelected } from "@/lib/intake";
import { NoRetry, withRetry } from "@/lib/retry";

// /unsorted (#133): photos sent from Immich, waiting to be made into plants.
// One press is one plant: tap the photos of one plant (up to five, Fern's
// MAX_IMAGES), "Send to Fern" makes one job of them through POST /api/jobs,
// exactly as the add page does, and they leave the grid at once so the next
// plant can be chosen. Nothing here polls: the plants turn up on /name as
// Fern answers. "Remove" is for a photo tagged by mistake, two taps like
// "Not a plant"; the photo in Immich is untouched.
//
// What is drawn is the server's list less what this visit has dealt with
// (`gone`), so a refresh after someone else sorted a photo drops it too. The
// bar with the two buttons is stuck to the foot of the window, where a thumb
// is, and every message appears in its one line: nothing on the page moves.

export type UnsortedTile = { id: number; thumbUrl: string; taken: string | null };

const MAX_PHOTOS = 5; // Fern's MAX_IMAGES: the most Pl@ntNet takes for one plant
const ATTEMPTS = 4; // as the add page: waits of 0.8, 1.6 and 3.2 s between them
const BASE_MS = 800;
const SEND_TIMEOUT_MS = 60_000;
// The empty state holds the grid's first row: as many dashed tiles as the grid has columns at each width.
const ROW_HIDE = ["", "", "", "max-sm:hidden", "max-md:hidden", "max-lg:hidden", "max-xl:hidden", "max-xl:hidden"];

function count(n: number, noun: string): string {
  return `${n} ${noun}${n === 1 ? "" : "s"}`;
}

export function Unsorted({ photos }: { photos: UnsortedTile[] }) {
  const router = useRouter();
  const [gone, setGone] = useState<number[]>([]);
  const [chosen, setChosen] = useState<number[]>([]);
  const [sent, setSent] = useState(0); // plants gone to Fern this visit
  const [busy, setBusy] = useState<"send" | "remove" | null>(null);
  const [armed, setArmed] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const shown = photos.filter((p) => !gone.includes(p.id));
  const selected = chosen.filter((id) => shown.some((p) => p.id === id));

  function tap(id: number) {
    if (busy) return;
    const next = toggleSelected(selected, id, MAX_PHOTOS);
    setChosen(next.selected);
    setArmed(false);
    setNotice(next.full ? "Five photos is the most Fern can look at for one plant. Send these, or let one go first." : null);
  }

  // One job from the chosen photos. They leave the grid as the button is
  // pressed; they come back only if the Conservatory could not be told.
  async function send() {
    const ids = selected;
    if (ids.length === 0 || busy) return;
    setBusy("send");
    setArmed(false);
    setNotice(null);
    setGone((g) => [...g, ...ids]);
    setChosen([]);
    let status: number | null = null;
    try {
      await withRetry(
        async () => {
          status = null;
          const r = await fetch(`${BASE_PATH}/api/jobs`, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ photoIds: ids }),
            signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
          });
          status = r.status;
          if (r.status >= 400 && r.status < 500 && r.status !== 408 && r.status !== 429) throw new NoRetry(`refused (${r.status})`);
          if (!r.ok) throw new Error(`server ${r.status}`);
        },
        { attempts: ATTEMPTS, baseMs: BASE_MS },
      );
      setSent((n) => n + 1);
    } catch {
      setGone((g) => g.filter((id) => !ids.includes(id)));
      if (status === 404 || status === 409) {
        // Someone else sorted or removed one of them: show what is really here.
        setNotice("Some of those photos had already been sorted. The page now shows what is left.");
        router.refresh();
      } else {
        setChosen(ids);
        setNotice(
          status === null
            ? "Couldn't reach the Conservatory. Check the Wi-Fi, then send them again."
            : status === 503
              ? "Fern isn't running on the computer yet."
              : `The Conservatory couldn't send them (error ${status}).`,
        );
      }
    } finally {
      setBusy(null);
    }
  }

  async function remove() {
    const ids = selected;
    if (ids.length === 0 || busy) return;
    if (!armed) {
      setArmed(true);
      return;
    }
    setBusy("remove");
    setArmed(false);
    setNotice(null);
    const kept: number[] = [];
    let stale = false;
    for (const id of ids) {
      try {
        const r = await fetch(`${BASE_PATH}/api/photos/${id}`, { method: "DELETE", signal: AbortSignal.timeout(SEND_TIMEOUT_MS) });
        if (r.ok || r.status === 404) setGone((g) => [...g, id]);
        else if (r.status === 409) stale = true; // it is on a plant or with Fern now, so not this page's to remove
        else kept.push(id);
      } catch {
        kept.push(id);
      }
    }
    setChosen(kept);
    if (stale) router.refresh();
    if (kept.length > 0) setNotice(`${count(kept.length, "photo")} couldn't be removed. Try again.`);
    setBusy(null);
  }

  const n = selected.length;
  const status =
    notice ??
    (busy === "send"
      ? "Sending them to Fern…"
      : busy === "remove"
        ? "Removing…"
        : n === 0
          ? "Tap the photos of one plant, up to five."
          : `${count(n, "photo")} chosen for one plant.`);

  return (
    <>
      <p className="max-w-prose text-lead text-ink-2">
        {photos.length === 0
          ? "Nothing to sort. Tag a photo Conservatory in Immich and it turns up here a few seconds later."
          : "These came from Immich. Choose the photos that show one plant and send them to Fern together, then do the same for the next plant."}
      </p>

      <ul aria-label="Photos to sort" className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-8">
        {shown.map((p) => {
          const on = selected.includes(p.id);
          return (
            <li key={p.id}>
              <button
                type="button"
                aria-pressed={on}
                aria-label={p.taken ? `Photo taken ${p.taken}` : "Photo with no date"}
                onClick={() => tap(p.id)}
                className={`relative block aspect-square w-full cursor-pointer overflow-hidden rounded-thumb bg-tile-1 transition-shadow duration-[120ms] ${on ? "shadow-[0_0_0_3px_var(--color-moss)]" : ""}`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.thumbUrl} alt="" loading="lazy" className="size-full object-cover" />
                <span
                  aria-hidden
                  className={`absolute right-1.5 top-1.5 flex size-7 items-center justify-center rounded-pill border-2 border-white ${on ? "bg-moss text-white" : "bg-[rgba(30,42,28,.35)] text-transparent"}`}
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M5 12.5l4.5 4.5L19 7.5" />
                  </svg>
                </span>
                {p.taken ? (
                  <span className="pointer-events-none absolute inset-x-0 bottom-0 truncate bg-[rgba(30,42,28,.82)] px-2 py-1 text-center text-[11px] font-semibold text-white">{p.taken}</span>
                ) : null}
              </button>
            </li>
          );
        })}
        {shown.length === 0
          ? ROW_HIDE.map((hide, i) => (
              <li key={`blank-${i}`} aria-hidden className={hide}>
                <div className="aspect-square w-full rounded-thumb border-2 border-dashed border-line-2 bg-ground" />
              </li>
            ))
          : null}
      </ul>

      <p className="text-meta text-ink-2">
        {sent === 0 ? "No plants sent to Fern this visit." : `${count(sent, "plant")} sent to Fern this visit.`}{" "}
        <Link href="/name" className="font-semibold">
          {sent === 0 ? "See the plants waiting for a name" : "Name them as Fern answers"}
        </Link>
      </p>

      {photos.length > 0 ? (
        <div className="card sticky bottom-3 mt-auto flex flex-wrap items-center gap-x-4 gap-y-2 border-line-strong px-4 py-3 shadow-hover sm:px-5">
          <p role="status" aria-live="polite" className={`min-w-0 flex-[1_1_240px] max-sm:line-clamp-2 max-sm:h-[2lh] ${notice ? "text-warn-ink" : "text-ink-2"}`}>
            {status}
          </p>
          <div className="flex flex-none gap-2 max-sm:w-full">
            <button type="button" disabled={n === 0 || busy !== null} onClick={() => void remove()} onBlur={() => setArmed(false)} className="btn btn-ghost max-sm:flex-1">
              {armed ? "Yes, remove" : "Remove"}
            </button>
            <button type="button" disabled={n === 0 || busy !== null} onClick={() => void send()} className="btn btn-primary max-sm:flex-1">
              Send to Fern
            </button>
          </div>
        </div>
      ) : null}
    </>
  );
}
