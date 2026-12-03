# The Conservatory — design language

Reference for anyone (human or Claude Code) building screens. Read this before
touching UI. `tokens.css` holds the values as a Tailwind 4 `@theme`; the
`mockups/` folder holds two static HTML pages that show the whole language in
use: `dashboard.html` (collection / life list) and `species.html` (one species).
Open them in a browser. They are references, not app code — nothing in them is
meant to be copied in wholesale.

## 1. Feel

Organic, light, unhurried. A homeowner's garden notebook, not a SaaS dashboard.

- One pale sage ground, white cards, thin moss-coloured borders. Flat at rest;
  a card only lifts (soft shadow, stronger border) on hover.
- Everything you can press is a pill. Large targets (44 px minimum), generous
  padding, no hard corners anywhere except photos (22 px radius) and tiles.
- A serif for the things that matter to a plant person — the common name, the
  Latin binomial, the big counts — and a friendly humanist sans for the rest.
- One action colour (moss green). Pink exists only to mean "bloom". Amber only
  means "time-sensitive" (frost, bring it in), "waiting on you" (the To do
  card while anything is pending) or "a heads-up about your plan" (the Garden
  planner's concern note, and nowhere else). Blue only means "water". Never
  use these for decoration. The care sheet's heading bands have five tints of
  their own (§2), one per topic, and they appear nowhere else.
- No gradients, no emoji, no icon-only mystery buttons, no left-border cards.
  Icons are 1.8–2 px stroke line icons, inline SVG.
- Copy is plain and specific: "3 plants waiting for a name", "Water Fiddle",
  "Cut back the coneflowers, or leave the seed heads for the finches". The app
  talks about the owner's own plants by their common names whenever it can.

## 2. Colour

| Token | Hex | Use |
|---|---|---|
| `ground` | `#F3F6EF` | page background |
| `surface` | `#FFFFFF` | cards, inputs, chips at rest |
| `sage` | `#E8EFE2` | soft fills: side-panel tiles, pending strip, chip hover, care-sheet cells (on white use `ground`) |
| `sage-2` | `#DCE7D4` | active nav pill, pressed soft button |
| `line` / `line-2` | `#D3DECB` / `#C9D7BF` | card borders / control borders |
| `line-strong` | `#9DB896` | hover border, lineage connectors, info-mark ring |
| `ink` | `#1E2A1C` | text |
| `ink-2` | `#4F6149` | secondary text, labels, nav links (6:1 on ground) |
| `ink-3` | `#6B7B66` | placeholder text, author strings |
| `moss` / `moss-deep` | `#3F6E45` / `#2C5232` | the action colour and its hover |
| `bloom` / `bloom-ink` | `#F6E3EC` / `#8A3862` | bloom badges, "Blooming now" |
| `warn` / `warn-ink` | `#F7EBD2` / `#6E4A08` | frost, bring-indoors, repot-now; the planner's concern note |
| `water` / `water-ink` | `#DDEBF1` / `#1F4F63` | watering |
| `sun` / `sun-ink` | `#F6ECB0` / `#5A4700` | care sheet: the Light band |
| `soil` / `soil-ink` | `#EBDAC7` / `#5E3D20` | care sheet: the Soil band |
| `frost` / `frost-ink` | `#E2E3F3` / `#3A3F6E` | care sheet: the Hardiness band |
| `feed` / `feed-ink` | `#D3E8C4` / `#2C5232` | care sheet: the Fertilizing band |
| `rest` / `rest-ink` | `#E6E4DC` / `#4A483E` | care sheet: the Dormancy band |

Rules: text on `ground` or `surface` is `ink` or `ink-2`, never a tint colour
on its own. Status tints are always a background + ink pair. Plants without a
photo get a tile in one of the five `tile-*` greens with a line-icon leaf; vary
the tint between neighbours so a grid doesn't look striped.

Contrast was checked for the pairs above (all ≥ 4.5:1 at body size). If you add
a colour, check it.

## 3. Type

- **Display:** Fraunces (variable, optical sizing on). Weight 500 for headings,
  400 italic for binomials. Letter-spacing −0.01em on headings. Used for: page
  titles, section titles, the italic Latin name, big numbers in stat tiles, and
  the wordmark.
- **Body:** Nunito Sans. 400 body, 600 for emphasised labels and links, 700 for
  names on cards and button labels.
- Scale (px): 52 page title · 40 greeting · 30 list title · 26 section title and
  binomial · 19 side-panel title · 17 lead/card name · 15 body · 13 meta · 12 tag.
- Latin names are always italic (`<em>`), including inside breadcrumbs and
  taxonomy tables. Authority strings ("(L.) Moench") are upright, smaller, `ink-3`.

## 4. Components

**Buttons** — pill, 44 px tall, 700 weight, icon + label with 8 px gap.
`primary` (moss fill, white text) for the one main action on a page.
`soft` (sage fill, line border) for secondary. `ghost` (transparent, line-2
border, moss text) for tertiary and "Snooze"-type choices. Compact 40 px
variant inside cards.

**Chips (filters)** — pill, 44 px, white with `line-2` border; selected = moss
fill, white text. Counts after the label at 400 weight, 80 % opacity.
Chips wrap; never scroll a chip row horizontally.

**Selects** — the chip's pill at the compact 40 px, 14/600, a drawn chevron in
40 px of right padding, a visible label to its left ("Sort by"). Native
`<select>`, so a phone gets its own big picker; every option's label sits
invisible in the same cell, so choosing never changes the width. On a mouse,
where the browser lets a `<select>` style its list, the open list is a white
card of 44 px pill rows: sage under the pointer, the chosen one moss and bold
with a check.

**Location list** (plant page, About this specimen) — a text field in the
`field` recipe with a chevron in 44 px at its right, and under it, at the
field's width, the select's open list drawn by the app: a white card (`line`
border, 18 px radius, 6 px padding, the hover shadow) of 44 px pill rows,
sage under the pointer or the keyboard, the plant's current location bold
with a moss check. Up to eight rows before it scrolls. Typed text that
matches no location gets one meta line in `ink-2`, New location "Sunroom".
It lies over the page; nothing moves when it opens.

**Tags (status)** — 12 px / 700, 4 × 10 px padding, pill. Default = sage.
`bloom`, `warn`, `water` variants only for those meanings. A tag may carry a
tiny 11 px icon (the cutting/division "sprout" glyph).

**Card** — white, 1 px `line` border, 18 px radius. Main-column cards pad
28 × 32; side-panel cards pad 20. Hover (when the card is a link): border
`line-strong` plus `shadow-hover`.

**Photos are squares.** Every box that crops a photo is a square, its width set
by its grid column: tiles, cards, both heroes, and the tinted or dashed tile
that holds a photo's place. Most photos are portraits from a phone, and a wide
box cuts the plant out of them; a square keeps three quarters of a portrait and
of a landscape alike. The mockups predate this and draw fixed-height landscape
boxes: follow them for everything but photo proportions. Only the lightbox
shows a photo whole.

**Collection row** (species page, In your collection) — the side-panel row,
one per plant: the plant's main photo as a square thumb (or a tinted tile),
"Plant #281" (700), a meta line ("Front bed · since May 20, 2025 · 9 photos"),
and a status tag at the right for a plant no longer here. Compact with three
or more plants: a 56 px thumb (12 px radius), the number at 17. Larger with
one or two, so the panel is not mostly empty: a 112 px thumb (16 px radius)
from 1024 px, the number at 19. The whole row is one `<a>`, `ground` under
the pointer.

**Film strip** (species page, Every photo) — the `strip` recipe: square
tiles of 144 px (120 on a phone, 16 px radius) in one row that scrolls
sideways and never wraps, a centred meta caption under each ("#281 · Nov
20", "Wikipedia"). A missing photo keeps its place as a dashed tile that
says why. This is a row of photos, not of chips: chips still never scroll.

**Species tile** (life list) — photo or tinted tile
in a square, the common name (17/700) with the italic binomial under it, or the
binomial alone in Fraunces italic with the line under it reserved, then a meta
line ("3 plants · 2 places"). One `<a>` to the species page.

**Relative card** (species page) — the same with a 16 px radius, four across
(three, then two on a phone).

**Side-panel row** — 48 px thumb (12 px radius) + name link (700) + meta line,
hairline dividers between rows, none above the first.

**Stat tile** — sage fill, 14 px radius, 28 px Fraunces number over a meta
label. Two across in a side panel.

**Care cell** (species page, Care sheet) — `ground` fill, 14 px radius, and
across its top a heading band in the topic's tint with the top corners
rounded: a 32 px white disc holding a 20 px line icon in the tint's ink, then
the label (12/700, uppercase, the tint's ink) and its info mark. Light is
`sun` with a sun, Water `water` with a droplet, Soil `soil` with a pot,
Hardiness `frost` with a snowflake, Fertilizing `feed` with a sprout,
Dormancy `rest` with a moon. Under the band: the headline (600), the text
(meta, `ink-2`) and the figures button at the foot. The band is drawn before
a sheet exists, over skeleton bars.

**Info mark** — 18 px ring in `line-strong`, "i" in moss, sits after the term
with 4 px gap. Clicking opens a sage note block (14 px radius) that explains the
term using the owner's own plants by name, with links to them. This is a
README requirement: every horticultural term gets one.

**Reminder card** — card with a status tag on top, bold one-line task, meta
line, Done + Snooze at the bottom. The time-sensitive one (frost) gets the
`warn-bg` fill and `warn-line` border so it reads first. The dashboard's To
do card wears the same fill and border while any to-do is pending, with `warn`
row dividers.

**Pending strip** — full-width sage card: three overlapping 48 px thumbs,
"N plants waiting for a name", one primary button.

**Lineage tree** — parent chip (sage fill) → 72 px connector with arrow →
column of child chips (white) with a 2 px `line-strong` rail on the left, and a
dashed ghost button "Log a cutting or division" at the bottom. Built from
placed flex elements, not an SVG, so it reflows. Same block for succulent
cuttings, divisions and offsets; the child's meta line says which.

**Breadcrumb** — Collection › Family › *Genus* › Common name, 14 px,
`ink-2` links, current page in `ink` 600.

**Photo gallery** — on a plant's page (the `gallery` recipe): the hero in a
square on the left, and to its right a grid
of equal square tiles, as many columns as fit at 8rem or wider, top-aligned
with the hero and free to run taller than it. The hero takes half the row from
640 px and five twelfths from 1024 px (about 530 px at full width); on a phone
it is the full width and the tiles sit under it, two across. On a plant's page
the tiles are its other photos, newest first, then "Add a photo" as a sage
tile of the same size. The species page keeps the hero and its column split,
and puts In your collection in the right column at exactly the hero's height
(more rows than fit scroll inside the card), with the film strip of every
photo full width under both; the mockup's second photo, reference thumb and
"Add a photo" are not drawn. The hero
carries a dark pill caption naming its source and date ("Your photo · Plant
#281 · Jul 12, 2026"); a plant page's tile carries a dark bar with its date.
Owner photos always outrank the reference
image. A plant is shown by its main photo, the one chosen for it, else its
newest; on its own page that is the hero, its caption ending "· Main photo".
A species is shown by its species photo, the one chosen for it, else the
newest of its plants' main photos.

**Lightbox** — a tap on any photo opens it full size over the page: the ink
backdrop nearly solid, white line-icon buttons (zoom, close, previous, next),
"2 of 5" top left. Under the photo, the caption pill at the left and its
actions at the right as white pills, 44 px. On a plant's page, "Use as main
photo" ("Main photo" in its place on the main one, so nothing moves). On the
species page, where the photo leads ("Open plant #281", "The image and
its licence on Wikimedia Commons") and, before it on a plant's photo, "Use as
species photo" ("Species photo" on the one that leads). Escape, Close or the backdrop closes it,
and the page is where it was.

**Health card** (plant page, main column, above "About this specimen") —
always drawn. The latest check is a summary row at a fixed height: a status
tag ("Looks healthy", "Keep an eye on it", "Can't tell from these" in the
default sage; "Needs attention" in `warn`, the one status that is
time-sensitive), the date, the model's one sentence as the row's lead (Fraunces 17, 19 from
640 px, `ink`; a waiting, failed or empty row's words stay 15 body in
`ink-2` inside the same box) (four lines
on a phone, three from 640 px), then 40 px thumbs of the photos sent. The row
is one button with a chevron at the right ("Findings and remedies", or
"Close", beside it from 640 px) and opens and closes on tap, never hover:
findings as `ground` cells (what was seen in bold, a "Likely cause" or
"Possible cause" tag with the photo, the remedy), then one panel holding how
sure the reading is and, under it, the photos to take next, and who read it.
That panel is set back so the findings lead: a `line` border and no fill,
its text and the photo list at 13 px in `ink-3`, the level in 600. Its two
headings are the same 13 px in 700 and `ink-2`, a step darker than the text,
so they read as headings and nothing more. The latest check arrives open;
earlier ones arrive closed. A question the owner asked sits under the summary
as a conversation, without opening anything: their words in a moss bubble at
the right (white text, 18 px corners, the one nearest the speaker 6 px), the
reply in a `ground` bubble with a `line` border at the left, each at most 85%
of the width and under a 12 px bold `ink-2` label ("You asked", "Fern's
reply"). The moss bubble is the one place the action colour is not an
action: it marks the owner's own words. Waiting is the same row with a
"Checking" tag and, in the sentence's place, a 44 px sage disc holding a
swaying leaf with a magnifying glass drifting over it, beside a bold phrase
that changes every few seconds ("Looking more closely…", "Checking for
visitors…") over one meta line; the reply's bubble holds three typing dots.
Reduced motion stills them. A failure is the same row with "Didn't finish"
and the reason in a sentence. With no check
yet the row says so at the same height. Under a hairline, "Earlier checks":
the same rows, newest first, five and then "Show all" (ghost, compact). A
last hairline and one meta line: "A model's reading of your photos, not a
diagnosis." The heading carries the health check info mark. A finished check
can be deleted: a compact ghost "Delete" with the bin icon, at the right of
"Read by …" in an opened row, or ending the thumbs line of a failed check,
which has nothing to open. Two taps: the first makes it the soft button
saying "Yes, delete"; it puts itself back after five seconds. Every finding
cell ends with one 40 px line for the to-do list, the same height in each
state: a compact ghost button on white with a plus, "Add to to-do list";
then "On your to-do list" (a 600 link with a small empty box) beside a
compact ghost "Remove"; then, ticked off, a check mark and "Done Nov 14,
2026" in `moss-deep` 600. A finding that is not on the list has a second
compact ghost button beside "Add to to-do list": "Not applicable", which
takes the cell out of the check. While any are out, one meta line under the
findings says "1 finding marked not applicable." beside a compact ghost
"Show again".

**To-do row** (To-do page) — a 44 px round target holding a 28 px moss
checkbox, the plant's 56 px thumb, the plant's name (700, a link), the remedy
at body size clamped to two lines, and a meta line ("Added Nov 11, 2026").
The remedy is a button with a chevron at its right ("What Fern saw", or
"Close", beside it from 640 px) that opens a `ground` cell under it: what
Fern saw in bold, the cause tag, links to the plant and its species, and a
compact ghost "Remove" at the right. On a phone the remedy takes the row's
full width under the checkbox, thumb and name. Hairlines between rows. A
ticked row stays in place with the remedy struck through in `ink-2`. Done
to-dos are side-panel rows with the same checkbox, ticked, before the thumb.

**Health check card** (plant page, first in the side column, living plants
only) — the title with its info mark, a meta line that also suggests a photo
showing the soil, the plant's photos
newest first as the tags page's row without its text (a 44 px checkbox
target and the 56 px thumb, wrapping), "2 of 3 chosen", a labelled text box
for a problem or a question (14 px radius, four lines, a character count at
the label's right), then "About this plant" with "Optional" at its right: two
rows, "It grows" Indoors / Outdoors and "Its light" Natural / Artificial,
each a pair of compact chips where at most one is on and the chosen one
taps off, none on to begin with; then the card's one primary button, "Check health", full
width with a pulse-line icon, and two reserved meta lines for what happened.
Unchosen photos fade once three are chosen. With no model key the card is
its title and two lines saying health checks are off.

**QR pot tag** — a 7 × 7 module placeholder in the mockup; real tags are
generated per specimen and link to its page.

## 5. Page anatomy

**Top bar** (every page, white, hairline bottom border): leaf mark + "The
Conservatory" in Fraunces 24 · a nav pill for each page that exists
(Collection, Tags, To-do, Planner; active = `sage-2` fill; Collection is lit on the species
and plant pages it leads to; To-do is followed by the number still to do,
400 weight at 80 % opacity, zero included) · primary "Add a plant" with camera icon on the
right. One row at every width, never wrapping: on a phone the wordmark is
the leaf alone, the button says "Add", the pills are 13 px with 6 px
side padding and To-do's number is kept for screen readers alone. On a station, where the Conservatory shares its origin with a
launcher at `/`, the bar starts with **Home**: a soft pill, 44 px, a house
line icon and the word "Home", the way back to the launcher. The word shows
from `lg` up and is kept for screen readers below it, and the wordmark is
the leaf alone below `lg` there. On a phone Home takes the leaf's place and
the pills and Add have 4 px and 10 px side padding, so the row is still one
row at 360 px. Anywhere else there is no Home pill and nothing changes. The mockups still draw the search
and three later pills in the bar; the search is the life list's, and a pill
is drawn when its page exists.

**Dashboard** (`mockups/dashboard.html` for everything but the life list's
cards, which are species tiles, not specimen cards), top to bottom:
1. Greeting + date · zone · next weather event, with a tag or two of what needs
   attention today.
2. "Today's care" — 4 reminder cards in a row (wraps), link to all reminders.
3. Pending identifications strip.
4. Two columns, 28 px gap: **Life list** (`flex: 999 1 560px`) and a **side
   column** (`flex: 1 1 300px; max-width: 360px`) that drops below on phones.
   - Life list header: title, counts line, and on the right "Search species"
     (pill, leading icon; the app's only search box) and Sort by (Name, A to Z
     or Latest added). On a phone the search and the select share one row
     under the title, the select without its label. Pot tags are printed from the Tags nav pill.
   - Filter chips by place: All · each place A to Z · No location yet · No
     longer here, each with its count. The mockup's other chips and selects
     (Houseplants, Blooming now, Family, Arrived) are not drawn; a family is
     found by typing it in the search. On a phone these chips, the select
     and the search are 36 px tall with 13 px text, the one exception to the
     40 px compact minimum, so the first photo is on the first screen.
   - 4-across species tiles (a square photo, common
     name, italic binomial, a meta line for the chip on screen), each opening
     the species page; "Showing 9 of 42 species".
   - Side panels in order: To do · New species added recently · Get to know ·
     Collection at a glance · What you grow most · Blooming now · Flower Show
     (ribbons).
   - To do: the heading with "All (N)" at its right, then the three newest
     to-dos still to do as side-panel rows (the plant's thumb at the top of
     the row, its name on one line, the remedy wrapped to at most five lines),
     each opening the To-do page; as tall as its rows, with no blank rows
     below. While any are pending it is the highlighted card (`warn-bg`,
     `warn-line`); with none it is a plain card with one row saying so.
   - New species added recently: the four species that joined last (a new pot
     of one already owned doesn't count), as side-panel rows, always four rows
     tall. No "All N species" foot link: the grid is beside it.
   - Get to know: one species a day, from those with a stored Wikipedia
     summary: its photo, names and meta line, the summary's first paragraph
     clamped to four lines, the care sheet's Light and Water headlines as tags,
     a link to its page. Every part keeps its height, empty included.
   - Collection at a glance: specimens · species · families · locations.
   - What you grow most: families by their living species, always five rows
     (the family, its count, a moss bar against the top family on a sage
     track, the genera owned in it), each opening the grid searched for the
     family; a foot line, "6 families in all", with any species not placed yet.

**Species page** (`mockups/species.html`):
1. Breadcrumb.
2. Title block: common name · italic binomial + authority · chips (family,
   habit, native range, zones, bloom months, "N in your collection", then the
   care sheet's light headline as a `tag` and its watering headline as a
   `tag-water`, each with its info mark inside) · right: Print pot tags
   (soft), Add a specimen (primary).
3. The species photo with **In your collection** beside it (collection rows;
   under it on a phone), then **Every photo**, the film strip, full width.
4. Two columns, same split as the dashboard.
   - Main: **About this species** (Wikipedia summary, source line with fetch
     date, article link, Refresh) · **Care sheet** (6 cells: Light, Water, Soil, Hardiness,
     Fertilizing, Dormancy; zone-aware; one info mark shown open) ·
     **Relatives you already have** (Same genus, then Same family; honest
     empty-ish state when there's only one).
   - Side: Taxonomy (GBIF ranks + the owner's cultivar, with the Pl@ntNet
     confidence and a "Change" link) · Recent events (dot timeline; bloom
     events in `bloom-accent`) · Right now in zone N · Pot tags.

**Garden planner** (`mockups/garden-planner.html`; the mockup's suggestion
reasons are hand-written samples, and the app builds its own from the plant's
facts)

1. Heading and one lead sentence, then a chip per spot and "New spot" (with a
   plus), the open one `chip-on`.
2. Two cards that wrap. Left, up to 480 px: three numbered steps, each a
   Fraunces numeral in a 32 px sage disc beside a 22 px heading, divided by
   `sage` hairlines. They are numbered because they are a sequence.
   - **The spot**: its name; its photos as 96 px tiles (the chosen one ringed
     in moss with a check, the last tile a dashed "Add a photo"); where in the
     photo the bed is, a textarea with its count; then "How much sun in
     summer?" with its info mark and "If you know" at the right, three chips
     (Full sun, Part sun, Shade, each with its hours in 400 weight at 80 %
     opacity; at most one on, the chosen one taps off), and a meta line
     naming the household's zone.
   - **What to plant**: the picker (the Location list's recipe; rows are the
     common name, the italic binomial and a "Yours" tag), then the plan: a
     56 px thumb or tinted leaf tile, the name over the binomial, a kind tag
     and a sun tag (the sun tag wears `sun` and `sun-ink`), each with its info
     mark, the height and bloom in meta, a compact ghost Remove, and one
     full-width optional field. Above that field, only when the plant does
     not suit the spot's sun or the household's zone, the **concern note**:
     `warn` fill, `warn-ink` text, 14 px radius, 13 px, a 16 px line icon
     (a sun, or a frost mark for a zone note alone), the mismatch in bold and
     then what to expect. It is advice, never an error, and blocks nothing.
     The step ends with "Can't think of anything else?" and a compact ghost
     "Suggest something", which opens the **suggestions panel**: a `sage`
     panel with a 14 px radius, "Three that suit this spot" with what was
     matched in meta, three rows divided by `sage-2` hairlines (the name in
     bold with its italic binomial, a one-line reason in meta, a compact soft
     "Add" on white), and a compact ghost "Show three others".
   - **See it**: the primary "Paint the picture", full width and 52 px, with
     three reserved lines under it for what is still needed or what the route
     answered.
3. Right, the picture card: "<Spot>, in summer" with Today and Planted chips;
   the **frame**, which is the photo whole at its own proportions with a 22 px
   radius. This is the one place a photo is not cropped to a square, because
   the point is the place as it is. A dark pill caption sits at its lower
   left. The wait is a `ground` veil over the photo with the swaying leaf in a
   44 px disc and a phrase; the picture dissolves in over one second. Then
   "Paint it again" (soft), "See it full size" (ghost) and a two-tap delete;
   every picture of the spot as a film strip; and one fixed meta line saying
   it is a model's painting, not a promise.

On a phone the steps come first and the picture card follows; pressing the
button scrolls the frame into view.

## 6. Responsive

Phone first in spirit, but the mockups are drawn at 1440. Rules that keep
them honest at 390: every row is `flex-wrap`; the side column is a flex sibling,
never sticky or `100vh`; the photo grids (life list, In your collection) are
2-across on a phone, 3 from 640 px and 4 from 1280 px, so a square tile is
never a screen tall; chip rows wrap; wide tables (table view) scroll inside
their own box; a photo hero is a full-width square on a phone and shares its
row with its tiles from 640 px.

## 7. Using this with Claude Code

Add a line to `CLAUDE.md`:

> UI work follows `design/DESIGN.md`. Tokens live in `design/tokens.css`
> (Tailwind 4 `@theme`, imported from `app/globals.css`). The static mockups
> in `design/mockups/` are the visual reference for the dashboard and species
> pages; match them, don't copy their markup.

Then ask for screens by their mockup section names ("build the Today's care
strip from the dashboard mockup as a server component").
