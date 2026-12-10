// The screenshot scenes behind ?shot=start|play|return|end. Each one plays the real rules
// forward from a fresh world, steered by an autopilot that walks the pass with breadth-first
// paths, picks up the gear the gates demand, and finishes the seed's quest — so every frame
// is what a real run looks like, and the same seed always gives the same frame.
//
// start: the title over a fresh pass. play: the first ordinary encounter, stopped adjacent
// to a creature with the choice on screen. return: the quest done and the changed pass on
// the way back. end: the run's outcome, won or lost, on the trailhead road home.
import { EVENT_OVER, EVENT_WIN, nextStep, bfsDistance } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const MAX_TURNS = 1200;

/** The waypoints of a full run, in order: the cairn that tells the truth, the gear the gates demand, the quest's key item, then home. */
function waypoints(state) {
  const list = [];
  if (!state.clueFound) list.push({ x: state.cairn.x, y: state.cairn.y, kind: 'cairn' });
  for (const kind of ['crampons', 'rope', 'lantern', 'cloak']) {
    const spot = state.gearSpots.find((g) => g.kind === kind && !g.taken);
    if (spot !== undefined) list.push({ x: spot.x, y: spot.y, kind: 'gear' });
  }
  if (!state.keySpot.taken) list.push({ x: state.keySpot.x, y: state.keySpot.y, kind: 'key' });
  if (state.questType === 'curse' && state.hasKey && state.questStage === 'seek') {
    list.push({ x: state.shrine.x, y: state.shrine.y, kind: 'shrine' });
  }
  if (state.questType === 'beast' && state.hasKey && state.questStage === 'seek') {
    const beast = state.enemies.find((e) => e.alive && e.kind === 'beast');
    if (beast !== undefined) list.push({ x: beast.x, y: beast.y, kind: 'beast' });
  }
  list.push({ x: state.trailhead.x, y: state.trailhead.y, kind: 'home' });
  return list;
}

/** Living creatures sorted by path length from the climber. */
function enemiesByDistance(world) {
  const state = world.state;
  const p = state.player;
  return state.enemies
    .filter((e) => e.alive)
    .map((e) => ({ e, d: bfsDistance(state.grid, p.x, p.y, e.x, e.y, state.gear.rope) }))
    .sort((a, b) => a.d - b.d);
}

/** A step that puts the most distance between the climber and every creature. */
function retreatStep(world) {
  const state = world.state;
  const p = state.player;
  let best = null;
  let bestScore = -1;
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  for (const [dx, dy] of dirs) {
    const nx = p.x + dx;
    const ny = p.y + dy;
    if (nx < 0 || ny < 0 || nx >= 48 || ny >= 30) continue;
    const tile = state.grid[ny][nx];
    if (tile === '#' || tile === 't' || tile === '^' || tile === '%') continue;
    if (tile === 'v' && !state.gear.rope) continue;
    if (state.enemies.some((e) => e.alive && e.x === nx && e.y === ny)) continue;
    let score = 0;
    for (const e of state.enemies) {
      if (!e.alive) continue;
      score += Math.abs(nx - e.x) + Math.abs(ny - e.y);
    }
    if (score > bestScore) { bestScore = score; best = { type: 'move', dx, dy }; }
  }
  return best;
}

/**
 * One autopilot turn: heal when hurt, flare or step back when outnumbered, throw a stone
 * at a creature in a straight line, rest where nothing is close — then walk the
 * breadth-first path to the next waypoint. It plays the way a careful climber would.
 */
