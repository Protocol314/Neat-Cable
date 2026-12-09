import { COURSE_LEVELS, LEVELS, getLevel, levelsForTier } from '../config/levels.js';
import { TIER_ORDER, UNLOCK_THRESHOLD, previousTier } from '../config/tiers.js';

const LEGACY_PROGRESS = 'neatcable.progress.v1';
const LEGACY_SETTINGS = 'neatcable.settings.v1';
const PROGRESS = 'neatcable.progress.v2:';
const SETTINGS = 'neatcable.settings.v2:';
const GENERATION = PROGRESS + 'generation';
const MIGRATED = PROGRESS + 'migrated';
const INITIAL = 'initial';
const PALETTES = ['color', 'mono'];
const SETTING_DEFAULTS = { sound: true, labels: true, tags: true, monochrome: false };
const SETTING_NAMES = Object.keys(SETTING_DEFAULTS);

const memory = new Map();

function read(key) {
  if (memory.has(key)) return memory.get(key);
  try { return localStorage.getItem(key); }
  catch { return null; }
}

function write(key, value) {
  try {
    localStorage.setItem(key, value);
    memory.delete(key);
    return true;
  } catch {
    memory.set(key, value);
    return false;
  }
}

function remove(key) {
  memory.delete(key);
  try { localStorage.removeItem(key); }
  catch { /* a stale key is harmless */ }
}

function storageKeys() {
  const keys = new Set(memory.keys());
  try {
    // Snapshot the length. A concurrent append may be seen on the next read.
    const count = localStorage.length;
    for (let i = 0; i < count; i++) {
      const key = localStorage.key(i);
      if (typeof key === 'string') keys.add(key);
    }
  } catch { /* memory keys remain available */ }
  return keys;
}

function readJson(key) {
  try { return JSON.parse(read(key)); }
  catch { return null; }
}

function generation() {
  const saved = read(GENERATION);
  return /^[a-z0-9-]{1,64}$/i.test(saved ?? '') ? saved : INITIAL;
}

function prefix(epoch) {
  return PROGRESS + epoch + ':';
}

function courseKey(levelId, mode) {
  const revision = mode === 'cleaning' && getLevel(levelId)?.recordRevision;
  return revision ? levelId + '@' + revision : levelId;
}

function bucketKey(levelKey, mode, palette) {
  return levelKey + ':' + mode + ':' + palette;
}

function normalizeTime(value) {
  if (typeof value !== 'number' || value < 0) return null;
  const rounded = Math.round(value);
  return Number.isSafeInteger(rounded) ? rounded : null;
}

function parseTime(value) {
  return /^(0|[1-9]\d{0,15})$/.test(value) ? normalizeTime(Number(value)) : null;
}

// Each candidate is an independent key. Two tabs can write the same bucket
// concurrently: neither overwrites the other, and readers keep the minimum.
function readProgress(epoch = generation()) {
  const start = prefix(epoch);
  const buckets = new Map();
  for (const key of storageKeys()) {
    if (!key.startsWith(start)) continue;
    const [levelKey, mode, palette, score, extra] = key.slice(start.length).split(':');
    if (extra !== undefined || (mode !== 'cleaning' && mode !== 'plugging') || !PALETTES.includes(palette)) continue;
    const time = mode === 'cleaning' ? parseTime(score) : null;
    if (time === null && score !== 'clear') continue;
    const bucket = bucketKey(levelKey, mode, palette);
    const previous = buckets.get(bucket);
    buckets.set(bucket, time === null ? previous ?? true : typeof previous === 'number' ? Math.min(previous, time) : time);
  }
  return buckets;
}

function entryKey(epoch, levelKey, mode, palette, score) {
  return prefix(epoch) + bucketKey(levelKey, mode, palette) + ':' + score;
}

function importLegacyProgress() {
  if (generation() !== INITIAL || read(MIGRATED) === '1') return;
  const legacy = readJson(LEGACY_PROGRESS)?.levels;
  const specs = new Map([...LEVELS, ...COURSE_LEVELS].map(spec => [spec.id, spec]));

  let durable = true;
  for (const { id, recordRevision, courseGroup } of specs.values()) {
    const cleaningKey = courseKey(id, 'cleaning');
    for (const palette of PALETTES) {
      // Unversioned times on original stages predate the current timer
      // rules. They remain as clears, and the v1 record itself is untouched.
      const prior = legacy?.[id]?.cleaning?.[palette];
      const priorTime = normalizeTime(prior);
      if (prior === true || priorTime !== null) {
        const score = courseGroup && priorTime !== null ? priorTime : 'clear';
        durable = write(entryKey(INITIAL, id, 'cleaning', palette, score), '1') && durable;
      }
      if (recordRevision) {
        const revised = legacy?.[cleaningKey]?.cleaning?.[palette];
        const revisedTime = normalizeTime(revised);
        if (revised === true || revisedTime !== null) {
          durable = write(entryKey(INITIAL, cleaningKey, 'cleaning', palette, revisedTime ?? 'clear'), '1') && durable;
        }
      }
      const plugged = legacy?.[id]?.plugging?.[palette];
      if (plugged === true || normalizeTime(plugged) !== null) {
        durable = write(entryKey(INITIAL, id, 'plugging', palette, 'clear'), '1') && durable;
      }
    }
  }
  if (durable) write(MIGRATED, '1');
  else memory.set(MIGRATED, '1');
}

