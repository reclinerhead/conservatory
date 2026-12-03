import Link from "next/link";
import { Planner, type OwnedSpecies } from "@/components/planner";
import { withReadDb } from "@/lib/jobs";
import { parseZone } from "@/lib/planner-advice";
import { readSpot, readSpots, type Spot, type SpotChip } from "@/lib/planner-data";
import { careModelConfigured, speciesList } from "@/lib/species";

// /planner: the Garden planner (#136). A spot is a place the gardener wants
// to plan: photos of it, where in the photo the bed is, and what they would
// plant there. Fern paints the plan onto the chosen photo (fern/paint.py);
// this page reads the spots and the one that is open, and the client
// component saves each edit as it is made.
//
// The open spot is in the address (?spot=<id>, or ?spot=new), so a chip is a
// link and a reload stays put. With no spot named, the first one A to Z is
// open; with none at all, an empty new one. ?k= carries the component's key
// across the moment a new spot gets its id, so the form is not remounted
// under the person's hands. The household's zone is Fern's variable, read
// from the environment both units share, for the planner's advice (#137).
export const dynamic = "force-dynamic";

export const metadata = { title: "Garden planner · The Conservatory" };

export default async function PlannerPage({ searchParams }: { searchParams: Promise<{ spot?: string; k?: string }> }) {
  const { spot: raw, k } = await searchParams;
  const wanted = Number(raw);
  const { spots, spot, owned } = withReadDb(
    (db): { spots: SpotChip[]; spot: Spot | null; owned: OwnedSpecies[] } => {
      const spots = readSpots(db);
      const id = raw === "new" ? null : Number.isInteger(wanted) && wanted > 0 ? wanted : (spots[0]?.id ?? null);
      return {
        spots,
        spot: id === null ? null : readSpot(db, id),
        owned: speciesList(db)
          .filter((s) => s.specimens > 0)
          .map((s) => ({ scientificName: s.scientificName, thumbUrl: s.thumbUrl })),
      };
    },
    { spots: [], spot: null, owned: [] },
  );
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

  return (
    <main className="mx-auto flex w-full max-w-page flex-1 flex-col gap-5 px-3 pb-10 pt-5 sm:gap-7 sm:px-8 sm:pb-14 sm:pt-8">
      <div className="flex flex-col gap-4">
        <div>
          <h1 className="text-[32px] leading-[1.1] sm:text-h1">Garden planner</h1>
          <p className="mt-2 max-w-[60ch] text-lead text-ink-2">Choose a spot, say what you&rsquo;d like to grow there, and see it in bloom before you buy a single plant.</p>
        </div>
        <nav aria-label="Your spots" className="flex flex-wrap gap-2">
          {spots.map((s) => (
            <Link key={s.id} href={`/planner?spot=${s.id}`} aria-current={s.id === spot?.id ? "page" : undefined} className={`chip ${s.id === spot?.id ? "chip-on" : ""}`}>
              {s.name || "Not named yet"}
            </Link>
          ))}
          <Link href={`/planner?spot=new&k=n${now.getTime()}`} aria-current={spot ? undefined : "page"} className={`chip ${spot ? "" : "chip-on"}`}>
            <svg aria-hidden width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
              <path d="M12 5v14M5 12h14" />
            </svg>
            New spot
          </Link>
        </nav>
      </div>
      <Planner key={k ?? String(spot?.id ?? "new")} spot={spot} owned={owned} enabled={careModelConfigured()} zone={parseZone(process.env["CONSERVATORY_ZONE"])} today={today} />
    </main>
  );
}
