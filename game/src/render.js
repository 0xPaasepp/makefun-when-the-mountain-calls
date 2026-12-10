// Drawing only: the world's state and the current screen in, pixels out. The 1280x720
// playfield is scaled to fit the window and centred, the margin filled with the backdrop
// colour. The pass is drawn as ASCII on a canvas grid; the side panel names the seed, the
// region, the quest, the clue and the gear, so the whole run reads at a glance — even
// shrunk to a contact sheet.
import { COLS, ROWS, CELL_W, CELL_H, MAP_X, MAP_Y, FIELD, FONT, FONT_UI, PALETTE, REGIONS, GEAR } from './config.js';
import { regionOf } from './pass.js';
import { ENEMY } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const PANEL_X = 892;
const PANEL_W = FIELD.width - PANEL_X - 10;
const PANEL_Y = MAP_Y;
const PANEL_H = ROWS * CELL_H;

const TILE_COLOR = {
  '#': PALETTE.wall,
  '.': PALETTE.floor,
  ',': '#7a7468',
  '*': PALETTE.snow,
  '~': PALETTE.ice,
  t: PALETTE.pine,
  '^': PALETTE.rock,
  '%': PALETTE.rubble,
  v: '#4a6a8a',
  T: PALETTE.gold,
  A: PALETTE.shrine,
};

