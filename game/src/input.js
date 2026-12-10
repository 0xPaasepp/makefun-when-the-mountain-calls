// Keyboard and pointer input. This is a turn-based roguelike: one keypress is one
// turn, so presses are queued and taken one at a time by the loop. Movement keys may
// repeat while held (walk by holding); one-shot actions (throw, herb, flare, horn,
// rest) fire once per press. Confirm, pause and new-seed are queued as bit flags and
// taken once, so a press between two frames is never lost and never counted twice.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_NEW_SEED = 4;

const MOVES = {
  ArrowLeft: [-1, 0], KeyA: [-1, 0], KeyH: [-1, 0],
  ArrowRight: [1, 0], KeyD: [1, 0], KeyL: [1, 0],
  ArrowUp: [0, -1], KeyW: [0, -1], KeyK: [0, -1],
  ArrowDown: [0, 1], KeyS: [0, 1], KeyJ: [0, 1],
};
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);

export function createInput(target) {
  const queue = [];
  let actions = 0;
  let lastDir = [1, 0];

  function queueAction(action) {
    if (queue.length < 8) queue.push(action);
  }

  window.addEventListener('keydown', (event) => {
    const move = MOVES[event.code];
    if (move !== undefined) {
      lastDir = move;
      queueAction({ type: 'move', dx: move[0], dy: move[1] });
    } else if (event.code === 'KeyT') {
      if (!event.repeat) queueAction({ type: 'throw', dx: lastDir[0], dy: lastDir[1] });
    } else if (event.code === 'KeyH') {
      if (!event.repeat) queueAction({ type: 'herb' });
    } else if (event.code === 'KeyF') {
      if (!event.repeat) queueAction({ type: 'flare' });
    } else if (event.code === 'KeyU') {
      if (!event.repeat) queueAction({ type: 'horn' });
    } else if (event.code === 'Period') {
      if (!event.repeat) queueAction({ type: 'wait' });
    } else if (event.code === 'KeyR') {
      if (!event.repeat) actions |= ACTION_NEW_SEED;
    } else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else {
      return;
    }
    event.preventDefault();
  });
  // A key released while the tab is hidden never sends keyup: nothing held is tracked,
  // so there is nothing stale to clear on blur.
  target.addEventListener('pointerdown', () => {
    actions |= ACTION_CONFIRM;
  });

  return {
    /** The next queued turn action, or null when the player has pressed nothing. */
    takeTurn() {
      return queue.length > 0 ? queue.shift() : null;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
