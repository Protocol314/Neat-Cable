import { COURSE_LEVELS } from '../config/levels.js';

function course(id, title, levels) {
  const number = (spec) => String(spec.index).padStart(2, '0');
  const range = number(levels[0]) + '-' + number(levels.at(-1));
  return { id, title, levels, range };
}

export const RUNS = [
  course('desk', 'Desk Run', COURSE_LEVELS.slice(0, 6)),
  course('maker', 'Maker Run', COURSE_LEVELS.slice(6, 12)),
  course('rack', 'Rack Run', COURSE_LEVELS.slice(12, 18)),
  course('research', 'Research Run', COURSE_LEVELS.slice(18, 24)),
  course('full', 'Full Run', COURSE_LEVELS),
];

export function startRun(course, mono) {
  return { course, mono, splits: [], totalMs: 0 };
}

export function nextStage(run) {
  return run.course.levels[run.splits.length];
}

// Each split comes from a stopped stage clock. No clock runs between screens.
// The result screen keeps this snapshot even when Continue is clicked twice.
export function finishStage(run, spec, score, precision) {
  const { timeMs } = score;
  if (spec !== nextStage(run) || !Number.isSafeInteger(timeMs) || timeMs < 0) {
    throw new Error('Invalid time attack split');
  }
  const splits = [...run.splits, { spec, score, precision }];
  return { ...run, splits, totalMs: run.totalMs + timeMs };
}
