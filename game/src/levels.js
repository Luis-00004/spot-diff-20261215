// Level data for "Same Shape, Wrong Job".
//
// The twist: nothing here is merely recoloured, resized or deleted. Every
// difference is SEMANTIC — the object keeps roughly its shape and place, but
// in the right-hand panel it has been given the wrong job: an umbrella works
// as a boat, a key works as a spoon, a clock tells the season instead of the
// time. Decoys are drawn identically in both panels.
//
// Slots are panel-local coordinates (panel is 528 x 500). Hit radius is the
// same for every object, so a click on either panel can claim a difference.

export const PANEL_W = 528;
export const PANEL_H = 500;
export const HIT_R = 54;

// 4 columns x 3 rows of shelf slots, plus a centre slot used by later levels.
export const SLOTS = [
  { x: 78, y: 92 }, { x: 198, y: 92 }, { x: 318, y: 92 }, { x: 438, y: 92 },
  { x: 78, y: 238 }, { x: 198, y: 238 }, { x: 318, y: 238 }, { x: 438, y: 238 },
  { x: 78, y: 384 }, { x: 198, y: 384 }, { x: 318, y: 384 }, { x: 438, y: 384 },
];

// kind -> [display name, wrong-job label, explanation shown when found]
export const KINDS = {
  umbrella: ['Umbrella', 'umbrella-boat', 'The umbrella flipped over and went sailing.'],
  clock: ['Wall clock', 'season clock', 'It still ticks — but it tells the season, not the time.'],
  key: ['Brass key', 'key-spoon', 'Same handle, new job: it stirs soup now.'],
  lamp: ['Desk lamp', 'lamp-planter', 'The shade became a flowerpot. No light, just leaves.'],
  book: ['Open book', 'book-door', 'You do not read this book. You walk through it.'],
  fishbowl: ['Fishbowl', 'birdbowl', 'Something with wings moved into the fishbowl.'],
  candle: ['Candle', 'ice candle', 'The flame froze solid. It lights nothing, it chills.'],
  plant: ['Houseplant', 'umbrella plant', 'Every leaf opened into a tiny umbrella.'],
  mug: ['Coffee mug', 'pencil mug', 'No coffee — it holds pencils for a living now.'],
  scissors: ['Scissors', 'scissor-glasses', 'The finger rings became spectacles.'],
  hat: ['Fedora', 'soup hat', 'Turned over, the hat serves soup.'],
  shoe: ['Sneaker', 'shoe-planter', 'The sneaker retired and grows flowers.'],
  guitar: ['Guitar', 'fishing guitar', 'The strings now catch fish instead of chords.'],
  wateringcan: ['Watering can', 'fire can', 'Careful: this can waters plants with flames.'],
  mirror: ['Mirror', 'door mirror', 'The mirror stopped reflecting and started opening.'],
  ladder: ['Ladder', 'ladder-slide', 'All the rungs melted into one long slide.'],
  basket: ['Apple basket', 'beehive basket', 'The apples moved out. Bees moved in.'],
  balloon: ['Balloon', 'anchor balloon', 'Tied to an anchor, the balloon sinks instead of rising.'],
  toaster: ['Toaster', 'letter toaster', 'Breakfast is cancelled; it delivers mail now.'],
  teapot: ['Teapot', 'flower teapot', 'Flowers pour out of the spout instead of tea.'],
  kite: ['Kite', 'kite-fish', 'The kite learned to swim.'],
  snowglobe: ['Snow globe', 'beach globe', 'Inside the globe it is suddenly summer.'],
  chair: ['Chair', 'chair-table', 'Flipped over, the chair works as a table.'],
  bananaPhone: ['Telephone', 'banana phone', 'It rings, but it is definitely a banana.'],
  globe: ['Globe', 'orange globe', 'The world turned into an orange.'],
  camera: ['Camera', 'eye camera', 'The lens grew an eye and watches you back.'],
  backpack: ['Backpack', 'turtle pack', 'The backpack grew legs and walked off slowly.'],
  fan: ['Desk fan', 'sunflower fan', 'The blades bloomed into petals.'],
  hourglass: ['Hourglass', 'fish hourglass', 'Time flows, and so does a small fish.'],
  piggy: ['Piggy bank', 'flying pig', 'Savings took flight. Literally.'],
  microscope: ['Microscope', 'star microscope', 'Pointed at the sky, it studies stars now.'],
  mailbox: ['Mailbox', 'bird mailbox', 'Letters out, nesting bird in.'],
};

// Each level: theme colours, the objects on the shelves (slot index -> kind),
// and which kinds are differences (drawn with their wrong job on the right).
export const LEVELS = [
  {
    name: 'Level 1 · The Kitchen', time: 90, hints: 3,
    wall: '#f3e2c7', wall2: '#e8cf9f', floor: '#b5793f', shelf: '#8a5a2b', accent: '#c0392b',
    objects: ['clock', 'mug', 'teapot', 'hat', 'key', 'toaster', 'plant', 'scissors', 'candle', 'basket', 'shoe', 'umbrella'],
    diffs: ['clock', 'key', 'toaster', 'candle', 'umbrella'],
  },
  {
    name: 'Level 2 · The Study', time: 90, hints: 3,
    wall: '#dfe6dd', wall2: '#c3d2c0', floor: '#7a5c3e', shelf: '#5d4630', accent: '#2e6f5e',
    objects: ['lamp', 'book', 'globe', 'camera', 'mirror', 'mug', 'hourglass', 'scissors', 'plant', 'key', 'chair', 'fishbowl'],
    diffs: ['lamp', 'book', 'globe', 'mirror', 'hourglass', 'fishbowl'],
  },
  {
    name: 'Level 3 · The Garden Shed', time: 85, hints: 2,
    wall: '#e6efcf', wall2: '#cfe0a8', floor: '#8a6b45', shelf: '#6b4f2a', accent: '#4d7c0f',
    objects: ['wateringcan', 'plant', 'basket', 'hat', 'shoe', 'ladder', 'kite', 'balloon', 'umbrella', 'mailbox', 'fan', 'mug'],
    diffs: ['wateringcan', 'plant', 'basket', 'shoe', 'ladder', 'kite', 'balloon'],
  },
  {
    name: 'Level 4 · The Clock Room', time: 85, hints: 2,
    wall: '#e3def2', wall2: '#c9c0e8', floor: '#5f5470', shelf: '#463d55', accent: '#6d28d9',
    objects: ['clock', 'hourglass', 'candle', 'snowglobe', 'mirror', 'bananaPhone', 'camera', 'lamp', 'book', 'piggy', 'fan', 'key'],
    diffs: ['clock', 'hourglass', 'snowglobe', 'bananaPhone', 'camera', 'piggy', 'fan', 'lamp'],
  },
  {
    name: "Level 5 · The Inventor's Attic", time: 80, hints: 2,
    wall: '#f7dfd2', wall2: '#efc3ab', floor: '#7c4a35', shelf: '#5e3722', accent: '#b45309',
    objects: ['guitar', 'microscope', 'backpack', 'globe', 'teapot', 'chair', 'umbrella', 'fishbowl', 'hat', 'scissors', 'mailbox', 'toaster'],
    diffs: ['guitar', 'microscope', 'backpack', 'globe', 'teapot', 'chair', 'umbrella', 'hat', 'mailbox'],
  },
];
