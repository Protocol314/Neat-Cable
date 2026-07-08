import { LEVELS, levelsForTier } from '../config/levels.js';
import { TIER_ORDER, UNLOCK_THRESHOLD, previousTier } from '../config/tiers.js';

/**
 * localStorage persistence (Technical Whitepaper §4.1 Persistent scope).
 * Best times are bucketed per level × mode × palette:
 *   progress.levels[levelId][mode].color / .mono  (ms, null = never cleared)
 * No backend, no accounts — private-mode failures degrade gracefully.
 */

const PROGRESS_KEY = 'neatcable.progress.v1';
const SETTINGS_KEY = 'neatcable.settings.v1';

function read(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function write(key, val) {
  try {
    localStorage.setItem(key, JSON.stringify(val));
  } catch {
    /* storage unavailable (private mode) — session-only progress */
  }
}

let progress = read(PROGRESS_KEY, { v: 1, levels: {} });
if (!progress || progress.v !== 1 || typeof progress.levels !== 'object') {
  progress = { v: 1, levels: {} };
}

/** @typedef {{sound: boolean, labels: boolean, tags: boolean}} Settings */
/** @type {Settings} */
let settings = { sound: true, labels: true, tags: true, ...read(SETTINGS_KEY, {}) };

// ---- best times ------------------------------------------------------------

/**
 * @param {string} levelId
 * @param {'cleaning'|'plugging'} mode
 * @param {boolean} mono
 * @returns {number|null} best ms (timed buckets only)
 */
export function getBest(levelId, mode, mono) {
  const md = progress.levels[levelId]?.[mode];
  const v = md ? md[mono ? 'mono' : 'color'] ?? null : null;
  return typeof v === 'number' ? v : null;
}

/**
 * Untimed clear check for one exact bucket (mode × palette).
 * @returns {boolean}
 */
export function isClearedBucket(levelId, mode, mono) {
  const md = progress.levels[levelId]?.[mode];
  return !!(md && md[mono ? 'mono' : 'color'] != null);
}

/**
 * Record an untimed clear (Plugging) — stores `true`, never a time.
 */
export function markCleared(levelId, mode, mono) {
  const lv = (progress.levels[levelId] ||= {});
  const md = (lv[mode] ||= { color: null, mono: null });
  const key = mono ? 'mono' : 'color';
  if (md[key] == null) {
    md[key] = true;
    write(PROGRESS_KEY, progress);
  }
}

/**
 * Store a time if it beats the bucket's best.
 * @returns {boolean} true if this run is a new record
 */
export function saveBest(levelId, mode, mono, timeMs) {
  const lv = (progress.levels[levelId] ||= {});
  const md = (lv[mode] ||= { color: null, mono: null });
  const key = mono ? 'mono' : 'color';
  const prev = md[key];
  const isRecord = prev == null || timeMs < prev;
  if (isRecord) {
    md[key] = Math.round(timeMs);
    write(PROGRESS_KEY, progress);
  }
  return isRecord;
}

// ---- clears / unlock ---------------------------------------------------------

/** @returns {boolean} any mode/palette cleared */
export function isCleared(levelId) {
  const lv = progress.levels[levelId];
  if (!lv) return false;
  for (const mode of ['cleaning', 'plugging']) {
    const md = lv[mode];
    if (md && (md.color != null || md.mono != null)) return true;
  }
  return false;
}

/** @param {import('../config/tiers.js').Tier} tier */
export function clearedCountInTier(tier) {
  return levelsForTier(tier).filter((l) => isCleared(l.id)).length;
}

/**
 * Progressive unlock: Easy is open; each later tier opens after clearing
 * UNLOCK_THRESHOLD levels of the previous tier (Whitepaper §4.2 step 2).
 * @param {import('../config/tiers.js').Tier} tier
 */
export function isTierUnlocked(tier) {
  const prev = previousTier(tier);
  if (!prev) return true;
  return clearedCountInTier(prev) >= UNLOCK_THRESHOLD;
}

export function totalCleared() {
  return LEVELS.filter((l) => isCleared(l.id)).length;
}

export function totalLevels() {
  return LEVELS.length;
}

export function resetAllProgress() {
  progress = { v: 1, levels: {} };
  write(PROGRESS_KEY, progress);
}

// ---- settings ----------------------------------------------------------------

/** @returns {Settings} */
export function getSettings() {
  return settings;
}

/** @param {Partial<Settings>} patch @returns {Settings} */
export function updateSettings(patch) {
  settings = { ...settings, ...patch };
  write(SETTINGS_KEY, settings);
  return settings;
}

export { TIER_ORDER };
