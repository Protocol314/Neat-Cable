import { updateSettings } from '../storage/progress.js';

/**
 * Zero-dependency pub/sub store (Technical Whitepaper §4.1).
 * Only the DOM UI shell subscribes; the game loop reads without subscribing.
 * Frame-rate data (particles, camera, input) NEVER goes through here.
 */

/**
 * @template S
 * @param {S} initial
 */
export function createStore(initial) {
  let state = initial;
  const subs = new Set();
  return {
    get: () => state,
    /** @param {Partial<S>|((s: S) => Partial<S>)} patch */
    set: (patch) => {
      state = { ...state, ...(typeof patch === 'function' ? patch(state) : patch) };
      subs.forEach((f) => f(state));
    },
    /** @param {(s: S) => void} f @returns {() => void} unsubscribe */
    subscribe: (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
  };
}

/**
 * The session store holds the current screen, run params, live monochrome flag, and the
 * last result payload handed from play → result.
 *
 * @typedef {Object} SessionState
 * @property {{name: string, params: Object}} route
 * @property {boolean} monochrome live render flag (HUD-toggleable mid-run)
 * @property {Object|null} lastResult
 */
export const session = createStore({
  route: { name: 'menu', params: {} },
  monochrome: false,
  lastResult: null,
});

/** @param {boolean} monochrome */
export function setMonochrome(monochrome) {
  updateSettings({ monochrome });
  session.set({ monochrome });
}
