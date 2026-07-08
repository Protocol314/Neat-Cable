/**
 * Count-up timer — starts on the first grab, no limit
 * (Technical Whitepaper §4.2 step 4).
 */

export function createTimer() {
  let base = 0;
  let since = 0;
  return {
    start() { if (!since) since = performance.now(); },
    stop() {
      if (since) {
        base += performance.now() - since;
        since = 0;
      }
    },
    reset() { base = 0; since = 0; },
    get running() { return since !== 0; },
    /** @returns {number} elapsed ms */
    elapsed() { return base + (since ? performance.now() - since : 0); },
  };
}

/**
 * mm:ss.d — tabular, HUD/Result format.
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
