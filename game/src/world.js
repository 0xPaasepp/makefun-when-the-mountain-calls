// The game's rules and state, with no drawing and no browser in it: the adventurer, the
// creatures, the gear that gates danger, the quest, and the pass that changes on the way
// back. One call to step() is one keyboard turn: the player acts, then every creature
// acts once. Deterministic: every roll comes from the seeded random the world was built
// with. step() returns what happened as bit flags, so the caller can react without the
// world knowing about screens or sound.
import { COLS, ROWS, ENEMY, PLAYER, GEAR } from './config.js';
import { regionOf } from './pass.js';

export const EVENT_PICKUP = 1;
export const EVENT_HIT = 2;
export const EVENT_KILL = 4;
export const EVENT_QUEST = 8;
export const EVENT_CHANGED = 16;
export const EVENT_CLUE = 32;
export const EVENT_OVER = 64;
export const EVENT_WIN = 128;

const BLOCKS = new Set(['#', 't', '^', '%']);
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/** Breadth-first path from (x0,y0) to (x1,y1) over walkable tiles; the first step, or null. */
export function nextStep(grid, x0, y0, x1, y1, canCrossGap) {
  if (x0 === x1 && y0 === y1) return null;
  const key = (x, y) => y * COLS + x;
  const prev = new Map();
  const queue = [[x0, y0]];
  prev.set(key(x0, y0), null);
  while (queue.length > 0) {
    const [cx, cy] = queue.shift();
    for (const [dx, dy] of DIRS) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS) continue;
      if (prev.has(key(nx, ny))) continue;
      if (!walkable(grid, nx, ny, canCrossGap)) continue;
      prev.set(key(nx, ny), [cx, cy]);
      if (nx === x1 && ny === y1) {
        let step = [nx, ny];
        let at = prev.get(key(nx, ny));
        while (at !== null && !(at[0] === x0 && at[1] === y0)) {
          step = at;
          at = prev.get(key(at[0], at[1]));
        }
        return step;
      }
      queue.push([nx, ny]);
    }
  }
  return null;
}

/** BFS distance between two tiles over walkable tiles; Infinity when unreachable. */
export function bfsDistance(grid, x0, y0, x1, y1, canCrossGap) {
  if (x0 === x1 && y0 === y1) return 0;
  const seen = new Set([y0 * COLS + x0]);
  let frontier = [[x0, y0]];
  let dist = 0;
  while (frontier.length > 0) {
    dist += 1;
    const next = [];
    for (const [cx, cy] of frontier) {
      for (const [dx, dy] of DIRS) {
        const nx = cx + dx;
        const ny = cy + dy;
        if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS) continue;
        if (seen.has(ny * COLS + nx)) continue;
        if (!walkable(grid, nx, ny, canCrossGap)) continue;
        if (nx === x1 && ny === y1) return dist;
        seen.add(ny * COLS + nx);
        next.push([nx, ny]);
      }
    }
    frontier = next;
  }
  return Infinity;
}

export function walkable(grid, x, y, canCrossGap) {
  const tile = grid[y][x];
  if (BLOCKS.has(tile)) return false;
  if (tile === 'v') return canCrossGap;
  return true;
}