/** @typedef {typeof SETTING_DEFAULTS} Settings */

function importLegacySettings() {
  const key = SETTINGS + 'initial';
  if (read(key) !== null) return;
  const source = readJson(LEGACY_SETTINGS);
  const defaults = {};
  for (const name of SETTING_NAMES) {
    defaults[name] = typeof source?.[name] === 'boolean' ? source[name] : SETTING_DEFAULTS[name];
  }
  write(key, JSON.stringify(defaults));
}

importLegacyProgress();
importLegacySettings();

export function getBest(levelId, mode, mono) {
  if (mode !== 'cleaning' || !getLevel(levelId)) return null;
  const record = readProgress().get(bucketKey(courseKey(levelId, mode), mode, mono ? 'mono' : 'color'));
  return typeof record === 'number' ? record : null;
}

function hasClear(records, levelKey, mode) {
  return PALETTES.some(palette => records.has(bucketKey(levelKey, mode, palette)));
}

/** Cleaning completion in either palette; authored course boards retain their clears after a revision. */
export function isCourseCleared(levelId) {
  const records = readProgress();
  return hasClear(records, courseKey(levelId, 'cleaning'), 'cleaning')
    || (!!getLevel(levelId)?.courseGroup && hasClear(records, levelId, 'cleaning'));
}

/** Check one exact layout, mode, and palette. */
export function isClearedBucket(levelId, mode, mono) {
  return readProgress().has(bucketKey(courseKey(levelId, mode), mode, mono ? 'mono' : 'color'));
}

/** Record an untimed Plugging clear. Practice is intentionally untracked. */
export function markCleared(levelId, mode, mono) {
  if (mode !== 'plugging' || !getLevel(levelId)) return;
  write(entryKey(generation(), levelId, mode, mono ? 'mono' : 'color', 'clear'), '1');
}

/** Store a time if it beats the current layout's best. */
export function saveBest(levelId, mode, mono, timeMs) {
  const time = normalizeTime(timeMs);
  if (mode !== 'cleaning' || time === null || !getLevel(levelId)) return false;

  const epoch = generation();
  const palette = mono ? 'mono' : 'color';
  const levelKey = courseKey(levelId, mode);
  const bucket = bucketKey(levelKey, mode, palette);
  const previous = readProgress(epoch).get(bucket);
  if (typeof previous === 'number' && time >= previous) return false;

  // Only prune entries strictly worse than a successful write. This cannot
  // delete a faster result written by another tab, even during compaction.
  if (write(entryKey(epoch, levelKey, mode, palette, time), '1')) {
    const start = prefix(epoch) + bucket + ':';
    for (const key of storageKeys()) {
      if (key.startsWith(start)) {
        const candidate = parseTime(key.slice(start.length));
        if (candidate !== null && candidate > time) remove(key);
      }
    }
  }
  return generation() === epoch && readProgress(epoch).get(bucket) === time;
}

/** Whether the active progress has no writes pending in memory. */
export function isProgressPersistent() {
  const start = prefix(generation());
  return !memory.has(GENERATION) && ![...memory.keys()].some(key => key.startsWith(start));
}

function isClearedIn(records, levelId) {
  return hasClear(records, levelId, 'cleaning') || hasClear(records, levelId, 'plugging')
    || hasClear(records, courseKey(levelId, 'cleaning'), 'cleaning');
}

/** Any mode and palette, including clears on the previous layout. */
export function isCleared(levelId) {
  return isClearedIn(readProgress(), levelId);
}

export function clearedCountInTier(tier) {
  const records = readProgress();
  return levelsForTier(tier).filter(level => isClearedIn(records, level.id)).length;
}

/** Later tiers open after clearing the required count in the preceding tier. */
export function isTierUnlocked(tier) {
  const prev = previousTier(tier);
  return !prev || clearedCountInTier(prev) >= UNLOCK_THRESHOLD;
}

export function totalCleared() {
  const records = readProgress();
  return LEVELS.filter(level => isClearedIn(records, level.id)).length;
}

export function totalLevels() {
  return LEVELS.length;
}

export function resetAllProgress() {
  const previous = prefix(generation());
  const next = globalThis.crypto?.randomUUID?.()
    ?? Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
  // Switching epochs is a single write. In-flight saves to the old epoch
  // can no longer restore progress, and migration never runs on a new epoch.
  if (write(GENERATION, next)) {
    for (const key of storageKeys()) if (key.startsWith(previous)) remove(key);
  }
}

/** @returns {Settings} */
export function getSettings() {
  const base = readJson(SETTINGS + 'initial');
  const settings = {};
  for (const name of SETTING_NAMES) {
    const value = read(SETTINGS + name);
    settings[name] = value === '1' ? true : value === '0' ? false
      : typeof base?.[name] === 'boolean' ? base[name] : SETTING_DEFAULTS[name];
  }
  return settings;
}

/** @param {Partial<Settings>} patch @returns {Settings} */
export function updateSettings(patch) {
  for (const name of SETTING_NAMES) {
    if (typeof patch?.[name] === 'boolean') write(SETTINGS + name, patch[name] ? '1' : '0');
  }
  return getSettings();
}

export { TIER_ORDER };
