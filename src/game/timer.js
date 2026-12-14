/**
 * Count-up timer with an optional start from the beginning of a committed gesture.
 * (Technical Whitepaper §4.2 step 4).
 */

export function createTimer() {
  let base = 0;
  let since = null;
  return {
    start(startedAt = performance.now()) { if (since === null) since = startedAt; },
    stop(stoppedAt = performance.now()) {
      if (since !== null) {
        base += stoppedAt - since;
        since = null;
      }
    },
    reset() { base = 0; since = null; },
    get running() { return since !== null; },
    /** Preview a pending gesture without committing it to the recorded time. */
    elapsed(pendingSince = null) {
      const start = since ?? pendingSince;
      return base + (start === null ? 0 : performance.now() - start);
    },
  };
}

/**
 * Tabular mm:ss.d format for the live HUD.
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

/** Display the same whole milliseconds that are used for personal records. */
export function formatResult(ms) {
  const t = Math.max(0, Math.round(ms));
  return formatMs(t) + String(t % 100).padStart(2, '0');
}

export function formatSeconds(ms) {
  return (ms / 1000).toFixed(3) + 's';
}

// A racing tab may have beaten this score between reading and saving.
export function compareTime(timeMs, previous, best) {
  if (best == null) return { timeMs, label: 'CLEAR TIME' };
  if (timeMs > best) return { timeMs, label: 'CLEAR TIME', previous: best, behindMs: timeMs - best };
  if (previous == null) return { timeMs, label: 'FIRST CLEAR' };
  if (timeMs === previous) return { timeMs, label: 'BEST MATCHED' };
  return { timeMs, label: 'NEW BEST', previous, improvementMs: previous - timeMs };
}
