// One place to rename the game and tune its feel.
export const GAME = {
  name: "CRABB",
  tagline: "Hunt. Dodge. Survive.",
  introLines: ["Welcome to Crabb.", "Floating wastelands, hungry crabs and bad surprises."],
};

export const COLORS = {
  skyTop: 0x1b1030,
  skyMid: 0x5a2448,
  horizon: 0xff7a3d,
  ground: 0x2a1626,
  basalt: 0x3a2a36,
  basaltDark: 0x261a24,
  rust: [0xc2502e, 0xe0703c, 0x9e3d24, 0xd9603a, 0xb84a2c],
  sand: 0xe8a061,
  toxic: 0x92ff5f,
  toxicDeep: 0x0f3b27,
  crab: 0xff5a2e,
  crabDark: 0xc23b1c,
  gold: 0xffc23d,
  vulture: 0x2b1b33,
};

// Ring corners of a hex board, used to punch holes and make trickier shapes.
const corners = (n) => [[n, 0], [-n, 0], [0, n], [0, -n], [n, -n], [-n, n]];

// Each island has its own colour world. Colours are hex numbers.
const THEMES = {
  rust: {
    tiles: [0xc2502e, 0xe0703c, 0x9e3d24, 0xd9603a, 0xb84a2c], sand: 0xe8a061, basalt: 0x3a2a36, basaltDark: 0x261a24,
    sky: [0x1b1030, 0x5a2448, 0xff7a3d, 0x2a1626], sun: 0xffb070, glow: 0xff8c40, hemi: [0xb08cff, 0x3a1a20], dust: 0xffb27a,
    sea: 0x061510, seaGlow: 0x3dff6e, seaGlowI: 0.022,
  },
  toxic: {
    tiles: [0x2f5d5a, 0x3c7470, 0x27504d, 0x4a8580, 0x356864], sand: 0x9fd3b4, basalt: 0x1a3330, basaltDark: 0x0f2220,
    sky: [0x06201c, 0x13514a, 0xc4ff6a, 0x0b2422], sun: 0xe0ffb0, glow: 0xa8ff60, hemi: [0x8fffd8, 0x0b2a24], dust: 0xc4ff8a,
    sea: 0x04170f, seaGlow: 0x5dff7a, seaGlowI: 0.09,
  },
  frost: {
    tiles: [0x4a6a9a, 0x5a7cae, 0x3e5c8a, 0x6688b8, 0x50709e], sand: 0xa8c0e0, basalt: 0x3a4a66, basaltDark: 0x26324a,
    sky: [0x0b1638, 0x2b4c8c, 0xb0ecff, 0x101c38], sun: 0xfff4e6, glow: 0xbfeaff, hemi: [0xcfe8ff, 0x1a2440], dust: 0xffffff,
    sea: 0x0a1a2e, seaGlow: 0x7fd8ff, seaGlowI: 0.05,
  },
  violet: {
    tiles: [0x6a3fa0, 0x8250b8, 0x55308a, 0x9563c8, 0x704aa8], sand: 0xd6a8ff, basalt: 0x2a1c3e, basaltDark: 0x1a1028,
    sky: [0x12082a, 0x4a1a6a, 0xff6ad5, 0x1a0c2a], sun: 0xffa0dc, glow: 0xff70d0, hemi: [0xd0a0ff, 0x2a1030], dust: 0xe8b8ff,
    sea: 0x0c0618, seaGlow: 0xb06aff, seaGlowI: 0.06,
  },
  ember: {
    tiles: [0x3a2e30, 0x4a3a38, 0x2c2224, 0x544040, 0x3f3032], sand: 0x7a4a38, basalt: 0x1a1214, basaltDark: 0x0e0a0b,
    sky: [0x14040a, 0x4e0e10, 0xff4a12, 0x1a0606], sun: 0xff8a4a, glow: 0xff5a1a, hemi: [0xff9a7a, 0x200808], dust: 0xff9a3a,
    sea: 0x2a0800, seaGlow: 0xff4a12, seaGlowI: 0.32,
  },
};

// Each level is a floating island on the select screen and a hunt on the hex board.
// goal: score this to unlock the next island (1 star). 2 and 3 stars at x1.6 and x2.4.
export const LEVELS = [
  {
    id: "rust-mesa", name: "Rust Mesa", tagline: "Learn to hunt before the ground gives way.",
    theme: THEMES.rust, accent: 0xe0703c, seconds: 60, goal: 150,
    radius: 3, holes: [],
    preyEvery: 1.1, crumbleEvery: 2.2, doubleCrumble: 0.1, vultureEvery: 6.5, vultures: 1, warn: 1.4, tideEvery: 0,
  },
  {
    id: "toxic-tide", name: "Toxic Tide", tagline: "The sea rises. Stay off the edges.",
    theme: THEMES.toxic, accent: 0x92ff5f, seconds: 60, goal: 180,
    radius: 3, holes: [[2, 0], [-2, 0], [0, -2]],
    preyEvery: 1.0, crumbleEvery: 1.8, doubleCrumble: 0.25, vultureEvery: 6, vultures: 2, warn: 1.25, tideEvery: 11,
  },
  {
    id: "frost-shelf", name: "Frost Shelf", tagline: "Shiny tiles are ice. You slide until you stop.",
    theme: THEMES.frost, accent: 0x7fe8ff, seconds: 60, goal: 200,
    radius: 4, holes: corners(2), ice: 0.35,
    preyEvery: 0.9, crumbleEvery: 1.8, doubleCrumble: 0.25, vultureEvery: 5.5, vultures: 2, warn: 1.2, tideEvery: 0,
  },
  {
    id: "vulture-peak", name: "Vulture Peak", tagline: "Two vultures. They hunt as a pair.",
    theme: THEMES.violet, accent: 0xb48cff, seconds: 60, goal: 220,
    radius: 4, holes: [...corners(4), [2, -1], [-2, 1], [1, 1], [-1, -1]],
    preyEvery: 0.85, crumbleEvery: 1.5, doubleCrumble: 0.4, vultureEvery: 3.4, vultures: 2, warn: 1.05, tideEvery: 14,
  },
  {
    id: "ember-core", name: "Ember Core", tagline: "The ground erupts. Three vultures circle.",
    theme: THEMES.ember, accent: 0xff5a1a, seconds: 60, goal: 250,
    radius: 4, holes: [...corners(2), ...corners(4)], ice: 0,
    preyEvery: 0.8, crumbleEvery: 1.7, doubleCrumble: 0.3, vultureEvery: 4.2, vultures: 3, warn: 1.0, tideEvery: 0,
    ventEvery: 2.4, ventCount: 2,
  },
];

export const stars = (lvl, score) => (score >= lvl.goal * 2.4 ? 3 : score >= lvl.goal * 1.6 ? 2 : score >= lvl.goal ? 1 : 0);
