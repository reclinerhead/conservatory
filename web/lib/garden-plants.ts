// The garden plant list (#135): plants common in home flower gardens in the
// Midwest and Northeast, with the facts the Garden planner needs for a plant
// the household may not own yet. The planner's picker searches it, its rows
// show the facts, and the advice that follows checks them against a spot's
// sun and the household's zone.
//
// The list was drafted with Claude and read by a gardener before it shipped.
// The facts are for the planner's hints, not a reference work: one typical
// figure per plant, where a nursery tag for a particular variety may differ.
// A wrong fact is fixed here.
//
// The web app is the only reader, and nothing here touches the database.

export type GardenSun = "full" | "part" | "shade";
export type GardenKind = "annual" | "perennial" | "biennial" | "bulb" | "shrub";

export type GardenPlant = {
  key: string; // a stable slug, stored on planner rows: never changed once shipped
  common: string; // the name a gardener says
  also: string[]; // other names it is asked for by
  scientific: string; // the binomial, or the genus alone where gardens grow hybrids
  kind: GardenKind; // how it is grown here: a tender plant bedded out each year is an annual
  vine: boolean;
  sun: GardenSun[]; // every exposure it does well in
  height: [number, number]; // least and most at maturity, in inches; for a vine, how high it climbs
  bloom: [number, number]; // first and last month, 1 to 12
  toFrost: boolean; // it blooms until frost, whatever the last month says
  zones?: [number, number]; // coldest and warmest USDA zone it is hardy in; absent for annuals
  colours: string[]; // the flower colours it is commonly sold in; for a foliage plant, its leaves'
  popular: 1 | 2 | 3; // 1 is in every garden centre, 3 a specialist's plant
};

