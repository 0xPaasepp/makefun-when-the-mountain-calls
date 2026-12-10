// Boot and the one loop: one keypress is one turn, so the loop takes at most one queued
// action per frame, steps the world once, and paints. The game moves between four
// screens: title, play, paused and game over.
//
// ?seed=N fixes the pass. ?shot=start|play|return|end (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a
// screenshot. Two random streams keep the pass and the creatures' wandering apart, so a
// seed always builds the same mountain.
import { BEST_KEY } from './config.js';
import { createRandom } from './random.js';
import { createPass } from './pass.js';
import { createWorld, EVENT_OVER, EVENT_WIN } from './world.js';
import { ACTION_CONFIRM, ACTION_NEW_SEED, ACTION_PAUSE, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');

function buildWorld(nextSeed) {
  const pass = createPass(createRandom(nextSeed), nextSeed);
  return createWorld(pass, createRandom(nextSeed + 7919));
}

let world = buildWorld(seed);
const renderer = createRenderer(canvas);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best run then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, world, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();

  // Screen readers (and anyone watching the page's text) hear the screen changes and each hit.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    screen = SCREEN_PLAY;
    announce(`Playing. ${world.state.quest.verb}.`);
  }

  function newSeed() {
    const nextSeed = Math.floor(Math.random() * 4294967296);
    world = buildWorld(nextSeed);
    screen = SCREEN_TITLE;
    announce(`New mountain, seed ${nextSeed}. Press Space to climb.`);
  }

  function endGame() {
    screen = SCREEN_OVER;
    if (world.state.turns > best) {
      best = world.state.turns;
      saveBest(best);
    }
    const outcome = world.state.outcome;
    announce(outcome !== null && outcome.won
      ? `You came back down. ${outcome.turns} turns.`
      : `The mountain keeps you. ${outcome !== null ? outcome.cause : ''} ${world.state.turns} turns.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_NEW_SEED && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) newSeed();
    else if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startGame();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  function step() {
    if (screen !== SCREEN_PLAY) return;
    const action = input.takeTurn();
    if (action === null) return;
    const events = world.step(action);
    if (events & EVENT_OVER) endGame();
    else if (events & EVENT_WIN) endGame();
  }

  function frame() {
    requestAnimationFrame(frame);
    handleActions();
    step();
    renderer.draw(world.state, world, screen, best);
  }

  // Leaving the tab pauses a running game rather than letting creatures close in unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('When the Mountain Calls. Press Space or click to climb.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