/** Wrap a line to `width` characters, keeping words whole where it fits. */
function wrap(text, width) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    if (line.length > 0 && line.length + 1 + word.length > width) {
      lines.push(line);
      line = word;
    } else {
      line = line.length > 0 ? `${line} ${word}` : word;
    }
  }
  if (line.length > 0) lines.push(line);
  return lines;
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align, font) {
    const key = `${size}|${font ?? FONT}`;
    if (!fonts.has(key)) fonts.set(key, `${size}px ${font ?? FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align ?? 'left';
    context.fillText(value, x, y);
  }

  function drawTile(ch, x, y, color, dim) {
    context.fillStyle = dim ? '#313848' : color;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.font = `bold ${CELL_H - 4}px ${FONT}`;
    context.fillText(ch, MAP_X + x * CELL_W + CELL_W / 2, MAP_Y + y * CELL_H + CELL_H / 2 + 1);
  }

  function drawMap(state, world) {
    context.fillStyle = PALETTE.mapBg;
    context.fillRect(MAP_X - 2, MAP_Y - 2, COLS * CELL_W + 4, ROWS * CELL_H + 4);
    const radius = world.visionRadius();
    const px = state.player.x;
    const py = state.player.y;
    for (let y = 0; y < ROWS; y += 1) {
      for (let x = 0; x < COLS; x += 1) {
        const tile = state.grid[y][x];
        const dist = Math.abs(x - px) + Math.abs(y - py);
        const dim = dist > radius;
        if (tile !== '.') drawTile(tile, x, y, TILE_COLOR[tile] ?? PALETTE.floor, dim);
      }
    }
    // Things lying on the pass.
    for (const g of state.gearSpots) {
      if (g.taken) continue;
      const dim = Math.abs(g.x - px) + Math.abs(g.y - py) > radius;
      drawTile(GEAR[g.kind].glyph, g.x, g.y, PALETTE.gold, dim);
    }
    if (!state.keySpot.taken) {
      const dim = Math.abs(state.keySpot.x - px) + Math.abs(state.keySpot.y - py) > radius;
      drawTile(state.quest.targetGlyph, state.keySpot.x, state.keySpot.y, PALETTE.gold, dim);
    }
    for (const h of state.herbs) {
      if (h.taken) continue;
      const dim = Math.abs(h.x - px) + Math.abs(h.y - py) > radius;
      drawTile('!', h.x, h.y, PALETTE.herb, dim);
    }
    for (const s of state.stones) {
      if (s.taken) continue;
      const dim = Math.abs(s.x - px) + Math.abs(s.y - py) > radius;
      drawTile('o', s.x, s.y, PALETTE.stone, dim);
    }
    drawTile('?', state.cairn.x, state.cairn.y, PALETTE.cairn, Math.abs(state.cairn.x - px) + Math.abs(state.cairn.y - py) > radius);
    // Creatures, then the climber.
    for (const e of state.enemies) {
      if (!e.alive) continue;
      const dim = Math.abs(e.x - px) + Math.abs(e.y - py) > radius;
      drawTile(ENEMY[e.kind].glyph, e.x, e.y, ENEMY[e.kind].color, dim);
    }
    drawTile('@', px, py, PALETTE.player, false);
  }

  function drawTopBar(state) {
    const region = regionOf(state.player.x, state.player.y);
    text('WHEN THE MOUNTAIN CALLS', 10, 26, 22, PALETTE.text, 'left', FONT_UI);
    text(`SEED ${state.seed}`, 560, 26, 18, PALETTE.muted, 'left', FONT_UI);
    text(`REGION ${region + 1}/9 — ${REGIONS[region].name.toUpperCase()}`, 760, 26, 18, PALETTE.text, 'left', FONT_UI);
    if (state.changed) {
      text('THE PASS HAS CHANGED', 1085, 26, 15, PALETTE.banner, 'left', FONT_UI);
    }
  }

  function drawPanel(state, world) {
    context.fillStyle = PALETTE.panel;
    context.fillRect(PANEL_X, PANEL_Y, PANEL_W, PANEL_H);
    context.strokeStyle = PALETTE.panelEdge;
    context.strokeRect(PANEL_X + 0.5, PANEL_Y + 0.5, PANEL_W, PANEL_H);
    context.textBaseline = 'top';
    let y = PANEL_Y + 12;
    const region = regionOf(state.player.x, state.player.y);
    const lineH = 20;

    text(`REGION ${region + 1}/9 — ${REGIONS[region].name}`, PANEL_X + 12, y, 16, PALETTE.text, 'left', FONT_UI);
    y += lineH + 2;
    text(REGIONS[region].note, PANEL_X + 12, y, 13, PALETTE.muted, 'left', FONT_UI);
    y += lineH + 8;

    text('QUEST', PANEL_X + 12, y, 13, PALETTE.banner, 'left', FONT_UI);
    y += lineH;
    const questStatus = state.questStage === 'return'
      ? 'DONE — get back to the trailhead!'
      : state.hasKey ? 'key found — finish it' : 'find the key item';
    for (const ln of wrap(`${state.quest.verb} — ${questStatus}`, 42)) {
      text(ln, PANEL_X + 12, y, 15, PALETTE.text, 'left', FONT_UI);
      y += lineH;
    }
    y += 6;

    text('CLUE', PANEL_X + 12, y, 13, PALETTE.banner, 'left', FONT_UI);
    y += lineH;
    const clueLines = state.clueFound ? wrap(state.clueText, 42) : ['— find the cairn in Region 2,', 'it tells the truth.'];
    for (const ln of clueLines) {
      text(ln, PANEL_X + 12, y, 14, state.clueFound ? PALETTE.gold : PALETTE.muted, 'left', FONT_UI);
      y += lineH;
    }
    y += 6;

    text('GEAR', PANEL_X + 12, y, 13, PALETTE.banner, 'left', FONT_UI);
    y += lineH;
    for (const key of Object.keys(GEAR)) {
      const got = state.gear[key];
      text(`${got ? '✓' : '·'} ${GEAR[key].name}`, PANEL_X + 12, y, 15, got ? PALETTE.text : PALETTE.muted, 'left', FONT_UI);
      y += lineH;
    }
    y += 6;

    const p = state.player;
    const hpFrac = p.hp / p.maxHp;
    text(`HP ${p.hp}/${p.maxHp}`, PANEL_X + 12, y, 15, p.hp <= 6 ? PALETTE.warn : PALETTE.text, 'left', FONT_UI);
    context.fillStyle = '#2a3040';
    context.fillRect(PANEL_X + 110, y + 2, 150, 12);
    context.fillStyle = p.hp <= 6 ? PALETTE.warn : PALETTE.herb;
    context.fillRect(PANEL_X + 110, y + 2, Math.max(0, 150 * hpFrac), 12);
    y += lineH;
    text(`Stones ${p.stones}   ·   Herbs ${p.herbs}   ·   Turns ${state.turns}`, PANEL_X + 12, y, 15, PALETTE.text, 'left', FONT_UI);
    y += lineH + 8;

    // Nearby creatures and what they mean to do — the tactical read.
    const near = state.enemies
      .filter((e) => e.alive)
      .map((e) => ({ e, d: Math.abs(e.x - p.x) + Math.abs(e.y - p.y) }))
      .filter(({ d }) => d <= 8)
      .sort((a, b) => a.d - b.d)
      .slice(0, 3);
    text('NEARBY', PANEL_X + 12, y, 13, PALETTE.banner, 'left', FONT_UI);
    y += lineH;
    if (near.length === 0) {
      text('Nothing stirs close by.', PANEL_X + 12, y, 14, PALETTE.muted, 'left', FONT_UI);
      y += lineH;
    } else {
      for (const { e } of near) {
        for (const ln of wrap(`${ENEMY[e.kind].name} HP ${e.hp} — ${world.enemyIntent(e)}`, 42)) {
          text(ln, PANEL_X + 12, y, 14, PALETTE.text, 'left', FONT_UI);
          y += lineH;
        }
      }
    }
    const adjacent = state.enemies.some((e) => e.alive && Math.abs(e.x - p.x) <= 1 && Math.abs(e.y - p.y) <= 1);
    if (adjacent) {
      y += 2;
      for (const ln of wrap('CHOICE: bump to FIGHT · [T] throw a stone · step back to LURE · [.] rest · [H] herb', 42)) {
        text(ln, PANEL_X + 12, y, 14, PALETTE.banner, 'left', FONT_UI);
        y += lineH;
      }
    }
    y += 6;

    text('LOG', PANEL_X + 12, y, 13, PALETTE.banner, 'left', FONT_UI);
    y += lineH;
    const logLines = state.log.slice(-7);
    for (const entry of logLines) {
      for (const ln of wrap(entry, 42)) {
        // Stop well above the two-line controls footer, so a log line never sits on it.
        if (y > PANEL_Y + PANEL_H - 70) break;
        text(ln, PANEL_X + 12, y, 13, PALETTE.muted, 'left', FONT_UI);
        y += 17;
      }
    }

    text('Move ←↑↓→ / WASD / HJKL · T throw · H herb', PANEL_X + 12, PANEL_Y + PANEL_H - 44, 12, PALETTE.muted, 'left', FONT_UI);
    text('F flare · U horn · . rest · P pause · R new seed', PANEL_X + 12, PANEL_Y + PANEL_H - 26, 12, PALETTE.muted, 'left', FONT_UI);
  }

  function drawCenterPanel(title, lines, prompt, accent) {
    // Centred on the map, not the whole field, so the side panel stays readable beside it.
    const width = 640;
    const height = 150 + lines.length * 30;
    const centreX = MAP_X + (COLS * CELL_W) / 2;
    const x = centreX - width / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = 'rgba(13, 15, 20, 0.92)';
    context.fillRect(x, y, width, height);
    context.strokeStyle = accent ?? PALETTE.panelEdge;
    context.lineWidth = 2;
    context.strokeRect(x, y, width, height);
    context.textBaseline = 'alphabetic';
    text(title, centreX, y + 62, 40, PALETTE.text, 'center', FONT_UI);
    for (let i = 0; i < lines.length; i += 1) {
      text(lines[i], centreX, y + 112 + i * 30, 18, PALETTE.muted, 'center', FONT_UI);
    }
    text(prompt, centreX, y + height - 30, 20, PALETTE.gold, 'center', FONT_UI);
  }

  /** Paint one frame: the map and the panel, then a screen overlay where one belongs. */
  function draw(state, world, screen, best) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawMap(state, world);
    drawTopBar(state);
    drawPanel(state, world);
    if (screen === SCREEN_TITLE) {
      context.fillStyle = 'rgba(13, 15, 20, 0.55)';
      context.fillRect(0, 0, FIELD.width, FIELD.height);
      drawCenterPanel('WHEN THE MOUNTAIN CALLS', [
        'An original ASCII roguelike — nine regions, one climber, one quest.',
        `${state.quest.verb}. The cairn in Region 2 tells the truth;`,
        'the rumours lie. Gear opens the way. The pass changes behind you.',
        'ASCII art drawn in code · no external assets · original work by 2l8',
      ], 'Press Space or click to climb  ·  R for a new seed', PALETTE.gold);
    } else if (screen === SCREEN_PAUSED) {
      drawCenterPanel('Paused', ['The mountain waits.'], 'Press P to climb on');
    } else if (screen === SCREEN_OVER) {
      const outcome = state.outcome ?? { won: false, cause: 'the pass', turns: state.turns, kills: state.kills };
      const gearCount = Object.values(state.gear).filter(Boolean).length;
      drawCenterPanel(
        outcome.won ? 'YOU CAME BACK DOWN' : 'THE MOUNTAIN KEEPS YOU',
        [
          outcome.won
            ? 'Quest done, trailhead reached — the mountain let you go.'
            : `You died — ${outcome.cause}.`,
          `Turns ${outcome.turns} · creatures beaten ${outcome.kills} · regions crossed ${state.visited.size}/9 · gear found ${gearCount}/4`,
          `Quest: ${state.quest.verb} — ${state.questStage === 'return' ? 'done, on the way back' : state.hasKey ? 'key found' : 'unfinished'}`,
          `Seed ${state.seed} · best run: ${best} turns survived`,
          'ASCII art drawn in code · no external assets · original work by 2l8',
        ],
        'Press Space to climb again  ·  R for a new seed',
        outcome.won ? PALETTE.herb : PALETTE.warn,
      );
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
