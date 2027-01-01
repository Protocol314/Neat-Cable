import { COURSE_LEVELS, LEVELS, getLevel, levelsForTier } from '../config/levels.js';
import { TIER_ORDER, UNLOCK_THRESHOLD, previousTier } from '../config/tiers.js';
import { compareTime } from '../game/timer.js';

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

const DAY_MS = 86400000;

function dayNumber(day) {
  if (typeof day !== 'string' || !/^20\d{2}-\d{2}-\d{2}$/.test(day)) return null;
  const ms = Date.parse(day);
  return Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === day ? ms / DAY_MS : null;
}

// Each candidate is an independent key. Two tabs can write the same bucket
// concurrently: neither overwrites the other, and readers keep the minimum.
function readProgress(epoch = generation()) {
  const start = prefix(epoch);
  const buckets = new Map();
  for (const key of storageKeys()) {
    if (!key.startsWith(start)) continue;
    if (key.startsWith('daily-', start.length)) continue;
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
    for (const palette of PALETTES) {
      // Unversioned times on original stages predate the current timer
      // rules. They remain as clears, and the v1 record itself is untouched.
      const prior = legacy?.[id]?.cleaning?.[palette];
      const priorTime = normalizeTime(prior);
      if (prior === true || priorTime !== null) {
        const score = courseGroup && priorTime !== null ? priorTime : 'clear';
        durable = write(entryKey(INITIAL, id, 'cleaning', palette, score), '1') && durable;
      }
      for (let revision = 2; revision <= recordRevision; revision++) {
        const cleaningKey = id + '@' + revision;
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

// A screen with many stage cards can take one snapshot per render. Saves
// and standalone lookups always re-read storage to observe concurrent tabs.
export function courseProgress() {
  const records = readProgress();
  const keyFor = (id, mode, mono) => bucketKey(courseKey(id, mode), mode, mono ? 'mono' : 'color');
  return {
    isCourseCleared: id => hasCourseClear(records, id),
    isClearedBucket: (id, mode, mono) => records.has(keyFor(id, mode, mono)),
    getBest(id, mode, mono) {
      if (mode !== 'cleaning' || !getLevel(id)) return null;
      const time = records.get(keyFor(id, mode, mono));
      return typeof time === 'number' ? time : null;
    },
  };
}

export function getBest(levelId, mode, mono) {
  return courseProgress().getBest(levelId, mode, mono);
}

function hasClear(records, levelKey, mode) {
  return PALETTES.some(palette => records.has(bucketKey(levelKey, mode, palette)));
}

function hasCourseClear(records, levelId) {
  const spec = getLevel(levelId);
  if (!spec?.courseGroup) return hasClear(records, courseKey(levelId, 'cleaning'), 'cleaning');
  for (let revision = spec.recordRevision ?? 1; revision > 1; revision--) {
    if (hasClear(records, levelId + '@' + revision, 'cleaning')) return true;
  }
  return hasClear(records, levelId, 'cleaning');
}

/** Clearing any revision of a campaign stage preserves course progression. */
export function isCourseCleared(levelId) {
  return hasCourseClear(readProgress(), levelId);
}

// Optional objectives never count toward timed course completion.
function bonusKey(levelId, mono) {
  return prefix(generation()) + bucketKey(courseKey(levelId, 'cleaning'), 'bonus', mono ? 'mono' : 'color');
}

export function saveBonus(levelId, mono) {
  return write(bonusKey(levelId, mono), '1');
}

export function hasBonus(levelId, mono) {
  return read(bonusKey(levelId, mono)) === '1';
}

// Perfect Neat requires an uninterrupted MONO clear. It is never assembled
// from checks earned over different attempts.
function perfectKey(levelId, mode) {
  return prefix(generation()) + 'perfect:' + bucketKey(courseKey(levelId, mode), mode, 'mono');
}

export function savePerfect(levelId, mode) {
  return write(perfectKey(levelId, mode), '1');
}

export function hasPerfect(levelId, mode) {
  return read(perfectKey(levelId, mode)) === '1';
}

/** Check one exact layout, mode, and palette. */
export function isClearedBucket(levelId, mode, mono) {
  return courseProgress().isClearedBucket(levelId, mode, mono);
}

/** Untimed Plugging or a Cleaning clear after switching palettes. */
export function markCleared(levelId, mode, mono) {
  if ((mode !== 'plugging' && mode !== 'cleaning') || !getLevel(levelId)) return;
  write(entryKey(generation(), courseKey(levelId, mode), mode, mono ? 'mono' : 'color', 'clear'), '1');
}

/** Store a time if it beats the current layout's best. */
export function saveBest(levelId, mode, mono, timeMs) {
  if (mode !== 'cleaning' || !getLevel(levelId)) return false;
  return saveTime(courseKey(levelId, mode), mono, timeMs);
}

function bestTime(start) {
  let best = null;
  for (const key of storageKeys()) {
    if (!key.startsWith(start)) continue;
    const time = parseTime(key.slice(start.length));
    if (time !== null && (best === null || time < best)) best = time;
  }
  return best;
}

function saveTime(levelKey, mono, timeMs, mode = 'cleaning') {
  const time = normalizeTime(timeMs);
  if (time === null) return false;

  const epoch = generation();
  const palette = mono ? 'mono' : 'color';
  const start = prefix(epoch) + bucketKey(levelKey, mode, palette) + ':';
  const previous = bestTime(start);
  if (typeof previous === 'number' && time >= previous) return false;

  // Only prune entries strictly worse than a successful write. This cannot
  // delete a faster result written by another tab, even during compaction.
  if (write(start + time, '1')) {
    for (const key of storageKeys()) {
      if (key.startsWith(start)) {
        const candidate = parseTime(key.slice(start.length));
        if (candidate !== null && candidate > time) remove(key);
      }
    }
  }
  return generation() === epoch && bestTime(start) === time;
}

// Workbench records live in the same reset generation, isolated from
// campaign, time attack and daily keys even when two boards share a title.
function patchKey(spec) {
  return 'workshop-' + spec.id + '@' + spec.recordRevision;
}

export function patchBest(spec, mono) {
  const bucket = bucketKey(patchKey(spec), 'patch', mono ? 'mono' : 'color');
  return bestTime(prefix(generation()) + bucket + ':');
}

export function recordPatch(spec, mono, elapsed, perfect) {
  const time = normalizeTime(elapsed);
  if (time == null) return null;
  const previous = patchBest(spec, mono);
  saveTime(patchKey(spec), mono, time, 'patch');
  if (mono && perfect) savePerfect(patchKey(spec), 'patch');
  return compareTime(time, previous, patchBest(spec, mono));
}

export function patchPerfect(spec) {
  return hasPerfect(patchKey(spec), 'patch');
}

function dailyKey(spec) {
  if (dayNumber(spec?.dailyDate) === null || spec.id !== 'daily-' + spec.dailyDate
    || !Number.isInteger(spec.recordRevision) || spec.recordRevision < 1 || spec.recordRevision > 999999) return null;
  return spec.id + '@' + spec.recordRevision;
}

export function getDailyBest(spec, mono) {
  const levelKey = dailyKey(spec);
  if (!levelKey || typeof mono !== 'boolean') return null;
  const bucket = bucketKey(levelKey, 'daily', mono ? 'mono' : 'color');
  return bestTime(prefix(generation()) + bucket + ':');
}

/** Only call for a completed live daily puzzle. Archived shared puzzles are practice. */
export function recordDaily(spec, mono, timeMs) {
  const levelKey = dailyKey(spec);
  const time = normalizeTime(timeMs);
  if (!levelKey || typeof mono !== 'boolean' || time === null) return null;
  const previous = getDailyBest(spec, mono);
  saveTime(levelKey, mono, time, 'daily');
  return compareTime(time, previous, getDailyBest(spec, mono));
}

// A single day counts once across layouts, palettes and retries. Today's
// challenge remains open until midnight UTC, so yesterday can end a streak.
export function dailyStreak(today) {
  let day = dayNumber(today);
  if (day === null) return 0;
  const days = new Set();
  const start = prefix(generation()) + 'daily-';
  for (const key of storageKeys()) {
    if (!key.startsWith(start)) continue;
    const match = /^(20\d{2}-\d{2}-\d{2})@[1-9]\d{0,5}:daily:(?:mono|color):(\d{1,16})$/.exec(key.slice(start.length));
    if (!match || parseTime(match[2]) === null) continue;
    const completed = dayNumber(match[1]);
    if (completed !== null) days.add(completed);
  }
  if (!days.has(day)) day--;
  let count = 0;
  while (days.has(day--)) count++;
  return count;
}

function runKey(course) {
  const layout = course.levels.map(spec => courseKey(spec.id, 'cleaning')).join('.');
  return 'run-' + course.id + '@' + layout;
}

export function getRunBest(course, mono) {
  const key = bucketKey(runKey(course), 'cleaning', mono ? 'mono' : 'color');
  const best = readProgress().get(key);
  return typeof best === 'number' ? best : null;
}

export function recordRun(run) {
  const { course, mono, totalMs, splits } = run;
  if (splits.length !== course.levels.length) return null;
  const previous = getRunBest(course, mono);
  saveTime(runKey(course), mono, totalMs);
  return compareTime(totalMs, previous, getRunBest(course, mono));
}

export function recordStage(levelId, mono, timeMs) {
  timeMs = normalizeTime(timeMs);
  if (timeMs === null) return null;
  const previous = getBest(levelId, 'cleaning', mono);
  saveBest(levelId, 'cleaning', mono, timeMs);
  return compareTime(timeMs, previous, getBest(levelId, 'cleaning', mono));
}

/** Whether the active progress has no writes pending in memory. */
export function isProgressPersistent() {
  const start = prefix(generation());
  return !memory.has(GENERATION) && ![...memory.keys()].some(key => key.startsWith(start));
}

function isClearedIn(records, levelId) {
  return hasClear(records, levelId, 'cleaning') || hasClear(records, levelId, 'plugging')
    || hasCourseClear(records, levelId);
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
