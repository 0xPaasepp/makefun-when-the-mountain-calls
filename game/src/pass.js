// The mountain pass itself: nine connected regions on a 48x30 grid, built from one seed.
// Region borders are rock with door gaps; one door, between Wind Gap and the Hollow, is a
// cliff gap that only a rope crosses. The seed also picks the quest, the true clue, the false
// rumours, and where every piece of gear, every creature and every item waits.
//
// Terrain: '#' rock wall · '.' floor · 't' pine (blocks) · '^' boulder (blocks) · '~' ice
// (cuts without crampons) · ',' scree · '*' snow · 'v' cliff gap (rope only) · '%' rubble
// (left by the avalanche, blocks) · 'T' trailhead (walkable) · 'A' shrine or altar.
import { COLS, ROWS, REGIONS, QUEST } from './config.js';
import { rollInt, rollPick, rollShuffle } from './random.js';

const REGION_W = 16;
const REGION_H = 10;

/** Which region (0-8) a tile belongs to. */
export function regionOf(x, y) {
  return Math.min(2, Math.floor(y / REGION_H)) * 3 + Math.min(2, Math.floor(x / REGION_W));
}

/** The rectangle of region `index`, inset by one tile from its borders. */
function regionInner(index) {
  const cx = index % 3;
  const cy = Math.floor(index / 3);
  return { x0: cx * REGION_W + 1, y0: cy * REGION_H + 1, x1: (cx + 1) * REGION_W - 2, y1: (cy + 1) * REGION_H - 2 };
}

/** A free floor tile inside a region, away from its doors and other placements. */
function freeTile(random, grid, taken, index) {
  const r = regionInner(index);
  for (let tries = 0; tries < 200; tries += 1) {
    const x = r.x0 + rollInt(random, r.x1 - r.x0 + 1);
    const y = r.y0 + rollInt(random, r.y1 - r.y0 + 1);
    const key = `${x},${y}`;
    if (grid[y][x] === '.' && !taken.has(key)) {
      taken.add(key);
      return { x, y };
    }
  }
  return { x: r.x0, y: r.y0 };
}

/**
 * Build the pass for `seed`. Returns the terrain grid, the doors between regions (the
 * avalanche blocks some of these on the way back), the cliff-gap door, every spawn, the
 * quest the seed sets, the true clue, and two false rumours for the opening log.
 */