function autoTurn(world) {
  const state = world.state;
  const p = state.player;
  const near = enemiesByDistance(world);
  const adjacent = near.filter(({ d }) => d <= 1);
  if (p.hp <= 8 && p.herbs > 0) return { type: 'herb' };
  // The Beast is never a fistfight: with the horn in hand and the Beast in earshot,
  // sound it before any other thought — bumping it is how climbers die.
  const beast = state.questType === 'beast'
    ? state.enemies.find((e) => e.alive && e.kind === 'beast')
    : undefined;
  const beastDist = beast !== undefined
    ? bfsDistance(state.grid, p.x, p.y, beast.x, beast.y, state.gear.rope)
    : Infinity;
  if (state.questType === 'beast' && state.hasKey && state.questStage === 'seek'
    && beast !== undefined && Math.abs(beast.x - p.x) <= 3 && Math.abs(beast.y - p.y) <= 3) {
    return { type: 'horn' };
  }
  // Two creatures closing in (one beside you, one a step behind it): flare first.
  // So does one creature hunting you while you are badly hurt: the flare buys two
  // free steps, and a lone wraith on the return leg is exactly when that matters —
  // retreating from it forever is how a run stalls at 4 HP. Only when badly hurt,
  // though: at full health the flare just scares the pack off and back, and the
  // climber stands there flaring forever instead of fighting through.
  const closingIn = near.filter(({ d }) => d <= 2);
  if (state.gear.lantern
    && (closingIn.length >= 2 || (near.length > 0 && near[0].d <= 3 && p.hp <= 6))) {
    return { type: 'flare' };
  }
  // Two beside you and no flare: break contact instead of trading blows two-to-one.
  if (adjacent.length >= 2) {
    const back = retreatStep(world);
    if (back !== null) return back;
  }
  // One creature beside you is a fight: bump the weakest one, unless you are nearly
  // dead and cannot finish it — then step back to mend. Finishing a wounded creature
  // always comes first, whatever your own health: a dead goat hits no one. A wolf
  // takes two hits to kill and deals two a turn, so even at 5 HP the fight is worth
  // taking; retreating from every wolf at low health is how runs stall forever.
  if (adjacent.length > 0) {
    const weakest = [...adjacent].sort((a, b) => a.e.hp - b.e.hp)[0];
    if (p.hp > 4 || weakest.e.hp <= 4) {
      return { type: 'move', dx: weakest.e.x - p.x, dy: weakest.e.y - p.y };
    }
    const back = retreatStep(world);
    if (back !== null) return back;
  }
  // Nearly dead with no herbs and nobody beside you: back off and rest until you
  // can fight again — never walk back into the same fight at 5 HP. Except on the
  // final approach to the Beast with the horn in hand: the horn ends that fight in
  // one note, so closing in beats mending — but only once the Beast is close. From
  // far away, mending first is still the play, or the walk itself kills you.
  const targets = waypoints(state);
  const huntingBeast = targets.length > 0 && targets[0].kind === 'beast' && beastDist <= 5;
  if (p.hp <= 6 && p.herbs === 0 && !huntingBeast) {
    if (near.length > 0 && near[0].d <= 5) {
      const back = retreatStep(world);
      if (back !== null) return back;
    }
    return { type: 'wait' };
  }
  // A creature in a straight line, a few tiles off: throw a stone to pull it alone.
  if (p.stones > 0) {
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      for (let i = 2; i <= 5; i += 1) {
        const hx = p.x + dx * i;
        const hy = p.y + dy * i;
        if (hx < 0 || hy < 0 || hx >= 48 || hy >= 30) break;
        const tile = state.grid[hy][hx];
        if (tile === '#' || tile === 't' || tile === '^' || tile === '%') break;
        const foe = state.enemies.find((e) => e.alive && e.x === hx && e.y === hy);
        if (foe !== undefined) return { type: 'throw', dx, dy };
      }
    }
  }
  // Nothing close and hurt: rest a turn to mend.
  if (p.hp < p.maxHp && (near.length === 0 || near[0].d > 4)) return { type: 'wait' };
  const target = targets[0];
  if (target === undefined) return { type: 'wait' };
  if (target.kind === 'beast') {
    const beast = state.enemies.find((e) => e.alive && e.kind === 'beast');
    if (beast !== undefined && Math.abs(beast.x - p.x) <= 3 && Math.abs(beast.y - p.y) <= 3) {
      return { type: 'horn' };
    }
  }
  if (p.x === target.x && p.y === target.y) return { type: 'wait' };
  const step = nextStep(state.grid, p.x, p.y, target.x, target.y, state.gear.rope);
  if (step === null) return { type: 'wait' };
  return { type: 'move', dx: step[0] - p.x, dy: step[1] - p.y };
}

/** The nearest living creature by path length, for the encounter scene. */
function nearestEnemy(world) {
  const state = world.state;
  let best = null;
  let bestD = Infinity;
  for (const e of state.enemies) {
    if (!e.alive) continue;
    const d = bfsDistance(state.grid, state.player.x, state.player.y, e.x, e.y, state.gear.rope);
    if (d < bestD) { bestD = d; best = e; }
  }
  return best === null ? null : { enemy: best, dist: bestD };
}

/** One autopilot turn toward the nearest creature, stopping adjacent to it. */
function encounterTurn(world) {
  const state = world.state;
  const p = state.player;
  const found = nearestEnemy(world);
  if (found === null) return { type: 'wait' };
  if (found.dist <= 1) return { type: 'wait' };
  const step = nextStep(state.grid, p.x, p.y, found.enemy.x, found.enemy.y, state.gear.rope);
  if (step === null) return { type: 'wait' };
  return { type: 'move', dx: step[0] - p.x, dy: step[1] - p.y };
}

/**
 * Set `world` to the named scene (start, play, return or end; any other name is start)
 * and return the screen to draw over it and the best run to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'return' && name !== 'end') {
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'play') {
    for (let turn = 0; turn < 600; turn += 1) {
      const found = nearestEnemy(world);
      if (found !== null && found.dist <= 1) break;
      if (world.step(encounterTurn(world)) & EVENT_OVER) break;
    }
    return { screen: world.state.over ? SCREEN_OVER : SCREEN_PLAY, best: world.state.turns };
  }
  // return and end both play the whole quest through; return stops a few turns into
  // the changed pass, end plays on until the run reports its outcome.
  let changedTurns = 0;
  for (let turn = 0; turn < MAX_TURNS; turn += 1) {
    const events = world.step(autoTurn(world));
    if (events & EVENT_OVER) break;
    if (world.state.changed) changedTurns += 1;
    if (name === 'return' && changedTurns >= 8) break;
    if (world.state.questStage === 'return' && (events & EVENT_WIN)) break;
  }
  if (name === 'return') return { screen: world.state.over ? SCREEN_OVER : SCREEN_PLAY, best: world.state.turns };
  return { screen: SCREEN_OVER, best: world.state.turns };
}
