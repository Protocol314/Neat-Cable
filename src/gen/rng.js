/**
 * Deterministic RNG (Technical Whitepaper §4.3 D).
 * Same seed → same sequence → same level, always.
 */

/**
 * mulberry32 is a tiny, fast, deterministic PRNG.
 * @param {number} seed
 * @returns {() => number} uniform float in [0, 1)
 */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Integer in [min, max] inclusive.
 * @param {() => number} rnd
 * @param {number} min
 * @param {number} max
 */
export function rndInt(rnd, min, max) {
  return min + Math.floor(rnd() * (max - min + 1));
}

/**
 * Float in [min, max).
 * @param {() => number} rnd
 * @param {number} min
 * @param {number} max
 */
export function rndRange(rnd, min, max) {
  return min + rnd() * (max - min);
}

/**
 * @template T
 * @param {() => number} rnd
 * @param {T[]} arr
 * @returns {T}
 */
export function pick(rnd, arr) {
  return arr[Math.floor(rnd() * arr.length)];
}

/**
 * Deterministic in-place Fisher–Yates shuffle. Returns the same array.
 * @template T
 * @param {T[]} arr
 * @param {() => number} rnd
 * @returns {T[]}
 */
export function shuffle(arr, rnd) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    const t = arr[i]; arr[i] = arr[j]; arr[j] = t;
  }
  return arr;
}