export function createPass(random, seed) {
  const questKeys = ['relic', 'curse', 'beast'];
  const questType = questKeys[seed % 3];
  const quest = QUEST[questType];
  // The key item's region is the truth the cairn tells: relic at the Summit, the sigil
  // in the Hollow, the horn in the Scree Field.
  const keyRegion = questType === 'relic' ? 8 : questType === 'curse' ? 6 : 2;
  const clueText = `THE CAIRN READS: "${quest.targetName.toUpperCase()} LIES IN REGION ${keyRegion + 1} — ${REGIONS[keyRegion].name.toUpperCase()}"`;

  // Two rumours that are always wrong: they name any region but the true one.
  const wrong = [0, 1, 2, 3, 4, 5, 6, 7, 8].filter((n) => n !== keyRegion);
  rollShuffle(random, wrong);
  const rumors = [
    `A goatherd swears ${quest.targetName} is in region ${wrong[0] + 1}.`,
    `A faded signpost points to region ${wrong[1] + 1}.`,
  ];

  const grid = [];
  for (let y = 0; y < ROWS; y += 1) grid.push(new Array(COLS).fill('.'));

  // Outer rock.
  for (let x = 0; x < COLS; x += 1) { grid[0][x] = '#'; grid[ROWS - 1][x] = '#'; }
  for (let y = 0; y < ROWS; y += 1) { grid[y][0] = '#'; grid[y][COLS - 1] = '#'; }

  // Region borders are rock; every pair of neighbouring regions keeps one or two door
  // gaps, so no region is ever sealed off — a door is cut per shared stretch, not per
  // whole border.
  const doors = [];
  const doorTiles = new Set();
  function borderDoor(x, y) {
    grid[y][x] = '.';
    doorTiles.add(`${x},${y}`);
    return { x, y };
  }
  function cutDoors(line, fixed, spanStart, spanEnd, skip) {
    // One or two gaps in the stretch [spanStart, spanEnd] of one border line, never
    // carving the map's outer wall.
    const cap = fixed === 'x' ? ROWS - 2 : COLS - 2;
    const spots = [];
    for (let n = spanStart; n <= Math.min(spanEnd, cap); n += 1) {
      if (skip !== undefined && n === skip) continue;
      spots.push(n);
    }
    rollShuffle(random, spots);
    const gaps = 1 + rollInt(random, 2);
    for (let g = 0; g < gaps && g < spots.length; g += 1) {
      doors.push(fixed === 'x' ? borderDoor(line, spots[g]) : borderDoor(spots[g], line));
    }
  }
  // Vertical borders at x = 16 and x = 32, one stretch per row of regions.
  for (const bx of [REGION_W, REGION_W * 2]) {
    for (let y = 1; y < ROWS - 1; y += 1) grid[y][bx] = '#';
    for (let band = 0; band < 3; band += 1) {
      cutDoors(bx, 'x', band * REGION_H + 1, (band + 1) * REGION_H - 1);
    }
  }
  // Horizontal borders at y = 10 and y = 20, one stretch per column of regions.
  for (const by of [REGION_H, REGION_H * 2]) {
    for (let x = 1; x < COLS - 1; x += 1) grid[by][x] = '#';
    for (let band = 0; band < 3; band += 1) {
      // The Wind Gap-to-Hollow stretch (y = 20, x < 16) keeps no ordinary door: its one
      // crossing is the cliff gap below, so the rope stays the only way across it.
      if (by === REGION_H * 2 && band === 0) continue;
      cutDoors(by, 'y', band * REGION_W + 1, (band + 1) * REGION_W - 1);
    }
  }

  // The cliff gap: the door on the border between Wind Gap (region 5) and the Cursed
  // Hollow (region 6) is a sheer drop, not a path. Find the door on y = 20 with x < 16.
  let gapDoor = null;
  for (const d of doors) {
    if (d.y === REGION_H * 2 && d.x < REGION_W) { gapDoor = d; break; }
  }
  if (gapDoor === null) {
    // No door fell on that stretch: cut one there and mark it the gap.
    const x = 4 + rollInt(random, 8);
    grid[REGION_H * 2][x] = '.';
    gapDoor = { x, y: REGION_H * 2 };
    doors.push(gapDoor);
  }
  grid[gapDoor.y][gapDoor.x] = 'v';

  // Region flavour on the floor: pines low down, scree in region 2, ice in region 3,
  // snow high up. Obstacles never land on a door.
  const taken = new Set(doorTiles);
  taken.add(`${gapDoor.x},${gapDoor.y}`);
  function scatter(index, glyph, count, blocks) {
    const r = regionInner(index);
    let placed = 0;
    for (let tries = 0; tries < count * 12 && placed < count; tries += 1) {
      const x = r.x0 + rollInt(random, r.x1 - r.x0 + 1);
      const y = r.y0 + rollInt(random, r.y1 - r.y0 + 1);
      const key = `${x},${y}`;
      if (grid[y][x] === '.' && !taken.has(key)) {
        grid[y][x] = glyph;
        if (blocks) taken.add(key);
        placed += 1;
      }
    }
  }
  scatter(0, 't', 6, true);
  scatter(1, 't', 5, true);
  scatter(2, ',', 14, false);
  scatter(2, '^', 5, true);
  scatter(3, '~', 16, false);
  scatter(3, '^', 4, true);
  scatter(4, '^', 6, true);
  scatter(5, '^', 5, true);
  scatter(6, '^', 6, true);
  scatter(7, '*', 14, false);
  scatter(7, '^', 4, true);
  scatter(8, '^', 8, true);
  scatter(8, '*', 10, false);

  // Fixed points: the trailhead, the cairn that tells the truth, the old shrine.
  const trailhead = freeTile(random, grid, taken, 0);
  grid[trailhead.y][trailhead.x] = 'T';
  const cairn = freeTile(random, grid, taken, 1);
  const shrine = freeTile(random, grid, taken, 4);
  grid[shrine.y][shrine.x] = 'A';

  // Gear, one piece per region on the way up: crampons, rope, lantern, cloak.
  const gearSpots = [
    { kind: 'crampons', ...freeTile(random, grid, taken, 1) },
    { kind: 'rope', ...freeTile(random, grid, taken, 3) },
    { kind: 'lantern', ...freeTile(random, grid, taken, 4) },
    { kind: 'cloak', ...freeTile(random, grid, taken, 5) },
  ];

  // The quest's key item, and the relic's altar at the Summit.
  const keySpot = freeTile(random, grid, taken, keyRegion);
  const altar = questType === 'relic' ? freeTile(random, grid, taken, 8) : null;
  if (altar !== null) grid[altar.y][altar.x] = 'A';

  // Herbs and throwing stones, scattered where a careful climber looks.
  const herbs = [];
  for (let i = 0; i < 4; i += 1) herbs.push(freeTile(random, grid, taken, rollPick(random, [0, 1, 2, 4, 5])));
  const stones = [];
  for (let i = 0; i < 5; i += 1) stones.push(freeTile(random, grid, taken, rollPick(random, [0, 1, 2, 3, 4, 5, 6])));

  // Creatures: wolves and goats through the middle regions, the Beast at the Summit
  // when the seed's quest is to drive it out.
  const enemySpawns = [];
  function spawnEnemy(kind, regionIndex) {
    const spot = freeTile(random, grid, taken, regionIndex);
    enemySpawns.push({ kind, ...spot });
  }
  spawnEnemy('wolf', 2);
  spawnEnemy('wolf', 2);
  spawnEnemy('goat', 4);
  spawnEnemy('goat', 4);
  spawnEnemy('wolf', 5);
  spawnEnemy('wolf', 5);
  spawnEnemy('goat', 6);
  spawnEnemy('wolf', 6);
  spawnEnemy('goat', 7);
  spawnEnemy('goat', 7);
  if (questType === 'beast') spawnEnemy('beast', 8);
  else { spawnEnemy('wolf', 8); spawnEnemy('wolf', 8); }

  return {
    seed, grid, doors, gapDoor, questType, quest, keyRegion, keySpot, altar,
    trailhead, cairn, shrine, gearSpots, herbs, stones, enemySpawns, clueText, rumors,
  };
}