export const GARDEN_PLANTS: GardenPlant[] = [
  { key: "zinnia", common: "Zinnia", also: [], scientific: "Zinnia elegans", kind: "annual", vine: false, sun: ["full"], height: [12, 36], bloom: [6, 10], toFrost: true, colours: ["red", "pink", "orange", "yellow", "white", "purple"], popular: 1 },
  { key: "marigold", common: "Marigold", also: ["French marigold", "African marigold"], scientific: "Tagetes", kind: "annual", vine: false, sun: ["full"], height: [6, 36], bloom: [5, 10], toFrost: true, colours: ["yellow", "orange", "red"], popular: 1 },
  { key: "petunia", common: "Petunia", also: [], scientific: "Petunia", kind: "annual", vine: false, sun: ["full"], height: [6, 18], bloom: [5, 10], toFrost: true, colours: ["purple", "pink", "white", "red"], popular: 1 },
  { key: "impatiens", common: "Impatiens", also: ["Busy Lizzie"], scientific: "Impatiens walleriana", kind: "annual", vine: false, sun: ["part", "shade"], height: [6, 18], bloom: [5, 10], toFrost: true, colours: ["pink", "red", "white", "orange", "purple"], popular: 1 },
  { key: "new-guinea-impatiens", common: "New Guinea impatiens", also: [], scientific: "Impatiens hawkeri", kind: "annual", vine: false, sun: ["part"], height: [12, 24], bloom: [5, 10], toFrost: true, colours: ["pink", "red", "orange", "white", "purple"], popular: 2 },
  { key: "wax-begonia", common: "Wax begonia", also: ["Begonia"], scientific: "Begonia × semperflorens-cultorum", kind: "annual", vine: false, sun: ["full", "part", "shade"], height: [6, 12], bloom: [5, 10], toFrost: true, colours: ["pink", "red", "white"], popular: 1 },
  { key: "tuberous-begonia", common: "Tuberous begonia", also: [], scientific: "Begonia × tuberhybrida", kind: "annual", vine: false, sun: ["part", "shade"], height: [8, 18], bloom: [6, 10], toFrost: true, colours: ["red", "orange", "yellow", "pink", "white"], popular: 2 },
  { key: "geranium", common: "Geranium", also: ["Zonal geranium", "Pelargonium"], scientific: "Pelargonium", kind: "annual", vine: false, sun: ["full", "part"], height: [12, 24], bloom: [5, 10], toFrost: true, colours: ["red", "pink", "white", "salmon"], popular: 1 },
  { key: "sunflower", common: "Sunflower", also: [], scientific: "Helianthus annuus", kind: "annual", vine: false, sun: ["full"], height: [24, 120], bloom: [7, 9], toFrost: false, colours: ["yellow", "orange", "red"], popular: 1 },
  { key: "cosmos", common: "Cosmos", also: [], scientific: "Cosmos bipinnatus", kind: "annual", vine: false, sun: ["full"], height: [24, 60], bloom: [6, 10], toFrost: true, colours: ["pink", "white", "red"], popular: 1 },
  { key: "morning-glory", common: "Morning glory", also: [], scientific: "Ipomoea purpurea", kind: "annual", vine: true, sun: ["full"], height: [72, 120], bloom: [7, 10], toFrost: true, colours: ["blue", "purple", "pink", "white"], popular: 1 },
  { key: "sweet-alyssum", common: "Sweet alyssum", also: ["Alyssum"], scientific: "Lobularia maritima", kind: "annual", vine: false, sun: ["full", "part"], height: [3, 9], bloom: [5, 10], toFrost: true, colours: ["white", "purple", "pink"], popular: 1 },
  { key: "snapdragon", common: "Snapdragon", also: [], scientific: "Antirrhinum majus", kind: "annual", vine: false, sun: ["full", "part"], height: [8, 36], bloom: [5, 10], toFrost: false, colours: ["pink", "red", "yellow", "orange", "white"], popular: 1 },
  { key: "pansy", common: "Pansy", also: [], scientific: "Viola × wittrockiana", kind: "annual", vine: false, sun: ["full", "part"], height: [6, 9], bloom: [4, 6], toFrost: false, colours: ["purple", "yellow", "white", "blue", "orange"], popular: 1 },
  { key: "johnny-jump-up", common: "Johnny-jump-up", also: ["Viola"], scientific: "Viola tricolor", kind: "annual", vine: false, sun: ["full", "part"], height: [4, 8], bloom: [4, 6], toFrost: false, colours: ["purple", "yellow"], popular: 3 },
  { key: "nasturtium", common: "Nasturtium", also: [], scientific: "Tropaeolum majus", kind: "annual", vine: false, sun: ["full", "part"], height: [8, 18], bloom: [6, 10], toFrost: true, colours: ["orange", "yellow", "red"], popular: 2 },
  { key: "coleus", common: "Coleus", also: [], scientific: "Coleus scutellarioides", kind: "annual", vine: false, sun: ["part", "shade"], height: [12, 36], bloom: [7, 9], toFrost: false, colours: ["burgundy", "lime", "pink"], popular: 1 },
  { key: "scarlet-sage", common: "Scarlet sage", also: ["Red salvia", "Salvia"], scientific: "Salvia splendens", kind: "annual", vine: false, sun: ["full", "part"], height: [10, 30], bloom: [6, 10], toFrost: true, colours: ["red", "purple", "white"], popular: 1 },
  { key: "blue-salvia", common: "Blue salvia", also: ["Mealycup sage", "Victoria salvia"], scientific: "Salvia farinacea", kind: "annual", vine: false, sun: ["full"], height: [18, 36], bloom: [6, 10], toFrost: true, colours: ["blue", "white"], popular: 2 },
  { key: "lantana", common: "Lantana", also: [], scientific: "Lantana camara", kind: "annual", vine: false, sun: ["full"], height: [12, 36], bloom: [6, 10], toFrost: true, colours: ["yellow", "orange", "pink", "red"], popular: 2 },
  { key: "calibrachoa", common: "Calibrachoa", also: ["Million bells"], scientific: "Calibrachoa", kind: "annual", vine: false, sun: ["full"], height: [6, 12], bloom: [5, 10], toFrost: true, colours: ["purple", "pink", "yellow", "orange", "red", "white"], popular: 1 },
  { key: "verbena", common: "Verbena", also: [], scientific: "Verbena", kind: "annual", vine: false, sun: ["full"], height: [6, 12], bloom: [5, 10], toFrost: true, colours: ["purple", "pink", "red", "white"], popular: 2 },
  { key: "dusty-miller", common: "Dusty miller", also: [], scientific: "Jacobaea maritima", kind: "annual", vine: false, sun: ["full", "part"], height: [6, 18], bloom: [7, 8], toFrost: false, colours: ["silver"], popular: 2 },
  { key: "celosia", common: "Celosia", also: ["Cockscomb"], scientific: "Celosia argentea", kind: "annual", vine: false, sun: ["full"], height: [8, 36], bloom: [6, 10], toFrost: true, colours: ["red", "orange", "yellow", "pink"], popular: 2 },
  { key: "vinca", common: "Vinca", also: ["Annual vinca", "Madagascar periwinkle"], scientific: "Catharanthus roseus", kind: "annual", vine: false, sun: ["full", "part"], height: [6, 18], bloom: [6, 10], toFrost: true, colours: ["pink", "white", "red", "purple"], popular: 1 },
  { key: "ageratum", common: "Ageratum", also: ["Floss flower"], scientific: "Ageratum houstonianum", kind: "annual", vine: false, sun: ["full", "part"], height: [6, 24], bloom: [5, 10], toFrost: true, colours: ["blue", "purple", "white", "pink"], popular: 2 },
  { key: "lobelia", common: "Lobelia", also: ["Trailing lobelia"], scientific: "Lobelia erinus", kind: "annual", vine: false, sun: ["full", "part"], height: [4, 9], bloom: [5, 9], toFrost: false, colours: ["blue", "purple", "white"], popular: 2 },
  { key: "portulaca", common: "Portulaca", also: ["Moss rose"], scientific: "Portulaca grandiflora", kind: "annual", vine: false, sun: ["full"], height: [3, 8], bloom: [6, 10], toFrost: true, colours: ["pink", "yellow", "orange", "red", "white"], popular: 2 },
  { key: "sweet-pea", common: "Sweet pea", also: [], scientific: "Lathyrus odoratus", kind: "annual", vine: true, sun: ["full"], height: [48, 96], bloom: [5, 7], toFrost: false, colours: ["pink", "purple", "white", "red"], popular: 2 },
  { key: "nicotiana", common: "Nicotiana", also: ["Flowering tobacco"], scientific: "Nicotiana alata", kind: "annual", vine: false, sun: ["full", "part"], height: [18, 60], bloom: [6, 10], toFrost: true, colours: ["white", "pink", "red", "green"], popular: 3 },
  { key: "cleome", common: "Cleome", also: ["Spider flower"], scientific: "Cleome hassleriana", kind: "annual", vine: false, sun: ["full"], height: [36, 60], bloom: [6, 10], toFrost: true, colours: ["pink", "white", "purple"], popular: 2 },
  { key: "bachelors-button", common: "Bachelor's button", also: ["Cornflower"], scientific: "Centaurea cyanus", kind: "annual", vine: false, sun: ["full"], height: [12, 36], bloom: [5, 7], toFrost: false, colours: ["blue", "pink", "white"], popular: 2 },
  { key: "calendula", common: "Calendula", also: ["Pot marigold"], scientific: "Calendula officinalis", kind: "annual", vine: false, sun: ["full", "part"], height: [12, 24], bloom: [5, 10], toFrost: false, colours: ["orange", "yellow"], popular: 2 },
  { key: "larkspur", common: "Larkspur", also: [], scientific: "Consolida ajacis", kind: "annual", vine: false, sun: ["full"], height: [24, 48], bloom: [5, 7], toFrost: false, colours: ["blue", "purple", "pink", "white"], popular: 3 },
  { key: "gomphrena", common: "Gomphrena", also: ["Globe amaranth"], scientific: "Gomphrena globosa", kind: "annual", vine: false, sun: ["full"], height: [12, 24], bloom: [6, 10], toFrost: true, colours: ["purple", "pink", "white", "red"], popular: 3 },
  { key: "angelonia", common: "Angelonia", also: ["Summer snapdragon"], scientific: "Angelonia angustifolia", kind: "annual", vine: false, sun: ["full"], height: [12, 24], bloom: [6, 10], toFrost: true, colours: ["purple", "pink", "white"], popular: 2 },
  { key: "fuchsia", common: "Fuchsia", also: [], scientific: "Fuchsia", kind: "annual", vine: false, sun: ["part", "shade"], height: [12, 24], bloom: [5, 10], toFrost: true, colours: ["pink", "purple", "red", "white"], popular: 2 },
  { key: "sweet-potato-vine", common: "Sweet potato vine", also: [], scientific: "Ipomoea batatas", kind: "annual", vine: true, sun: ["full", "part"], height: [6, 12], bloom: [7, 9], toFrost: false, colours: ["lime", "purple"], popular: 2 },
  { key: "mandevilla", common: "Mandevilla", also: [], scientific: "Mandevilla", kind: "annual", vine: true, sun: ["full"], height: [72, 120], bloom: [6, 10], toFrost: true, colours: ["pink", "red", "white"], popular: 2 },
  { key: "moonflower", common: "Moonflower", also: [], scientific: "Ipomoea alba", kind: "annual", vine: true, sun: ["full"], height: [96, 180], bloom: [7, 10], toFrost: true, colours: ["white"], popular: 3 },
  { key: "scarlet-runner-bean", common: "Scarlet runner bean", also: [], scientific: "Phaseolus coccineus", kind: "annual", vine: true, sun: ["full"], height: [96, 144], bloom: [7, 9], toFrost: false, colours: ["red"], popular: 3 },
  { key: "hyacinth-bean", common: "Hyacinth bean", also: [], scientific: "Lablab purpureus", kind: "annual", vine: true, sun: ["full"], height: [120, 180], bloom: [7, 10], toFrost: false, colours: ["purple"], popular: 3 },
  { key: "pentas", common: "Pentas", also: [], scientific: "Pentas lanceolata", kind: "annual", vine: false, sun: ["full"], height: [12, 24], bloom: [6, 10], toFrost: true, colours: ["red", "pink", "white", "purple"], popular: 3 },
  { key: "torenia", common: "Torenia", also: ["Wishbone flower"], scientific: "Torenia fournieri", kind: "annual", vine: false, sun: ["part", "shade"], height: [6, 12], bloom: [6, 10], toFrost: true, colours: ["purple", "blue", "pink", "yellow"], popular: 3 },
  { key: "osteospermum", common: "Osteospermum", also: ["African daisy"], scientific: "Osteospermum", kind: "annual", vine: false, sun: ["full"], height: [12, 24], bloom: [5, 10], toFrost: false, colours: ["purple", "white", "yellow", "orange"], popular: 2 },
  { key: "gazania", common: "Gazania", also: [], scientific: "Gazania rigens", kind: "annual", vine: false, sun: ["full"], height: [6, 12], bloom: [6, 10], toFrost: true, colours: ["orange", "yellow", "red"], popular: 3 },
  { key: "strawflower", common: "Strawflower", also: [], scientific: "Xerochrysum bracteatum", kind: "annual", vine: false, sun: ["full"], height: [12, 36], bloom: [6, 10], toFrost: true, colours: ["yellow", "orange", "pink", "red", "white"], popular: 3 },
  { key: "stock", common: "Stock", also: [], scientific: "Matthiola incana", kind: "annual", vine: false, sun: ["full", "part"], height: [12, 30], bloom: [5, 6], toFrost: false, colours: ["pink", "purple", "white"], popular: 3 },
  { key: "love-in-a-mist", common: "Love-in-a-mist", also: [], scientific: "Nigella damascena", kind: "annual", vine: false, sun: ["full"], height: [12, 24], bloom: [6, 7], toFrost: false, colours: ["blue", "white", "pink"], popular: 3 },
  { key: "four-oclock", common: "Four o'clock", also: [], scientific: "Mirabilis jalapa", kind: "annual", vine: false, sun: ["full", "part"], height: [24, 36], bloom: [7, 10], toFrost: true, colours: ["pink", "yellow", "white", "red"], popular: 3 },
  { key: "tithonia", common: "Tithonia", also: ["Mexican sunflower"], scientific: "Tithonia rotundifolia", kind: "annual", vine: false, sun: ["full"], height: [48, 72], bloom: [7, 10], toFrost: true, colours: ["orange"], popular: 3 },
  { key: "heliotrope", common: "Heliotrope", also: [], scientific: "Heliotropium arborescens", kind: "annual", vine: false, sun: ["full", "part"], height: [12, 24], bloom: [6, 10], toFrost: true, colours: ["purple", "white"], popular: 3 },
  { key: "bacopa", common: "Bacopa", also: [], scientific: "Chaenostoma cordatum", kind: "annual", vine: false, sun: ["full", "part"], height: [4, 8], bloom: [5, 10], toFrost: true, colours: ["white", "pink", "blue"], popular: 3 },
  { key: "california-poppy", common: "California poppy", also: [], scientific: "Eschscholzia californica", kind: "annual", vine: false, sun: ["full"], height: [8, 18], bloom: [5, 8], toFrost: false, colours: ["orange", "yellow"], popular: 3 },
  { key: "love-lies-bleeding", common: "Love-lies-bleeding", also: ["Amaranth"], scientific: "Amaranthus caudatus", kind: "annual", vine: false, sun: ["full"], height: [36, 60], bloom: [7, 10], toFrost: true, colours: ["red"], popular: 3 },
  { key: "foxglove", common: "Foxglove", also: [], scientific: "Digitalis purpurea", kind: "biennial", vine: false, sun: ["part", "full"], height: [24, 60], bloom: [6, 7], toFrost: false, zones: [4, 9], colours: ["pink", "purple", "white"], popular: 2 },
  { key: "hollyhock", common: "Hollyhock", also: [], scientific: "Alcea rosea", kind: "biennial", vine: false, sun: ["full"], height: [60, 96], bloom: [6, 8], toFrost: false, zones: [3, 8], colours: ["pink", "red", "white", "yellow", "purple"], popular: 1 },
  { key: "sweet-william", common: "Sweet William", also: [], scientific: "Dianthus barbatus", kind: "biennial", vine: false, sun: ["full", "part"], height: [12, 24], bloom: [5, 7], toFrost: false, zones: [3, 9], colours: ["pink", "red", "white"], popular: 2 },
  { key: "canterbury-bells", common: "Canterbury bells", also: [], scientific: "Campanula medium", kind: "biennial", vine: false, sun: ["full", "part"], height: [18, 36], bloom: [6, 7], toFrost: false, zones: [5, 8], colours: ["blue", "pink", "white"], popular: 3 },
  { key: "forget-me-not", common: "Forget-me-not", also: [], scientific: "Myosotis sylvatica", kind: "biennial", vine: false, sun: ["part", "shade"], height: [6, 12], bloom: [4, 6], toFrost: false, zones: [3, 8], colours: ["blue", "pink", "white"], popular: 2 },
  { key: "money-plant", common: "Money plant", also: ["Honesty"], scientific: "Lunaria annua", kind: "biennial", vine: false, sun: ["part", "full"], height: [24, 36], bloom: [4, 6], toFrost: false, zones: [4, 8], colours: ["purple", "white"], popular: 3 },
  { key: "purple-coneflower", common: "Purple coneflower", also: ["Coneflower", "Echinacea"], scientific: "Echinacea purpurea", kind: "perennial", vine: false, sun: ["full", "part"], height: [24, 48], bloom: [6, 9], toFrost: false, zones: [3, 9], colours: ["purple", "pink", "white"], popular: 1 },
  { key: "black-eyed-susan", common: "Black-eyed Susan", also: ["Rudbeckia"], scientific: "Rudbeckia hirta", kind: "perennial", vine: false, sun: ["full"], height: [24, 36], bloom: [7, 10], toFrost: false, zones: [3, 9], colours: ["yellow", "orange"], popular: 1 },
  { key: "daylily", common: "Daylily", also: [], scientific: "Hemerocallis", kind: "perennial", vine: false, sun: ["full", "part"], height: [12, 48], bloom: [6, 8], toFrost: false, zones: [3, 9], colours: ["yellow", "orange", "red", "pink"], popular: 1 },
  { key: "hosta", common: "Hosta", also: ["Plantain lily"], scientific: "Hosta", kind: "perennial", vine: false, sun: ["part", "shade"], height: [6, 36], bloom: [7, 8], toFrost: false, zones: [3, 9], colours: ["lavender", "white"], popular: 1 },
  { key: "shasta-daisy", common: "Shasta daisy", also: ["Daisy"], scientific: "Leucanthemum × superbum", kind: "perennial", vine: false, sun: ["full"], height: [24, 36], bloom: [6, 8], toFrost: false, zones: [5, 9], colours: ["white"], popular: 1 },
  { key: "peony", common: "Peony", also: [], scientific: "Paeonia lactiflora", kind: "perennial", vine: false, sun: ["full"], height: [24, 36], bloom: [5, 6], toFrost: false, zones: [3, 8], colours: ["pink", "white", "red"], popular: 1 },
  { key: "bearded-iris", common: "Bearded iris", also: ["Iris"], scientific: "Iris × germanica", kind: "perennial", vine: false, sun: ["full"], height: [12, 40], bloom: [5, 6], toFrost: false, zones: [3, 9], colours: ["purple", "blue", "yellow", "white"], popular: 1 },
  { key: "siberian-iris", common: "Siberian iris", also: [], scientific: "Iris sibirica", kind: "perennial", vine: false, sun: ["full", "part"], height: [24, 48], bloom: [5, 6], toFrost: false, zones: [3, 8], colours: ["blue", "purple", "white"], popular: 2 },
  { key: "garden-phlox", common: "Garden phlox", also: ["Tall phlox", "Phlox"], scientific: "Phlox paniculata", kind: "perennial", vine: false, sun: ["full", "part"], height: [24, 48], bloom: [7, 9], toFrost: false, zones: [4, 8], colours: ["pink", "purple", "white", "red"], popular: 1 },
  { key: "creeping-phlox", common: "Creeping phlox", also: ["Moss phlox"], scientific: "Phlox subulata", kind: "perennial", vine: false, sun: ["full"], height: [4, 6], bloom: [4, 5], toFrost: false, zones: [3, 9], colours: ["pink", "purple", "white", "blue"], popular: 1 },
  { key: "bee-balm", common: "Bee balm", also: ["Monarda", "Bergamot"], scientific: "Monarda didyma", kind: "perennial", vine: false, sun: ["full", "part"], height: [24, 48], bloom: [7, 8], toFrost: false, zones: [4, 9], colours: ["red", "pink", "purple"], popular: 1 },
  { key: "astilbe", common: "Astilbe", also: ["False spirea"], scientific: "Astilbe", kind: "perennial", vine: false, sun: ["part", "shade"], height: [12, 36], bloom: [6, 7], toFrost: false, zones: [4, 8], colours: ["pink", "red", "white"], popular: 1 },
  { key: "bleeding-heart", common: "Bleeding heart", also: [], scientific: "Lamprocapnos spectabilis", kind: "perennial", vine: false, sun: ["part", "shade"], height: [24, 36], bloom: [4, 6], toFrost: false, zones: [3, 9], colours: ["pink", "white"], popular: 1 },
  { key: "coral-bells", common: "Coral bells", also: ["Heuchera"], scientific: "Heuchera", kind: "perennial", vine: false, sun: ["part", "shade"], height: [8, 18], bloom: [6, 7], toFrost: false, zones: [4, 9], colours: ["pink", "red", "white"], popular: 1 },
  { key: "sedum", common: "Sedum", also: ["Stonecrop", "Autumn Joy"], scientific: "Hylotelephium spectabile", kind: "perennial", vine: false, sun: ["full"], height: [18, 24], bloom: [8, 10], toFrost: false, zones: [3, 9], colours: ["pink", "red"], popular: 1 },
  { key: "creeping-sedum", common: "Creeping sedum", also: ["Dragon's blood sedum"], scientific: "Phedimus spurius", kind: "perennial", vine: false, sun: ["full"], height: [3, 6], bloom: [6, 8], toFrost: false, zones: [3, 9], colours: ["pink", "red"], popular: 3 },
  { key: "lavender", common: "Lavender", also: ["English lavender"], scientific: "Lavandula angustifolia", kind: "perennial", vine: false, sun: ["full"], height: [12, 24], bloom: [6, 8], toFrost: false, zones: [5, 8], colours: ["purple"], popular: 1 },
  { key: "catmint", common: "Catmint", also: ["Nepeta"], scientific: "Nepeta × faassenii", kind: "perennial", vine: false, sun: ["full", "part"], height: [12, 24], bloom: [5, 9], toFrost: false, zones: [3, 8], colours: ["blue", "purple"], popular: 1 },
  { key: "meadow-sage", common: "Meadow sage", also: ["Perennial salvia", "May Night salvia"], scientific: "Salvia nemorosa", kind: "perennial", vine: false, sun: ["full"], height: [18, 24], bloom: [5, 7], toFrost: false, zones: [4, 8], colours: ["purple", "blue", "pink"], popular: 1 },
  { key: "russian-sage", common: "Russian sage", also: [], scientific: "Salvia yangii", kind: "perennial", vine: false, sun: ["full"], height: [36, 48], bloom: [7, 10], toFrost: false, zones: [4, 9], colours: ["blue", "purple"], popular: 2 },
  { key: "yarrow", common: "Yarrow", also: [], scientific: "Achillea millefolium", kind: "perennial", vine: false, sun: ["full"], height: [18, 36], bloom: [6, 9], toFrost: false, zones: [3, 9], colours: ["yellow", "white", "pink", "red"], popular: 2 },
  { key: "coreopsis", common: "Coreopsis", also: ["Tickseed"], scientific: "Coreopsis verticillata", kind: "perennial", vine: false, sun: ["full"], height: [12, 24], bloom: [6, 9], toFrost: false, zones: [3, 9], colours: ["yellow", "pink"], popular: 1 },
  { key: "blanket-flower", common: "Blanket flower", also: ["Gaillardia"], scientific: "Gaillardia", kind: "perennial", vine: false, sun: ["full"], height: [12, 24], bloom: [6, 9], toFrost: false, zones: [3, 10], colours: ["red", "yellow", "orange"], popular: 2 },
  { key: "blazing-star", common: "Blazing star", also: ["Liatris", "Gayfeather"], scientific: "Liatris spicata", kind: "perennial", vine: false, sun: ["full"], height: [24, 48], bloom: [7, 8], toFrost: false, zones: [3, 8], colours: ["purple", "white"], popular: 2 },
  { key: "columbine", common: "Columbine", also: [], scientific: "Aquilegia", kind: "perennial", vine: false, sun: ["part", "full"], height: [12, 36], bloom: [5, 6], toFrost: false, zones: [3, 8], colours: ["blue", "purple", "pink", "yellow", "red", "white"], popular: 2 },
  { key: "delphinium", common: "Delphinium", also: [], scientific: "Delphinium elatum", kind: "perennial", vine: false, sun: ["full"], height: [36, 72], bloom: [6, 7], toFrost: false, zones: [3, 7], colours: ["blue", "purple", "white", "pink"], popular: 2 },
  { key: "lupine", common: "Lupine", also: [], scientific: "Lupinus polyphyllus", kind: "perennial", vine: false, sun: ["full", "part"], height: [24, 48], bloom: [5, 7], toFrost: false, zones: [4, 8], colours: ["purple", "blue", "pink", "white", "yellow"], popular: 2 },
  { key: "hardy-geranium", common: "Hardy geranium", also: ["Cranesbill"], scientific: "Geranium", kind: "perennial", vine: false, sun: ["full", "part"], height: [12, 24], bloom: [5, 9], toFrost: false, zones: [4, 8], colours: ["blue", "purple", "pink"], popular: 2 },
  { key: "lambs-ear", common: "Lamb's ear", also: [], scientific: "Stachys byzantina", kind: "perennial", vine: false, sun: ["full", "part"], height: [6, 18], bloom: [6, 7], toFrost: false, zones: [4, 8], colours: ["purple"], popular: 2 },
  { key: "dianthus", common: "Dianthus", also: ["Pinks"], scientific: "Dianthus", kind: "perennial", vine: false, sun: ["full"], height: [6, 18], bloom: [5, 7], toFrost: false, zones: [3, 9], colours: ["pink", "red", "white"], popular: 1 },
  { key: "chrysanthemum", common: "Chrysanthemum", also: ["Mum", "Garden mum"], scientific: "Chrysanthemum × morifolium", kind: "perennial", vine: false, sun: ["full"], height: [12, 36], bloom: [9, 10], toFrost: false, zones: [5, 9], colours: ["yellow", "orange", "red", "purple", "white"], popular: 1 },
  { key: "aster", common: "Aster", also: ["New England aster"], scientific: "Symphyotrichum novae-angliae", kind: "perennial", vine: false, sun: ["full"], height: [36, 72], bloom: [8, 10], toFrost: false, zones: [4, 8], colours: ["purple", "pink", "blue"], popular: 1 },
  { key: "goldenrod", common: "Goldenrod", also: [], scientific: "Solidago", kind: "perennial", vine: false, sun: ["full"], height: [24, 60], bloom: [8, 10], toFrost: false, zones: [3, 9], colours: ["yellow"], popular: 3 },
  { key: "joe-pye-weed", common: "Joe-Pye weed", also: [], scientific: "Eutrochium purpureum", kind: "perennial", vine: false, sun: ["full", "part"], height: [48, 84], bloom: [7, 9], toFrost: false, zones: [4, 9], colours: ["pink", "purple"], popular: 3 },
  { key: "butterfly-weed", common: "Butterfly weed", also: ["Milkweed"], scientific: "Asclepias tuberosa", kind: "perennial", vine: false, sun: ["full"], height: [18, 30], bloom: [6, 8], toFrost: false, zones: [3, 9], colours: ["orange", "yellow"], popular: 2 },
  { key: "swamp-milkweed", common: "Swamp milkweed", also: [], scientific: "Asclepias incarnata", kind: "perennial", vine: false, sun: ["full"], height: [36, 60], bloom: [7, 8], toFrost: false, zones: [3, 9], colours: ["pink", "white"], popular: 3 },
  { key: "cardinal-flower", common: "Cardinal flower", also: [], scientific: "Lobelia cardinalis", kind: "perennial", vine: false, sun: ["full", "part"], height: [24, 48], bloom: [7, 9], toFrost: false, zones: [3, 9], colours: ["red"], popular: 3 },
  { key: "oriental-poppy", common: "Oriental poppy", also: ["Poppy"], scientific: "Papaver orientale", kind: "perennial", vine: false, sun: ["full"], height: [24, 36], bloom: [5, 6], toFrost: false, zones: [3, 7], colours: ["orange", "red", "pink"], popular: 2 },
  { key: "lily-of-the-valley", common: "Lily of the valley", also: [], scientific: "Convallaria majalis", kind: "perennial", vine: false, sun: ["part", "shade"], height: [6, 12], bloom: [5, 5], toFrost: false, zones: [3, 8], colours: ["white"], popular: 2 },
  { key: "hellebore", common: "Hellebore", also: ["Lenten rose"], scientific: "Helleborus orientalis", kind: "perennial", vine: false, sun: ["part", "shade"], height: [12, 18], bloom: [3, 4], toFrost: false, zones: [4, 9], colours: ["pink", "white", "purple", "green"], popular: 2 },
  { key: "lungwort", common: "Lungwort", also: ["Pulmonaria"], scientific: "Pulmonaria", kind: "perennial", vine: false, sun: ["part", "shade"], height: [8, 12], bloom: [4, 5], toFrost: false, zones: [3, 8], colours: ["blue", "pink"], popular: 3 },
  { key: "brunnera", common: "Brunnera", also: ["Siberian bugloss"], scientific: "Brunnera macrophylla", kind: "perennial", vine: false, sun: ["part", "shade"], height: [12, 18], bloom: [4, 5], toFrost: false, zones: [3, 8], colours: ["blue"], popular: 3 },
  { key: "japanese-anemone", common: "Japanese anemone", also: [], scientific: "Eriocapitella hupehensis", kind: "perennial", vine: false, sun: ["part", "full"], height: [24, 48], bloom: [8, 10], toFrost: false, zones: [4, 8], colours: ["pink", "white"], popular: 3 },
  { key: "balloon-flower", common: "Balloon flower", also: [], scientific: "Platycodon grandiflorus", kind: "perennial", vine: false, sun: ["full", "part"], height: [12, 30], bloom: [7, 8], toFrost: false, zones: [3, 8], colours: ["blue", "pink", "white"], popular: 2 },
  { key: "speedwell", common: "Speedwell", also: ["Veronica"], scientific: "Veronica spicata", kind: "perennial", vine: false, sun: ["full"], height: [12, 24], bloom: [6, 8], toFrost: false, zones: [3, 8], colours: ["blue", "purple", "pink", "white"], popular: 2 },
  { key: "babys-breath", common: "Baby's breath", also: [], scientific: "Gypsophila paniculata", kind: "perennial", vine: false, sun: ["full"], height: [24, 36], bloom: [6, 8], toFrost: false, zones: [3, 9], colours: ["white", "pink"], popular: 3 },
  { key: "candytuft", common: "Candytuft", also: [], scientific: "Iberis sempervirens", kind: "perennial", vine: false, sun: ["full"], height: [6, 12], bloom: [4, 5], toFrost: false, zones: [3, 8], colours: ["white"], popular: 3 },
  { key: "hens-and-chicks", common: "Hens and chicks", also: [], scientific: "Sempervivum tectorum", kind: "perennial", vine: false, sun: ["full"], height: [3, 6], bloom: [7, 8], toFrost: false, zones: [3, 8], colours: ["pink"], popular: 2 },
  { key: "ajuga", common: "Ajuga", also: ["Bugleweed"], scientific: "Ajuga reptans", kind: "perennial", vine: false, sun: ["full", "part", "shade"], height: [4, 8], bloom: [5, 6], toFrost: false, zones: [3, 9], colours: ["blue"], popular: 2 },
  { key: "sweet-woodruff", common: "Sweet woodruff", also: [], scientific: "Galium odoratum", kind: "perennial", vine: false, sun: ["part", "shade"], height: [6, 12], bloom: [5, 6], toFrost: false, zones: [4, 8], colours: ["white"], popular: 3 },
  { key: "feather-reed-grass", common: "Feather reed grass", also: ["Karl Foerster grass"], scientific: "Calamagrostis × acutiflora", kind: "perennial", vine: false, sun: ["full"], height: [36, 60], bloom: [6, 8], toFrost: false, zones: [4, 9], colours: ["tan"], popular: 2 },
  { key: "red-hot-poker", common: "Red hot poker", also: [], scientific: "Kniphofia uvaria", kind: "perennial", vine: false, sun: ["full"], height: [24, 48], bloom: [6, 8], toFrost: false, zones: [5, 9], colours: ["orange", "red", "yellow"], popular: 3 },
  { key: "penstemon", common: "Penstemon", also: ["Beardtongue"], scientific: "Penstemon digitalis", kind: "perennial", vine: false, sun: ["full"], height: [24, 48], bloom: [5, 7], toFrost: false, zones: [3, 8], colours: ["white", "pink", "purple"], popular: 3 },
  { key: "gaura", common: "Gaura", also: [], scientific: "Oenothera lindheimeri", kind: "perennial", vine: false, sun: ["full"], height: [24, 48], bloom: [6, 10], toFrost: false, zones: [5, 9], colours: ["white", "pink"], popular: 3 },
  { key: "sundrops", common: "Sundrops", also: ["Evening primrose"], scientific: "Oenothera fruticosa", kind: "perennial", vine: false, sun: ["full"], height: [12, 24], bloom: [6, 7], toFrost: false, zones: [4, 8], colours: ["yellow"], popular: 3 },
  { key: "helenium", common: "Helenium", also: ["Sneezeweed"], scientific: "Helenium autumnale", kind: "perennial", vine: false, sun: ["full"], height: [36, 60], bloom: [8, 10], toFrost: false, zones: [3, 8], colours: ["yellow", "orange", "red"], popular: 3 },
  { key: "false-indigo", common: "False indigo", also: ["Baptisia"], scientific: "Baptisia australis", kind: "perennial", vine: false, sun: ["full"], height: [36, 48], bloom: [5, 6], toFrost: false, zones: [3, 9], colours: ["blue"], popular: 3 },
  { key: "turtlehead", common: "Turtlehead", also: [], scientific: "Chelone lyonii", kind: "perennial", vine: false, sun: ["part", "full"], height: [24, 36], bloom: [8, 10], toFrost: false, zones: [3, 8], colours: ["pink"], popular: 3 },
  { key: "obedient-plant", common: "Obedient plant", also: [], scientific: "Physostegia virginiana", kind: "perennial", vine: false, sun: ["full", "part"], height: [24, 48], bloom: [8, 9], toFrost: false, zones: [3, 9], colours: ["pink", "white"], popular: 3 },
  { key: "ladys-mantle", common: "Lady's mantle", also: [], scientific: "Alchemilla mollis", kind: "perennial", vine: false, sun: ["part", "full"], height: [12, 18], bloom: [6, 7], toFrost: false, zones: [3, 8], colours: ["yellow"], popular: 3 },
  { key: "snow-in-summer", common: "Snow-in-summer", also: [], scientific: "Cerastium tomentosum", kind: "perennial", vine: false, sun: ["full"], height: [6, 12], bloom: [5, 6], toFrost: false, zones: [3, 7], colours: ["white"], popular: 3 },
  { key: "creeping-thyme", common: "Creeping thyme", also: [], scientific: "Thymus serpyllum", kind: "perennial", vine: false, sun: ["full"], height: [2, 4], bloom: [6, 7], toFrost: false, zones: [4, 9], colours: ["pink", "purple"], popular: 3 },
  { key: "hardy-hibiscus", common: "Hardy hibiscus", also: ["Rose mallow"], scientific: "Hibiscus moscheutos", kind: "perennial", vine: false, sun: ["full"], height: [36, 72], bloom: [7, 9], toFrost: false, zones: [4, 9], colours: ["red", "pink", "white"], popular: 2 },
  { key: "clematis", common: "Clematis", also: [], scientific: "Clematis", kind: "perennial", vine: true, sun: ["full", "part"], height: [72, 144], bloom: [6, 9], toFrost: false, zones: [4, 9], colours: ["purple", "pink", "white", "blue"], popular: 1 },
  { key: "trumpet-honeysuckle", common: "Trumpet honeysuckle", also: ["Honeysuckle"], scientific: "Lonicera sempervirens", kind: "perennial", vine: true, sun: ["full", "part"], height: [120, 180], bloom: [5, 8], toFrost: false, zones: [4, 9], colours: ["red", "orange", "yellow"], popular: 3 },
  { key: "globe-thistle", common: "Globe thistle", also: [], scientific: "Echinops ritro", kind: "perennial", vine: false, sun: ["full"], height: [24, 48], bloom: [7, 8], toFrost: false, zones: [3, 8], colours: ["blue"], popular: 3 },
  { key: "primrose", common: "Primrose", also: [], scientific: "Primula", kind: "perennial", vine: false, sun: ["part", "shade"], height: [6, 12], bloom: [4, 5], toFrost: false, zones: [4, 8], colours: ["yellow", "pink", "purple", "red"], popular: 3 },
  { key: "virginia-bluebells", common: "Virginia bluebells", also: [], scientific: "Mertensia virginica", kind: "perennial", vine: false, sun: ["part", "shade"], height: [12, 24], bloom: [4, 5], toFrost: false, zones: [3, 8], colours: ["blue"], popular: 3 },
  { key: "false-sunflower", common: "False sunflower", also: ["Heliopsis"], scientific: "Heliopsis helianthoides", kind: "perennial", vine: false, sun: ["full"], height: [36, 60], bloom: [6, 9], toFrost: false, zones: [3, 9], colours: ["yellow"], popular: 3 },
  { key: "anise-hyssop", common: "Anise hyssop", also: ["Agastache"], scientific: "Agastache foeniculum", kind: "perennial", vine: false, sun: ["full"], height: [24, 48], bloom: [6, 9], toFrost: false, zones: [4, 8], colours: ["purple", "blue"], popular: 3 },
  { key: "pincushion-flower", common: "Pincushion flower", also: ["Scabiosa"], scientific: "Scabiosa columbaria", kind: "perennial", vine: false, sun: ["full"], height: [12, 18], bloom: [5, 9], toFrost: false, zones: [5, 9], colours: ["blue", "pink"], popular: 3 },
  { key: "rose-campion", common: "Rose campion", also: [], scientific: "Silene coronaria", kind: "perennial", vine: false, sun: ["full"], height: [24, 36], bloom: [6, 7], toFrost: false, zones: [4, 8], colours: ["pink", "white"], popular: 3 },
  { key: "jacobs-ladder", common: "Jacob's ladder", also: [], scientific: "Polemonium caeruleum", kind: "perennial", vine: false, sun: ["part", "shade"], height: [12, 24], bloom: [5, 6], toFrost: false, zones: [3, 8], colours: ["blue", "white"], popular: 3 },
  { key: "solomons-seal", common: "Solomon's seal", also: [], scientific: "Polygonatum biflorum", kind: "perennial", vine: false, sun: ["part", "shade"], height: [12, 36], bloom: [5, 6], toFrost: false, zones: [3, 9], colours: ["white"], popular: 3 },
  { key: "toad-lily", common: "Toad lily", also: [], scientific: "Tricyrtis hirta", kind: "perennial", vine: false, sun: ["part", "shade"], height: [24, 36], bloom: [9, 10], toFrost: false, zones: [4, 9], colours: ["white", "purple"], popular: 3 },
  { key: "foamflower", common: "Foamflower", also: [], scientific: "Tiarella cordifolia", kind: "perennial", vine: false, sun: ["part", "shade"], height: [6, 12], bloom: [5, 6], toFrost: false, zones: [3, 8], colours: ["white", "pink"], popular: 3 },
  { key: "tulip", common: "Tulip", also: [], scientific: "Tulipa", kind: "bulb", vine: false, sun: ["full"], height: [6, 24], bloom: [4, 5], toFrost: false, zones: [3, 8], colours: ["red", "yellow", "pink", "purple", "white", "orange"], popular: 1 },
  { key: "daffodil", common: "Daffodil", also: ["Narcissus", "Jonquil"], scientific: "Narcissus", kind: "bulb", vine: false, sun: ["full", "part"], height: [6, 20], bloom: [3, 5], toFrost: false, zones: [3, 8], colours: ["yellow", "white", "orange"], popular: 1 },
  { key: "crocus", common: "Crocus", also: [], scientific: "Crocus", kind: "bulb", vine: false, sun: ["full", "part"], height: [3, 6], bloom: [3, 4], toFrost: false, zones: [3, 8], colours: ["purple", "yellow", "white"], popular: 1 },
  { key: "hyacinth", common: "Hyacinth", also: [], scientific: "Hyacinthus orientalis", kind: "bulb", vine: false, sun: ["full", "part"], height: [6, 12], bloom: [4, 4], toFrost: false, zones: [4, 8], colours: ["purple", "pink", "white", "blue"], popular: 1 },
  { key: "grape-hyacinth", common: "Grape hyacinth", also: ["Muscari"], scientific: "Muscari armeniacum", kind: "bulb", vine: false, sun: ["full", "part"], height: [4, 8], bloom: [4, 5], toFrost: false, zones: [4, 8], colours: ["blue", "white"], popular: 2 },
  { key: "allium", common: "Allium", also: ["Ornamental onion"], scientific: "Allium", kind: "bulb", vine: false, sun: ["full"], height: [12, 48], bloom: [5, 6], toFrost: false, zones: [4, 8], colours: ["purple", "white"], popular: 2 },
  { key: "asiatic-lily", common: "Asiatic lily", also: ["Lily"], scientific: "Lilium", kind: "bulb", vine: false, sun: ["full", "part"], height: [24, 48], bloom: [6, 7], toFrost: false, zones: [4, 8], colours: ["orange", "yellow", "red", "pink", "white"], popular: 1 },
  { key: "oriental-lily", common: "Oriental lily", also: ["Stargazer lily"], scientific: "Lilium", kind: "bulb", vine: false, sun: ["full", "part"], height: [36, 60], bloom: [7, 8], toFrost: false, zones: [5, 9], colours: ["pink", "white", "red"], popular: 2 },
  { key: "snowdrop", common: "Snowdrop", also: [], scientific: "Galanthus nivalis", kind: "bulb", vine: false, sun: ["part", "full"], height: [4, 6], bloom: [2, 3], toFrost: false, zones: [3, 7], colours: ["white"], popular: 3 },
  { key: "siberian-squill", common: "Siberian squill", also: [], scientific: "Scilla siberica", kind: "bulb", vine: false, sun: ["full", "part"], height: [4, 6], bloom: [3, 4], toFrost: false, zones: [2, 8], colours: ["blue"], popular: 3 },
  { key: "surprise-lily", common: "Surprise lily", also: ["Naked ladies"], scientific: "Lycoris squamigera", kind: "bulb", vine: false, sun: ["full", "part"], height: [18, 24], bloom: [8, 8], toFrost: false, zones: [5, 9], colours: ["pink"], popular: 3 },
  { key: "dahlia", common: "Dahlia", also: [], scientific: "Dahlia", kind: "bulb", vine: false, sun: ["full"], height: [12, 60], bloom: [7, 10], toFrost: true, zones: [8, 11], colours: ["red", "pink", "orange", "yellow", "purple", "white"], popular: 1 },
  { key: "canna", common: "Canna", also: [], scientific: "Canna", kind: "bulb", vine: false, sun: ["full"], height: [36, 72], bloom: [7, 10], toFrost: true, zones: [7, 10], colours: ["red", "orange", "yellow"], popular: 2 },
  { key: "gladiolus", common: "Gladiolus", also: [], scientific: "Gladiolus", kind: "bulb", vine: false, sun: ["full"], height: [24, 60], bloom: [7, 9], toFrost: false, zones: [7, 10], colours: ["red", "pink", "yellow", "purple", "white"], popular: 2 },
  { key: "caladium", common: "Caladium", also: [], scientific: "Caladium bicolor", kind: "bulb", vine: false, sun: ["part", "shade"], height: [12, 30], bloom: [6, 9], toFrost: false, zones: [9, 11], colours: ["pink", "red", "white"], popular: 2 },
  { key: "elephant-ear", common: "Elephant ear", also: [], scientific: "Colocasia esculenta", kind: "bulb", vine: false, sun: ["full", "part"], height: [36, 72], bloom: [7, 8], toFrost: false, zones: [8, 11], colours: ["green"], popular: 3 },
  { key: "hydrangea", common: "Hydrangea", also: ["Bigleaf hydrangea", "Mophead hydrangea"], scientific: "Hydrangea macrophylla", kind: "shrub", vine: false, sun: ["part"], height: [36, 72], bloom: [6, 9], toFrost: false, zones: [5, 9], colours: ["blue", "pink", "white"], popular: 1 },
  { key: "panicle-hydrangea", common: "Panicle hydrangea", also: ["Limelight hydrangea", "PeeGee hydrangea"], scientific: "Hydrangea paniculata", kind: "shrub", vine: false, sun: ["full", "part"], height: [72, 96], bloom: [7, 9], toFrost: false, zones: [3, 8], colours: ["white", "pink", "lime"], popular: 1 },
  { key: "smooth-hydrangea", common: "Smooth hydrangea", also: ["Annabelle hydrangea"], scientific: "Hydrangea arborescens", kind: "shrub", vine: false, sun: ["part", "full"], height: [36, 60], bloom: [6, 9], toFrost: false, zones: [3, 9], colours: ["white", "pink"], popular: 2 },
  { key: "rose", common: "Rose", also: ["Shrub rose", "Knock Out rose"], scientific: "Rosa", kind: "shrub", vine: false, sun: ["full"], height: [24, 60], bloom: [6, 10], toFrost: false, zones: [4, 9], colours: ["red", "pink", "white", "yellow"], popular: 1 },
  { key: "climbing-rose", common: "Climbing rose", also: [], scientific: "Rosa", kind: "shrub", vine: true, sun: ["full"], height: [96, 144], bloom: [6, 9], toFrost: false, zones: [5, 9], colours: ["red", "pink", "white", "yellow"], popular: 2 },
  { key: "lilac", common: "Lilac", also: [], scientific: "Syringa vulgaris", kind: "shrub", vine: false, sun: ["full"], height: [96, 180], bloom: [5, 5], toFrost: false, zones: [3, 7], colours: ["purple", "white", "pink"], popular: 1 },
  { key: "butterfly-bush", common: "Butterfly bush", also: ["Buddleia"], scientific: "Buddleja davidii", kind: "shrub", vine: false, sun: ["full"], height: [48, 96], bloom: [7, 10], toFrost: false, zones: [5, 9], colours: ["purple", "pink", "white"], popular: 2 },
  { key: "azalea", common: "Azalea", also: [], scientific: "Rhododendron", kind: "shrub", vine: false, sun: ["part"], height: [24, 72], bloom: [4, 5], toFrost: false, zones: [5, 8], colours: ["pink", "red", "white", "purple", "orange"], popular: 1 },
  { key: "rhododendron", common: "Rhododendron", also: [], scientific: "Rhododendron catawbiense", kind: "shrub", vine: false, sun: ["part", "shade"], height: [48, 96], bloom: [5, 6], toFrost: false, zones: [4, 8], colours: ["purple", "pink", "white", "red"], popular: 2 },
  { key: "spirea", common: "Spirea", also: [], scientific: "Spiraea japonica", kind: "shrub", vine: false, sun: ["full"], height: [24, 48], bloom: [6, 8], toFrost: false, zones: [4, 8], colours: ["pink", "white"], popular: 1 },
  { key: "weigela", common: "Weigela", also: [], scientific: "Weigela florida", kind: "shrub", vine: false, sun: ["full"], height: [36, 72], bloom: [5, 6], toFrost: false, zones: [4, 8], colours: ["pink", "red", "white"], popular: 2 },
  { key: "forsythia", common: "Forsythia", also: [], scientific: "Forsythia × intermedia", kind: "shrub", vine: false, sun: ["full"], height: [72, 120], bloom: [4, 4], toFrost: false, zones: [5, 8], colours: ["yellow"], popular: 1 },
  { key: "rose-of-sharon", common: "Rose of Sharon", also: [], scientific: "Hibiscus syriacus", kind: "shrub", vine: false, sun: ["full"], height: [96, 144], bloom: [7, 9], toFrost: false, zones: [5, 9], colours: ["pink", "purple", "white", "blue"], popular: 2 },
  { key: "potentilla", common: "Potentilla", also: ["Cinquefoil"], scientific: "Dasiphora fruticosa", kind: "shrub", vine: false, sun: ["full"], height: [24, 48], bloom: [6, 9], toFrost: false, zones: [2, 7], colours: ["yellow", "white", "pink"], popular: 3 },
  { key: "viburnum", common: "Viburnum", also: ["Snowball bush"], scientific: "Viburnum", kind: "shrub", vine: false, sun: ["full", "part"], height: [72, 144], bloom: [5, 5], toFrost: false, zones: [4, 8], colours: ["white", "pink"], popular: 3 },
  { key: "mock-orange", common: "Mock orange", also: [], scientific: "Philadelphus coronarius", kind: "shrub", vine: false, sun: ["full", "part"], height: [96, 144], bloom: [6, 6], toFrost: false, zones: [4, 8], colours: ["white"], popular: 3 },
  { key: "summersweet", common: "Summersweet", also: ["Clethra"], scientific: "Clethra alnifolia", kind: "shrub", vine: false, sun: ["full", "part"], height: [36, 72], bloom: [7, 8], toFrost: false, zones: [4, 9], colours: ["white", "pink"], popular: 3 },
];

