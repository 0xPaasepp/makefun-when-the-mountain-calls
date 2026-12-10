// A small seeded random number generator (mulberry32): the same seed gives the same
// pass, the same quest and the same creatures, which is what makes a run repeatable and
// the screenshot scenes deterministic. Nothing in the game rolls dice any other way.

export function createRandom(seed) {
  let a = seed | 0;
  return function random() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Whole number from 0 to n-1. */
export function rollInt(random, n) {
  return Math.floor(random() * n);
}

/** One element of an array, picked by the seeded roll. */
export function rollPick(random, list) {
  return list[rollInt(random, list.length)];
}

/** The array shuffled in place by the seeded roll (Fisher-Yates). */
export function rollShuffle(random, list) {
  for (let i = list.length - 1; i > 0; i -= 1) {
    const j = rollInt(random, i + 1);
    const tmp = list[i];
    list[i] = list[j];
    list[j] = tmp;
  }
  return list;
}
