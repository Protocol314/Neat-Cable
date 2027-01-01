import { MODES } from '../game/modes.js';
import { formatResult, formatSeconds } from '../game/timer.js';

// A final run shares the aggregate. Intermediate cards belong to the stage.
export function resultMeta({ spec, stageLabel, mode, mono, mixed, precision, stageScore, runScore, run, streak }) {
  const score = runScore || stageScore;
  const title = runScore ? run.course.title : spec.title;
  const scope = runScore ? 'COURSE ' + run.course.range
    : spec.workshop ? spec.roomTitle + ' · ' + spec.code
    : spec.dailyDate ? 'DAILY · ' + spec.dailyDate : stageLabel;
  const count = runScore ? run.splits.length + ' STAGES'
    : spec.cableCount + (spec.cableCount === 1 ? ' CABLE' : ' CABLES');
  const palette = mono ? 'MONO' : mixed ? 'MIXED' : 'COLOR';
  const caption = (runScore ? 'TIME ATTACK' : MODES[mode].label.toUpperCase()) + ' · ' + palette;
  const perfect = runScore ? run.splits.every(split => split.precision.perfect) : precision?.perfect;
  const parts = ['Neat-Cable', title + ' (' + scope + ')', caption];
  if (score) parts.push(formatResult(score.timeMs));
  if (score?.improvementMs) parts.push('NEW BEST · Improved by ' + formatSeconds(score.improvementMs));
  if (perfect) parts.push('PERFECT NEAT');
  if (spec?.dailyDate && streak != null) parts.push(streak + ' DAY STREAK');
  return { score, title, scope, count, caption, perfect, shareText: parts.join(' · ') };
}
