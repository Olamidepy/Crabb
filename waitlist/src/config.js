// Edit these before launch.
export const CONFIG = {
  // Your X handle without the @ (placeholder until the account exists)
  xHandle: 'crabbgame',
  // Public site URL, used in share links
  siteUrl: 'https://playcraab.xyz',
  // Chain shown on the page and in the wallet step
  chain: 'Robinhood Chain',
  // Where the token launches
  launchpad: 'Programmable',
  // Total free crab mints
  freeMints: 300,
  // Post to repost/reply to (paste the real pinned post URL)
  pinnedPostUrl: 'https://x.com/crabbgame',
};

// Clans: shell colours. Each matches one of the game's islands (plus two specials).
// shell = main shell and claws, dark = ridge, legs and spikes, glow = card accent.
export const CLANS = [
  { id: 'rust', name: 'Rust Clan', shell: '#FF5A2E', dark: '#C23B1C', glow: '#FFB070', island: 0 },
  { id: 'toxic', name: 'Toxic Clan', shell: '#6EE05A', dark: '#1F6A34', glow: '#C4FF6A', island: 1 },
  { id: 'frost', name: 'Frost Clan', shell: '#9ADCFF', dark: '#2B4C8C', glow: '#E4F7FF', island: 2 },
  { id: 'violet', name: 'Violet Clan', shell: '#A86BFF', dark: '#45207A', glow: '#FF70D0', island: 3 },
  { id: 'ember', name: 'Ember Clan', shell: '#3A2E30', dark: '#FF6A1A', glow: '#FF4A12', island: 4 },
  { id: 'gold', name: 'Gold Clan', shell: '#FFC23D', dark: '#8A5A10', glow: '#FFE7A0', island: 0 },
  { id: 'ghost', name: 'Ghost Clan', shell: '#F2EEE8', dark: '#6A6A7A', glow: '#FFFFFF', island: 2 },
];

// Revealed crabs. More drop with each waitlist milestone.
export const CRABS = [
  { id: 'rusty', name: 'Rusty', clan: 'rust', num: '07', tier: 'Core', traits: 'First off the rock. Snaps at anything that moves.' },
  { id: 'sludge', name: 'Sludge', clan: 'toxic', num: '22', tier: 'Core', traits: 'Grew up in the toxic tide and liked it.' },
  { id: 'glacier', name: 'Glacier', clan: 'frost', num: '44', tier: 'Rare', traits: 'Slides across ice on purpose. Crystal spikes.' },
  { id: 'magma-king', name: 'Magma King', clan: 'ember', num: '01', tier: 'Legend', traits: 'Obsidian shell, lava veins and a crown from Ember Core.', crown: true },
];
