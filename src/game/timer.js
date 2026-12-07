/**
 * Count-up timer with an optional start from the beginning of a committed gesture.
 * (Technical Whitepaper §4.2 step 4).
 */

export function createTimer() {
  let base = 0;
  let since = null;
  return {
    start(startedAt = performance.now()) { if (since === null) since = startedAt; },
    stop() {
      if (since !== null) {
        base += performance.now() - since;
        since = null;
      }
    },
    reset() { base = 0; since = null; },
    get running() { return since !== null; },
    /** @returns {number} elapsed ms */
    elapsed() { return base + (since === null ? 0 : performance.now() - since); },
  };
}

/**
 * Tabular mm:ss.d format for the HUD and results.
 * @param {number} ms
 * @returns {string}
 */
export function formatMs(ms) {
  const t = Math.max(0, Math.floor(ms));
  const m = Math.floor(t / 60000);
  const s = Math.floor((t % 60000) / 1000);
  const d = Math.floor((t % 1000) / 100);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${d}`;
}