const BY_KEY = new Map(GARDEN_PLANTS.map((p) => [p.key, p]));

/** The plant with this key, or undefined: a key stored on a planner row. */
export function gardenPlant(key: string): GardenPlant | undefined {
  return BY_KEY.get(key);
}

/** Lower case, accents and the hybrid sign dropped, runs of anything else as one space. */
function plain(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[×']/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Where `needle` starts a word of `name` (both plain): 0 for the first word, a later index for another, -1 for none. */
function wordStart(name: string, needle: string): number {
  if (name.startsWith(needle)) return 0;
  const at = name.indexOf(" " + needle);
  return at === -1 ? -1 : at + 1;
}

export const GARDEN_SEARCH_MAX = 8;

export type GardenMatch = {
  plant: GardenPlant;
  owned: boolean; // the household already grows it
};

/**
 * The picker's list for what has been typed. A plant matches when the text
 * starts any word of its common name or of a name it is also called by, or
 * starts its scientific name, ignoring case and accents. The order is by
 * where it matched (the first word of the common name, another of its words,
 * an also-name, the scientific name), then by how common the plant is, then
 * A to Z. At most eight; nothing for fewer than two characters.
 *
 * `ownedScientific` is the scientific names of the species the household
 * grows. A plant is theirs when one of them is its scientific name, or, for
 * an entry named by its genus alone, a species of that genus.
 */
export function searchGardenPlants(query: string, ownedScientific: string[]): GardenMatch[] {
  const needle = plain(query);
  if (needle.length < 2) return [];
  const owned = ownedScientific.map(plain);
  const found: Array<{ plant: GardenPlant; tier: number }> = [];
  for (const plant of GARDEN_PLANTS) {
    const inCommon = wordStart(plain(plant.common), needle);
    let tier: number;
    if (inCommon === 0) tier = 0;
    else if (inCommon > 0) tier = 1;
    else if (plant.also.some((a) => wordStart(plain(a), needle) !== -1)) tier = 2;
    else if (plain(plant.scientific).startsWith(needle)) tier = 3;
    else continue;
    found.push({ plant, tier });
  }
  found.sort((a, b) => a.tier - b.tier || a.plant.popular - b.plant.popular || a.plant.common.localeCompare(b.plant.common));
  return found.slice(0, GARDEN_SEARCH_MAX).map(({ plant }) => {
    const sci = plain(plant.scientific);
    return { plant, owned: owned.some((o) => o === sci || (!sci.includes(" ") && o.startsWith(sci + " "))) };
  });
}
