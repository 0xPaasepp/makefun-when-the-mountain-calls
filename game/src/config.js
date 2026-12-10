// Every tuning number, name and colour in one place. The playfield is a fixed 1280x720
// logical area; the renderer scales it to the window, so no rule below depends on the
// screen size. The mountain pass is a 48x30 ASCII grid split into nine regions, 3 across
// by 3 down, each 16 columns by 10 rows.

export const COLS = 48;
export const ROWS = 30;
export const CELL_W = 18;
export const CELL_H = 22;
export const MAP_X = 10;
export const MAP_Y = 42;
export const FIELD = { width: 1280, height: 720 };

// One keyboard press is one turn: the player acts, then every creature acts once.
export const PLAYER = { hp: 20, damage: 4, stones: 3, herbs: 1 };

export const ENEMY = {
  wolf: { glyph: 'w', name: 'Crag-wolf', hp: 6, damage: 2, sight: 6, color: '#e08a4b' },
  goat: { glyph: 'g', name: 'Stone-goat', hp: 8, damage: 2, sight: 5, color: '#c9a86a' },
  wraith: { glyph: 'W', name: 'Avalanche wraith', hp: 8, damage: 3, sight: 7, color: '#9fd8ff' },
  beast: { glyph: 'B', name: 'The Beast of the Pass', hp: 30, damage: 5, sight: 8, color: '#e5534b' },
};

export const GEAR = {
  crampons: { glyph: 'c', name: 'Crampons', text: 'iron crampons — grip the ice' },
  rope: { glyph: 'r', name: 'Rope', text: 'a coil of rope — cross the cliff gap' },
  lantern: { glyph: 'l', name: 'Lantern', text: 'a shuttered lantern — light the dark' },
  cloak: { glyph: 'k', name: 'Warm cloak', text: 'a lined cloak — stand the blizzard' },
};

export const QUEST = {
  relic: { verb: 'Recover the Sunken Bell', target: 'relic', targetName: 'the Sunken Bell', targetGlyph: '*' },
  curse: { verb: 'Break the Old Curse', target: 'sigil', targetName: 'the Broken Sigil', targetGlyph: '&' },
  beast: { verb: 'Drive out the Beast', target: 'horn', targetName: 'the Hunting Horn', targetGlyph: 'h' },
};

export const REGIONS = [
  { name: 'Pinefoot', note: 'the trailhead' },
  { name: 'Goat Trail', note: 'a cairn stands here' },
  { name: 'Scree Field', note: 'loose stone underfoot' },
  { name: 'Icefall', note: 'ice — crampons or blood' },
  { name: 'Old Shrine', note: 'the shrine waits' },
  { name: 'Wind Gap', note: 'the cliff gap' },
  { name: 'Cursed Hollow', note: 'dark — bring light' },
  { name: 'The Long Stair', note: 'blizzard country' },
  { name: 'The Summit', note: 'the mountain calls' },
];

export const PALETTE = {
  backdrop: '#0d0f14',
  mapBg: '#141821',
  floor: '#a7b1c2',
  floorDim: '#4a5060',
  wall: '#707787',
  rock: '#6e6a5e',
  pine: '#4e7a4e',
  ice: '#7fc4d8',
  snow: '#c8d4e0',
  rubble: '#a8763e',
  player: '#ffd94d',
  gold: '#f2c94c',
  herb: '#7dd87d',
  stone: '#b9bec9',
  shrine: '#d8b4fe',
  cairn: '#e8e0c8',
  text: '#eef1f5',
  muted: '#8b93a3',
  warn: '#e5534b',
  panel: '#1b1f2a',
  panelEdge: '#2e3442',
  banner: '#ff9f43',
};

export const FONT = '"IBM Plex Mono", "DejaVu Sans Mono", Menlo, Consolas, monospace';
export const FONT_UI = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best run is kept between visits (this browser only). */
export const BEST_KEY = 'when-the-mountain-calls.best';
