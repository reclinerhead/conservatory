import { notFound } from "next/navigation";
import { Unsorted } from "@/components/unsorted";
import { BASE_PATH } from "@/lib/base-path";
import { dayLabel } from "@/lib/collection";
import { intakeConfig, unsortedPhotos } from "@/lib/intake";
import { withReadDb } from "@/lib/jobs";
import { thumbPathFor } from "@/lib/photos";

// /unsorted (#133): the photos sent from Immich that are not plants yet. A
// variation of the add page's first step: the photos are already here, so the
// person only says which of them are one plant. Where intake is not
// configured (a field station) there is no such page.
export const dynamic = "force-dynamic";
export const metadata = { title: "Photos to sort · The Conservatory" };

export default function UnsortedPage() {
  if (!intakeConfig(process.env)) notFound();
  const photos = withReadDb(unsortedPhotos, []).map((p) => ({
    id: p.id,
    thumbUrl: `${BASE_PATH}/media/${thumbPathFor(p.path)}`, // the media route serves the photo itself until Fern's sweep has written the thumbnail
    taken: dayLabel(p.takenAt),
  }));
  return (
    <main className="mx-auto flex w-full max-w-page flex-1 flex-col gap-4 px-4 pb-6 pt-4 sm:gap-6 sm:px-8 sm:pt-8">
      <h1 className="text-h1 leading-[1.1]">Photos to sort</h1>
      <Unsorted photos={photos} />
    </main>
  );
}
