import { COURSE_LEVELS } from '../config/levels.js';
import { getPatchBoard } from '../config/workshops.js';
import { TRAY_CHALLENGE } from '../game/modes.js';
import { RUNS } from '../game/runs.js';
import { isDailyDate, dailySpec, utcDay } from '../gen/dailyChallenge.js';
import { getPlayUrl } from './share.js';

// A fragment stays in the browser. Only identifiers, a layout revision and
// an optional target travel in the URL. The recipient builds the actual board.
const PREFIX = '#challenge/v1/';
const MAX_MS = 86_400_000;

function revision(spec, mode) {
  return mode === 'cleaning' || mode === 'practice' ? spec.recordRevision ?? 1 : 1;
}

function boardPath(spec, course, mode) {
  if (course) {
    const revisions = course.levels.map(level => revision(level, mode)).join('-');
    return 'run/' + course.id + '/' + revisions;
  }
  if (mode === 'patch') return 'workshop/' + spec.id + '/' + spec.recordRevision;
  if (spec.dailyDate) return 'daily/' + spec.dailyDate + '/' + revision(spec, mode);
  if (mode === 'routing') return 'bonus/' + TRAY_CHALLENGE.id + '/1';
  return 'stage/' + spec.id + '/' + revision(spec, mode);
}

export function challengeUrl({ spec, mode, mono, mixed, stageScore, run, runScore }) {
  // A changing palette has no equivalent locked challenge.
  if (mixed) return null;
  const course = runScore ? run.course : null;
  const time = (runScore || stageScore)?.timeMs;
  const target = Number.isSafeInteger(time) && time >= 0 && time <= MAX_MS ? time : '-';
  const url = new URL(getPlayUrl());
  url.hash = PREFIX + [boardPath(spec, course, mode), mode, mono ? 'mono' : 'color', target].join('/');
  return url.href;
}

export function parseChallenge(hash, today = utcDay()) {
  if (typeof hash !== 'string' || hash.length > 160 || !hash.startsWith(PREFIX)) return null;
  const fields = hash.slice(PREFIX.length).split('/');
  if (fields.length !== 6) return null;
  const [kind, id, layout, mode, palette, target] = fields;
  if (palette !== 'color' && palette !== 'mono') return null;
  if (target !== '-' && (!['cleaning', 'patch'].includes(mode) || !/^(0|[1-9]\d{0,7})$/.test(target) || Number(target) > MAX_MS)) return null;

  let spec, course = null;
  if (kind === 'stage') {
    spec = COURSE_LEVELS.find(level => level.id === id);
    if (!spec || !(mode === 'cleaning' || mode === 'plugging' || (mode === 'practice' && spec.intro))) return null;
  } else if (kind === 'workshop' && mode === 'patch') {
    spec = getPatchBoard(id);
    if (!spec) return null;
  } else if (kind === 'daily' && mode === 'cleaning') {
    if (!isDailyDate(id) || id > today) return null;
    spec = dailySpec(id);
  } else if (kind === 'run' && mode === 'cleaning') {
    course = RUNS.find(item => item.id === id);
    if (!course) return null;
    spec = course.levels[0];
  } else if (kind === 'bonus' && mode === 'routing') {
    spec = TRAY_CHALLENGE;
  } else return null;
  if (boardPath(spec, course, mode) !== [kind, id, layout].join('/')) return null;
  return { spec, course, mode, mono: palette === 'mono', targetMs: target === '-' ? null : Number(target) };
}

export function targetDelta(result) {
  const { challenge, runScore, stageScore } = result;
  if (challenge?.targetMs == null || (challenge.course && !runScore)) return null;
  const score = runScore || stageScore;
  return score ? score.timeMs - challenge.targetMs : null;
}