export function createWorld(pass, random) {
  const grid = pass.grid.map((row) => row.slice());
  const gear = { crampons: false, rope: false, lantern: false, cloak: false };
  const state = {
    seed: pass.seed,
    grid,
    player: {
      x: pass.trailhead.x, y: pass.trailhead.y,
      hp: PLAYER.hp, maxHp: PLAYER.hp, stones: PLAYER.stones, herbs: PLAYER.herbs,
    },
    gear,
    questType: pass.questType,
    quest: pass.quest,
    keyRegion: pass.keyRegion,
    clueText: pass.clueText,
    clueFound: false,
    hasKey: false,
    questStage: 'seek',
    changed: false,
    stormTurns: 0,
    turns: 0,
    kills: 0,
    visited: new Set([0]),
    log: [],
    enemies: pass.enemySpawns.map((s) => ({
      kind: s.kind, x: s.x, y: s.y, spawnX: s.x, spawnY: s.y,
      hp: ENEMY[s.kind].hp, alerted: false, flee: 0, alive: true,
    })),
    gearSpots: pass.gearSpots.map((s) => ({ ...s, taken: false })),
    keySpot: { ...pass.keySpot, taken: false },
    herbs: pass.herbs.map((s) => ({ ...s, taken: false })),
    stones: pass.stones.map((s) => ({ ...s, taken: false })),
    cairn: pass.cairn,
    shrine: pass.shrine,
    trailhead: pass.trailhead,
    gapDoor: pass.gapDoor,
    doors: pass.doors,
    rumors: pass.rumors,
    outcome: null,
    over: false,
    won: false,
  };

  function say(text) {
    state.log.push(text);
    if (state.log.length > 40) state.log.shift();
  }

  function enemyAt(x, y) {
    for (const e of state.enemies) if (e.alive && e.x === x && e.y === y) return e;
    return null;
  }

  function regionName(index) {
    const names = ['Pinefoot', 'Goat Trail', 'Scree Field', 'Icefall', 'Old Shrine', 'Wind Gap', 'Cursed Hollow', 'The Long Stair', 'The Summit'];
    return names[index];
  }

  function visionRadius() {
    if (!state.gear.lantern && regionOf(state.player.x, state.player.y) === 6) return 3;
    if (state.stormTurns > 0) return 6;
    return 14;
  }

  /** What a creature means to do, for the HUD: a telegraph the player can play around. */
  function enemyIntent(e) {
    const dx = Math.abs(e.x - state.player.x);
    const dy = Math.abs(e.y - state.player.y);
    if (e.flee > 0) return 'flees from the flare';
    if (dx <= 1 && dy <= 1) return 'will strike!';
    if (e.kind === 'goat' && (dx === 0 || dy === 0)) return 'will charge!';
    if (e.kind === 'beast') return 'blocks the Summit';
    const d = bfsDistance(grid, e.x, e.y, state.player.x, state.player.y, false);
    if (d <= ENEMY[e.kind].sight) return 'closes in…';
    return 'stalks the pass';
  }

  /** The avalanche: the pass changes behind the climber, and the way back is not the way up. */
  function changePass() {
    state.changed = true;
    state.stormTurns = 40;
    // Three doors collapse into rubble — never the cliff gap, never a door the climber stands on.
    const candidates = state.doors.filter((d) => !(d.x === state.gapDoor.x && d.y === state.gapDoor.y));
    for (let i = candidates.length - 1; i > 0; i -= 1) {
      const j = Math.floor(random() * (i + 1));
      [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
    }
    const blocked = candidates.slice(0, 3);
    for (const d of blocked) grid[d.y][d.x] = '%';
    // One new shortcut is torn open through a border wall.
    const borders = [];
    for (let y = 1; y < ROWS - 1; y += 1) {
      for (const bx of [16, 32]) if (grid[y][bx] === '#') borders.push({ x: bx, y });
    }
    for (let x = 1; x < COLS - 1; x += 1) {
      for (const by of [10, 20]) if (grid[by][x] === '#') borders.push({ x, y: by });
    }
    if (borders.length > 0) {
      const cut = borders[Math.floor(random() * borders.length)];
      grid[cut.y][cut.x] = '.';
    }
    // Wraiths rise in the regions already crossed.
    const visited = [...state.visited].filter((r) => r !== regionOf(state.player.x, state.player.y));
    for (let i = 0; i < 4 && visited.length > 0; i += 1) {
      const region = visited[Math.floor(random() * visited.length)];
      const x0 = (region % 3) * 16 + 1;
      const y0 = Math.floor(region / 3) * 10 + 1;
      for (let tries = 0; tries < 30; tries += 1) {
        const x = x0 + Math.floor(random() * 14);
        const y = y0 + Math.floor(random() * 8);
        if (grid[y][x] === '.' && enemyAt(x, y) === null && !(x === state.player.x && y === state.player.y)) {
          state.enemies.push({ kind: 'wraith', x, y, hp: ENEMY.wraith.hp, alerted: true, flee: 0, alive: true });
          break;
        }
      }
    }
    say('THE MOUNTAIN ANSWERS — an avalanche! Doors collapse, a new scar opens, wraiths rise.');
  }

  function completeQuest() {
    state.questStage = 'return';
    changePass();
  }

  function die(cause) {
    state.over = true;
    state.won = false;
    state.outcome = { won: false, cause, turns: state.turns, kills: state.kills };
    say(`You died — ${cause}.`);
  }

  function winRun() {
    state.over = true;
    state.won = true;
    state.outcome = { won: true, cause: 'returned to the trailhead', turns: state.turns, kills: state.kills };
    say('You made it back down. The mountain lets you go.');
  }

  function checkTileEvents() {
    let events = 0;
    const p = state.player;
    const tile = grid[p.y][p.x];
    // Pickups.
    for (const g of state.gearSpots) {
      if (!g.taken && g.x === p.x && g.y === p.y) {
        g.taken = true;
        state.gear[g.kind] = true;
        say(`Found ${GEAR[g.kind].name} — ${GEAR[g.kind].text}.`);
        events |= EVENT_PICKUP;
      }
    }
    for (const h of state.herbs) {
      if (!h.taken && h.x === p.x && h.y === p.y) {
        h.taken = true;
        p.herbs += 1;
        say('Picked mountain herbs (+1 herb, press H to use).');
        events |= EVENT_PICKUP;
      }
    }
    for (const s of state.stones) {
      if (!s.taken && s.x === p.x && s.y === p.y) {
        s.taken = true;
        p.stones += 1;
        say('Pocketed a throwing stone (+1 stone, press T to throw).');
        events |= EVENT_PICKUP;
      }
    }
    if (!state.keySpot.taken && state.keySpot.x === p.x && state.keySpot.y === p.y) {
      state.keySpot.taken = true;
      state.hasKey = true;
      events |= EVENT_PICKUP;
      if (state.questType === 'relic') {
        say('You lift the Sunken Bell from its altar. It is heavier than grief.');
        completeQuest();
        events |= EVENT_QUEST | EVENT_CHANGED;
      } else if (state.questType === 'curse') {
        say('You take the Broken Sigil. It is cold as a held breath — carry it to the Old Shrine.');
      } else {
        say('You take the Hunting Horn. Its note will drive the Beast from the pass.');
      }
    }
    // The cairn tells the truth, once.
    if (!state.clueFound && state.cairn.x === p.x && state.cairn.y === p.y) {
      state.clueFound = true;
      say(state.clueText);
      events |= EVENT_CLUE;
    }
    // The shrine breaks the curse when the sigil is carried to it.
    if (state.questType === 'curse' && state.hasKey && state.questStage === 'seek'
      && state.shrine.x === p.x && state.shrine.y === p.y) {
      say('You set the Sigil on the shrine. The curse lifts like fog off the pass.');
      completeQuest();
      events |= EVENT_QUEST | EVENT_CHANGED;
    }
    // The trailhead ends the run once the quest is done.
    if (state.questStage === 'return' && state.trailhead.x === p.x && state.trailhead.y === p.y) {
      winRun();
      events |= EVENT_WIN | EVENT_OVER;
    }
    // Ice cuts a climber without crampons; the blizzard claws without a cloak.
    if (tile === '~' && !state.gear.crampons) {
      p.hp -= 1;
      say('The ice bites through your boots (-1 HP). Crampons would grip here.');
      events |= EVENT_HIT;
    }
    if (regionOf(p.x, p.y) === 7 && !state.gear.cloak) {
      p.hp -= 1;
      say('The blizzard on the Long Stair claws at you (-1 HP). A warm cloak would hold it off.');
      events |= EVENT_HIT;
    }
    if (p.hp <= 0 && !state.over) {
      die(tile === '~' ? 'the ice of the Icefall' : 'the blizzard on the Long Stair');
      events |= EVENT_OVER;
    }
    return events;
  }

  function enemiesAct() {
    let events = 0;
    const p = state.player;
    for (const e of state.enemies) {
      if (!e.alive || state.over) continue;
      // The Beast lairs at the Summit and does not roam the pass: it only hunts a
      // climber who enters region 9, and drifts back to its lair when the climber
      // leaves. Without this, it would hunt the hornless climber down anywhere —
      // a death sentence before the quest can even be attempted.
      if (e.kind === 'beast' && regionOf(p.x, p.y) !== 8) {
        if (e.x !== e.spawnX || e.y !== e.spawnY) {
          const home = nextStep(grid, e.x, e.y, e.spawnX, e.spawnY, false);
          if (home !== null && enemyAt(home[0], home[1]) === null) {
            e.x = home[0];
            e.y = home[1];
          }
        }
        continue;
      }
      const dist = bfsDistance(grid, e.x, e.y, p.x, p.y, false);
      if (e.flee > 0) {
        e.flee -= 1;
        // Flee: step to the neighbouring tile farthest from the climber.
        let best = null;
        let bestD = -1;
        for (const [dx, dy] of DIRS) {
          const nx = e.x + dx;
          const ny = e.y + dy;
          if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS) continue;
          if (!walkable(grid, nx, ny, false) || enemyAt(nx, ny) !== null) continue;
          const d = Math.abs(nx - p.x) + Math.abs(ny - p.y);
          if (d > bestD) { bestD = d; best = [nx, ny]; }
        }
        if (best !== null) { e.x = best[0]; e.y = best[1]; }
        continue;
      }
      if (dist <= 1) {
        p.hp -= ENEMY[e.kind].damage;
        say(`${ENEMY[e.kind].name} strikes you (-${ENEMY[e.kind].damage} HP).`);
        events |= EVENT_HIT;
        if (p.hp <= 0) {
          // "The Beast of the Pass" already carries its article; strip it before adding one.
          const name = ENEMY[e.kind].name.toLowerCase().replace(/^the /, '');
          die(`the ${name}`);
          events |= EVENT_OVER;
          break;
        }
        continue;
      }
      if (dist <= ENEMY[e.kind].sight) {
        const step = nextStep(grid, e.x, e.y, p.x, p.y, false);
        if (step !== null && enemyAt(step[0], step[1]) === null) {
          e.x = step[0];
          e.y = step[1];
        }
      } else if (random() < 0.3) {
        // Unalerted creatures wander the pass.
        const [dx, dy] = DIRS[Math.floor(random() * DIRS.length)];
        const nx = e.x + dx;
        const ny = e.y + dy;
        if (nx >= 0 && ny >= 0 && nx < COLS && ny < ROWS && walkable(grid, nx, ny, false) && enemyAt(nx, ny) === null) {
          e.x = nx;
          e.y = ny;
        }
      }
    }
    return events;
  }

  function attack(enemy) {
    let events = 0;
    enemy.hp -= PLAYER.damage;
    say(`You strike the ${ENEMY[enemy.kind].name} (-${PLAYER.damage}).`);
    if (enemy.hp <= 0) {
      enemy.alive = false;
      state.kills += 1;
      say(`The ${ENEMY[enemy.kind].name} falls.`);
      events |= EVENT_KILL;
    } else {
      enemy.alerted = true;
    }
    return events;
  }

  /**
   * One turn. `action` is { type: 'move', dx, dy }, { type: 'wait' },
   * { type: 'throw', dx, dy }, { type: 'herb' }, { type: 'flare' } or
   * { type: 'horn' }. A move into a creature attacks it instead of stepping.
   */
  function step(action) {
    if (state.over) return 0;
    let events = 0;
    const p = state.player;
    state.turns += 1;
    if (state.stormTurns > 0) state.stormTurns -= 1;

    if (action.type === 'move') {
      const nx = p.x + action.dx;
      const ny = p.y + action.dy;
      if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS) {
        say('Rock. The mountain does not move.');
      } else {
        const foe = enemyAt(nx, ny);
        if (foe !== null) {
          events |= attack(foe);
        } else if (!walkable(grid, nx, ny, state.gear.rope)) {
          const tile = grid[ny][nx];
          if (tile === 'v') say('A sheer drop. You need a rope to cross the cliff gap.');
          else if (tile === '%') say('Rubble from the avalanche blocks the way.');
          else say('Rock. The mountain does not move.');
        } else {
          p.x = nx;
          p.y = ny;
          const region = regionOf(nx, ny);
          if (!state.visited.has(region)) {
            state.visited.add(region);
            say(`Region ${region + 1} — ${regionName(region)}.`);
          }
          events |= checkTileEvents();
        }
      }
    } else if (action.type === 'wait') {
      p.hp = Math.min(p.maxHp, p.hp + 2);
      say('You catch your breath (+2 HP). The pass does not wait.');
    } else if (action.type === 'throw') {
      if (p.stones <= 0) {
        say('No stones left to throw.');
      } else {
        p.stones -= 1;
        let hit = null;
        let hx = p.x;
        let hy = p.y;
        for (let i = 0; i < 5; i += 1) {
          hx += action.dx;
          hy += action.dy;
          if (hx < 0 || hy < 0 || hx >= COLS || hy >= ROWS) break;
          if (!walkable(grid, hx, hy, true)) break;
          const foe = enemyAt(hx, hy);
          if (foe !== null) { hit = foe; break; }
        }
        if (hit !== null) {
          hit.hp -= 1;
          hit.alerted = true;
          say(`Your stone clips the ${ENEMY[hit.kind].name} (-1). It turns toward you.`);
          if (hit.hp <= 0) {
            hit.alive = false;
            state.kills += 1;
            say(`The ${ENEMY[hit.kind].name} falls.`);
            events |= EVENT_KILL;
          }
        } else {
          say('The stone skitters into the dark. Nothing stirs.');
        }
      }
    } else if (action.type === 'herb') {
      if (p.herbs <= 0) {
        say('No herbs left.');
      } else if (p.hp >= p.maxHp) {
        say('You are already hale — save the herbs.');
      } else {
        p.herbs -= 1;
        p.hp = Math.min(p.maxHp, p.hp + 6);
        say('You chew mountain herbs (+6 HP).');
        events |= EVENT_PICKUP;
      }
    } else if (action.type === 'flare') {
      if (!state.gear.lantern) {
        say('No lantern to flare with.');
      } else {
        // The Beast does not flinch at light: it is the mountain's own, and a lantern
        // is nothing to it. Scaring it off would also make the horn's work impossible.
        let scared = 0;
        for (const e of state.enemies) {
          if (e.alive && e.kind !== 'beast' && Math.abs(e.x - p.x) <= 2 && Math.abs(e.y - p.y) <= 2) {
            e.flee = 2;
            scared += 1;
          }
        }
        say(scared > 0 ? 'You flare the lantern — the creatures flinch back!' : 'You flare the lantern. Nothing near enough to scare.');
      }
    } else if (action.type === 'horn') {
      const beast = state.enemies.find((e) => e.alive && e.kind === 'beast');
      // In earshot is three tiles: the horn is a sound, not a handshake, and the
      // Beast hits for five — sounding it from arm's length would be suicide.
      const near = beast !== null && Math.abs(beast.x - p.x) <= 3 && Math.abs(beast.y - p.y) <= 3;
      if (state.questType !== 'beast' || !state.hasKey) {
        say('You have no horn to sound.');
      } else if (!near) {
        say('The Beast is not near enough to hear the horn. Climb to the Summit.');
      } else {
        beast.alive = false;
        state.kills += 1;
        say('You sound the Hunting Horn. The Beast turns, and is gone down the far slope.');
        completeQuest();
        events |= EVENT_QUEST | EVENT_CHANGED;
      }
    }

    if (!state.over) events |= enemiesAct();
    return events;
  }

  function reset() {
    // A fresh world from the same pass. The grid is refilled in place: every rule
    // closes over this one array, so swapping it would leave a stale, avalanche-scarred
    // map behind after a restart. The fresh state's log already carries the opening lines.
    const fresh = createWorld(pass, random);
    const freshState = fresh.state;
    for (let y = 0; y < ROWS; y += 1) {
      for (let x = 0; x < COLS; x += 1) grid[y][x] = freshState.grid[y][x];
    }
    for (const key of Object.keys(state)) {
      if (key === 'grid') continue;
      state[key] = freshState[key];
    }
  }

  // The opening log: the quest, the rumours, and the call itself.
  say(`Seed ${pass.seed} — ${state.quest.verb}.`);
  say(pass.rumors[0]);
  say(pass.rumors[1]);
  say('The mountain calls. Climb, then come back down.');

  return { state, step, reset, enemyIntent, visionRadius, regionName, enemyAt };
}
