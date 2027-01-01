/** localStorage migration, recovery, and multi-tab save regressions. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { COURSE_LEVELS } from '../src/config/levels.js';
import { createTimer, formatMs, formatResult } from '../src/game/timer.js';
import { RUNS, finishStage, startRun, nextStage } from '../src/game/runs.js';
import { getPatchBoard } from '../src/config/workshops.js';
import { resultMeta } from '../src/ui/resultMeta.js';

const LEGACY_PROGRESS = 'neatcable.progress.v1';
const LEGACY_SETTINGS = 'neatcable.settings.v1';
const PROGRESS = 'neatcable.progress.v2:';
const SETTINGS = 'neatcable.settings.v2:';

function storage(initial = {}) {
  const store = new Map(Object.entries(initial));
  const mock = {
    beforeWrite: null,
    get length() { return store.size; },
    key: (index) => [...store.keys()][index] ?? null,
    getItem: (key) => store.get(key) ?? null,
    setItem(key, value) {
      assert(![LEGACY_PROGRESS, LEGACY_SETTINGS].includes(key), 'legacy storage is read-only');
      mock.beforeWrite?.(key);
      store.set(key, String(value));
    },
    removeItem(key) {
      assert(![LEGACY_PROGRESS, LEGACY_SETTINGS].includes(key), 'legacy storage is read-only');
      store.delete(key);
    },
  };
  globalThis.localStorage = mock;
  return { mock, store };
}

let caseId = 0;
const fresh = () => import('../src/storage/progress.js?case=' + (++caseId));
const legacyProgress = (levels) => JSON.stringify({ v: 1, levels });
const daySpec = (dailyDate, recordRevision = 1) => ({ dailyDate, id: 'daily-' + dailyDate, recordRevision });

test('workshop records survive reload, isolate palettes and revisions and follow progress reset', async () => {
  storage();
  const p = await fresh();
  const board = getPatchBoard('orbit-clock');
  const stage = COURSE_LEVELS[0].id;
  p.recordStage(stage, false, 3700);
  assert.equal(p.recordPatch(board, true, 10250, true).label, 'FIRST CLEAR');
  assert.equal(p.recordPatch(board, true, 9800, false).improvementMs, 450);
  assert.equal(p.recordPatch(board, false, 8101, false).label, 'FIRST CLEAR');
  const q = await fresh();
  assert.equal(q.patchBest(board, true), 9800);
  assert.equal(q.patchBest(board, false), 8101);
  assert(q.patchPerfect(board));
  const oldBoard = { ...board, recordRevision: 1 };
  assert(!q.patchPerfect(oldBoard));
  assert.equal(q.patchBest(oldBoard, false), null);
  q.recordPatch(oldBoard, true, 2550, true);
  const reloaded = await fresh();
  assert.equal(reloaded.patchBest(board, true), 9800);
  assert.equal(reloaded.patchBest(oldBoard, true), 2550);
  assert.equal(q.getBest(stage, 'cleaning', false), 3700);
  assert.equal(q.dailyStreak('2027-01-01'), 0);
  assert.equal(q.totalCleared(), 1);
  q.resetAllProgress();
  assert.equal(p.patchBest(board, true), null);
  assert(!p.patchPerfect(board));
});

test('daily personal bests persist separately by day, palette and layout without advancing the course', async () => {
  storage();
  const p = await fresh();
  const spec = daySpec('2028-02-29');
  assert.equal(p.recordDaily(spec, false, 8102.2).label, 'FIRST CLEAR');
  assert.equal(p.recordDaily(spec, false, 8102).label, 'BEST MATCHED');
  assert.equal(p.recordDaily(spec, false, 8000).improvementMs, 102);
  assert.equal(p.recordDaily(spec, false, 8001).behindMs, 1);
  assert.equal(p.getDailyBest(spec, true), null);
  assert.equal(p.getDailyBest(daySpec('2028-03-01'), false), null);
  assert.equal(p.getDailyBest(daySpec(spec.dailyDate, 2), false), null);
  p.recordDaily(spec, true, 9000);
  p.recordDaily(daySpec(spec.dailyDate, 2), false, 1000);
  const again = await fresh();
  assert.equal(again.getDailyBest(spec, false), 8000);
  assert.equal(again.getDailyBest(spec, true), 9000);
  assert.equal(again.dailyStreak(spec.dailyDate), 1);
  assert.equal(again.totalCleared(), 0);
  assert.equal(again.isCourseCleared(spec.id), false);
  assert.equal(again.getRunBest(RUNS[0], false), null);
  again.resetAllProgress();
  const reset = await fresh();
  assert.equal(reset.dailyStreak(spec.dailyDate), 0);
  assert.equal(reset.getDailyBest(spec, false), null);
  assert.equal(reset.getDailyBest(spec, true), null);
});

test('UTC streaks count distinct completed dates across palettes, leap days and year boundaries', async () => {
  storage();
  const p = await fresh();
  p.recordDaily(daySpec('2027-12-31'), false, 101);
  p.recordDaily(daySpec('2028-01-01'), true, 102);
  p.recordDaily(daySpec('2028-02-28'), true, 130);
  p.recordDaily(daySpec('2028-02-29'), false, 108);
  p.recordDaily(daySpec('2028-03-01'), true, 138);
  assert.equal(p.dailyStreak('2027-12-30'), 0);
  assert.equal(p.dailyStreak('2027-12-31'), 1);
  assert.equal(p.dailyStreak('2028-01-02'), 2);
  assert.equal(p.dailyStreak('2028-01-03'), 0);
  assert.equal(p.dailyStreak('2028-02-29'), 2);
  assert.equal(p.dailyStreak('2028-03-01'), 3);
  assert.equal(p.dailyStreak('2028-03-02'), 3);
  assert.equal(p.dailyStreak('2028-03-03'), 0);
  assert.equal(p.getDailyBest(daySpec('2027-12-31'), false), 101);
});

test('invalid daily records cannot create a streak or overwrite course data', async () => {
  const { store } = storage({
    [PROGRESS + 'initial:daily-2027-02-29@1:daily:mono:130']: '1',
    [PROGRESS + 'initial:daily-2027-03-01@1:daily:mono:clear']: '1',
  });
  const p = await fresh();
  const spec = daySpec('2027-03-01');
  const before = store.size;
  for (const invalid of [null, daySpec('2027-02-29'), daySpec('2027-03-01', 0),
    daySpec('2027-03-01', 1.5), { ...spec, id: 'easy-01' }]) {
    assert.equal(p.recordDaily(invalid, false, 123), null);
  }
  for (const invalid of [-1, NaN, '123', Infinity]) assert.equal(p.recordDaily(spec, true, invalid), null);
  assert.equal(p.recordDaily(spec, 'mono', 123), null);
  assert.equal(store.size, before);
  assert.equal(p.getDailyBest(spec, true), null);
  assert.equal(p.dailyStreak(spec.dailyDate), 0);
});

test('concurrent daily clears keep the quickest result and reset isolates in-flight writes', async () => {
  const spec = daySpec('2028-03-01');
  for (const [outer, inner] of [[1600, 700], [700, 1600], [700, null]]) {
    const { mock } = storage();
    const first = await fresh();
    const second = await fresh();
    mock.beforeWrite = () => {
      mock.beforeWrite = null;
      if (inner === null) second.resetAllProgress();
      else second.recordDaily(spec, true, inner);
    };
    first.recordDaily(spec, true, outer);
    const again = await fresh();
    assert.equal(again.getDailyBest(spec, true), inner === null ? null : 700);
    assert.equal(again.dailyStreak(spec.dailyDate), inner === null ? 0 : 1);
  }
});

test('daily records survive a failed write in the current tab and preserve the durable record', async () => {
  const { mock } = storage();
  const p = await fresh();
  const spec = daySpec('2028-03-01');
  p.recordDaily(spec, false, 500);
  mock.beforeWrite = () => { throw new Error('quota reached'); };
  assert.equal(p.recordDaily(spec, false, 400).improvementMs, 100);
  assert.equal(p.getDailyBest(spec, false), 400);
  assert.equal(p.isProgressPersistent(), false);
  p.recordDaily(daySpec('2028-03-02'), true, 900);
  assert.equal(p.dailyStreak('2028-03-02'), 2);
  const reopened = await fresh();
  assert.equal(reopened.getDailyBest(spec, false), 500);
  assert.equal(reopened.dailyStreak('2028-03-02'), 1);
});

test('one course snapshot serves a whole selection screen and fresh reads see later records', async () => {
  const { mock } = storage();
  const p = await fresh();
  const spec = COURSE_LEVELS[0];
  p.recordStage(spec.id, true, 900);
  p.markCleared(spec.id, 'plugging', true);
  p.recordDaily(daySpec('2028-01-01'), true, 123);
  const key = mock.key;
  let reads = 0;
  mock.key = index => { reads++; return key(index); };
  const progress = p.courseProgress();
  for (const { id } of COURSE_LEVELS) {
    assert.equal(progress.isCourseCleared(id), id === spec.id);
    assert.equal(progress.isClearedBucket(id, 'plugging', true), id === spec.id);
    assert.equal(progress.getBest(id, 'cleaning', true), id === spec.id ? 900 : null);
  }
  assert.equal(reads, mock.length);
  p.recordStage(spec.id, true, 800);
  assert.equal(progress.getBest(spec.id, 'cleaning', true), 900);
  assert.equal(p.getBest(spec.id, 'cleaning', true), 800);
});

test('stage results distinguish first, improved, tied and slower down to one millisecond', async () => {
  storage();
  const p = await fresh();
  const spec = COURSE_LEVELS[8];
  assert.equal(formatMs(18426), '00:18.4');
  assert.equal(formatResult(18426), '00:18.426');
  assert.equal(formatResult(59999.6), '01:00.000');
  assert.equal(formatResult(6000001), '100:00.001');
  p.markCleared(spec.id, 'cleaning', false);
  assert(p.isCourseCleared(spec.id));
  assert.equal(p.getBest(spec.id, 'cleaning', false), null);
  assert.equal(p.recordStage(spec.id, false, 21803).label, 'FIRST CLEAR');
  const stageScore = p.recordStage(spec.id, false, 18426);
  assert.deepEqual(stageScore, { label: 'NEW BEST', timeMs: 18426, previous: 21803, improvementMs: 3377 });
  const meta = resultMeta({ spec, stageLabel: 'COURSE 09', mode: 'cleaning', mono: false, stageScore });
  assert.match(meta.shareText, /Bench Switch .*00:18\.426 · NEW BEST · Improved by 3\.377s/);
  assert.equal(p.recordStage(spec.id, false, 18426).label, 'BEST MATCHED');
  assert.equal(p.recordStage(spec.id, false, 18425.9).label, 'BEST MATCHED');
  assert.equal(p.recordStage(spec.id, false, 18427).behindMs, 1);
  assert.equal(p.recordStage(spec.id, false, 18425).improvementMs, 1);
  assert.equal(p.recordStage(spec.id, true, 24000).label, 'FIRST CLEAR');
  assert.equal((await fresh()).getBest(spec.id, 'cleaning', false), 18425);
});

test('all five courses only accumulate active stage clocks, in order, and save on completion', async () => {
  storage();
  const p = await fresh();
  assert.deepEqual(RUNS.map(run => run.range), ['01-06', '07-12', '13-18', '19-24', '01-24']);
  assert.deepEqual(RUNS.slice(0, 4).flatMap(run => run.levels), COURSE_LEVELS);
  for (const course of RUNS) {
    let run = startRun(course, true);
    assert.throws(() => finishStage(run, course.levels[1], { timeMs: 100 }, { perfect: false }));
    const first = run;
    for (const [i, spec] of course.levels.entries()) {
      assert.equal(p.recordRun(run), null);
      assert.equal(p.getRunBest(course, true), null);
      assert.equal(nextStage(run), spec);
      const timer = createTimer();
      const begin = 123456 * (i + 1);
      timer.start(begin);
      timer.stop(begin + 1001.25);
      run = finishStage(run, spec, { timeMs: Math.round(timer.elapsed()) }, { perfect: true });
      assert.equal(run.totalMs, 1001 * (i + 1));
    }
    assert.equal(first.splits.length, 0);
    assert.equal(first.totalMs, 0);
    assert.equal(nextStage(run), undefined);
    const runScore = p.recordRun(run);
    assert.equal(runScore.label, 'FIRST CLEAR');
    const meta = resultMeta({ run, runScore, mode: 'cleaning', mono: true });
    assert.equal(meta.title, course.title);
    assert.equal(meta.count, course.levels.length + ' STAGES');
    assert(meta.perfect);
    assert(meta.shareText.includes(formatResult(run.totalMs)));
    assert.equal(p.getRunBest(course, false), null);
    assert.equal(p.getBest(course.levels.at(-1).id, 'cleaning', true), null);
    assert.equal(p.getRunBest(course, true), run.totalMs);
    assert.equal(p.getRunBest({ ...course, levels: course.levels.toReversed() }, true), null);
    let faster = startRun(course, true);
    for (const spec of course.levels) faster = finishStage(faster, spec, { timeMs: 1000 }, { perfect: false });
    const improved = p.recordRun(faster);
    assert.equal(improved.improvementMs, course.levels.length);
    const card = resultMeta({ run: faster, runScore: improved, mode: 'cleaning', mono: true });
    assert(!card.perfect);
    assert.match(card.shareText, /NEW BEST · Improved by 0\.0(06|24)s/);
    assert.equal(p.recordRun(run).behindMs, course.levels.length);
  }
  const again = await fresh();
  assert.equal(again.getRunBest(RUNS[4], true), 24000);
  again.resetAllProgress();
  assert.equal(again.getRunBest(RUNS[4], true), null);
});

test('Perfect Neat is isolated by mode and layout and survives reload until reset', async () => {
  storage({ [PROGRESS + 'initial:perfect:course-21@2:cleaning:mono']: '1' });
  const p = await fresh();
  assert(!p.hasPerfect('course-21', 'cleaning'));
  p.savePerfect('course-21', 'cleaning');
  p.savePerfect('cable-tray', 'routing');
  const again = await fresh();
  assert(!again.hasPerfect('course-21', 'plugging'));
  assert(again.hasPerfect('course-21', 'cleaning'));
  assert(again.hasPerfect('cable-tray', 'routing'));
  assert(!again.isCourseCleared('course-21'));
  again.resetAllProgress();
  assert(!again.hasPerfect('course-21', 'cleaning'));
  assert(!again.hasPerfect('cable-tray', 'routing'));
});

test('bonus clears are independent of regular play, palette, layout and reset', async () => {
  const prior = PROGRESS + 'initial:course-21@2:cleaning:color:998';
  const { store } = storage({ [prior]: '1' });
  const p = await fresh();
  assert(p.isCourseCleared('course-21'));
  assert.equal(p.getBest('course-21', 'cleaning', false), null);
  assert(p.saveBest('course-21', 'cleaning', false, 3010));
  assert(store.has(prior));
  assert(store.has(PROGRESS + 'initial:course-21@3:cleaning:color:3010'));
  p.saveBonus('course-05', true);
  p.saveBonus('cable-tray', false);
  const again = await fresh();
  assert(again.hasBonus('course-05', true));
  assert(!again.hasBonus('course-05', false));
  assert(!again.isCourseCleared('course-05'));
  assert(again.hasBonus('cable-tray', false));
  assert(!again.hasBonus('cable-tray', true));
  assert.equal(again.totalCleared(), 0);
  again.resetAllProgress();
  assert(!again.hasBonus('course-05', true));
  assert(!again.hasBonus('cable-tray', false));
});

test('malformed legacy levels and mode buckets cannot block a new record', async () => {
  for (const levels of [null, { 'easy-01': { cleaning: 5 } }]) {
    storage({ [LEGACY_PROGRESS]: legacyProgress(levels) });
    const p = await fresh();
    assert.equal(p.getBest('easy-01', 'cleaning', false), null);
    assert.equal(p.isCleared('easy-01'), false);
    assert.equal(p.totalCleared(), 0);
    assert.equal(p.isTierUnlocked('easy'), true);
    assert.equal(p.saveBest('easy-01', 'cleaning', false, 12345), true);
    assert.equal(p.getBest('easy-01', 'cleaning', false), 12345);
  }
});

test('migration retains clears and only comparable times, including preview records', async () => {
  const progress = legacyProgress({
    'easy-01': { cleaning: { color: 12345, mono: 'junk' }, plugging: [1, 2] },
    'easy-02': { cleaning: { color: 3000 } },
    'easy-02@2': { cleaning: { mono: 4000 } },
    'easy-03': { plugging: { color: true, mono: -5 } },
    'easy-04': null,
    'course-04': { cleaning: { color: 2000.3 } },
    unknown: { cleaning: { color: 10 } },
  });
  const { store } = storage({ [LEGACY_PROGRESS]: progress });
  const p = await fresh();
  assert.equal(p.getBest('easy-01', 'cleaning', false), null);
  assert.equal(p.isCourseCleared('easy-01'), true);
  assert.equal(p.isClearedBucket('easy-01', 'cleaning', true), false);
  assert.equal(p.getBest('easy-02', 'cleaning', false), null);
  assert.equal(p.getBest('easy-02', 'cleaning', true), 4000);
  assert.equal(p.isClearedBucket('easy-03', 'plugging', false), true);
  assert.equal(p.isCourseCleared('easy-03'), false);
  assert.equal(p.isClearedBucket('easy-03', 'plugging', true), false);
  assert.equal(p.isCleared('easy-04'), false);
  assert.equal(p.getBest('course-04', 'cleaning', false), 2000);
  assert.equal(p.isCleared('unknown'), false);
  assert.equal(store.get(LEGACY_PROGRESS), progress);

  p.saveBest('course-04', 'cleaning', false, 1500);
  const again = await fresh();
  assert.equal(again.getBest('course-04', 'cleaning', false), 1500);
  assert(![...store.keys()].some(key => key.startsWith(PROGRESS) && key.endsWith('course-04:cleaning:color:2000')));
});

test('invalid storage and settings values are repaired without editing v1', async () => {
  // vsf-ignore Intentionally malformed JSON for the storage parser.
  storage({ [LEGACY_PROGRESS]: '{{{not json', [LEGACY_SETTINGS]: '[[[' });
  const p = await fresh();
  assert.equal(p.totalCleared(), 0);
  assert.deepEqual(p.getSettings(), { sound: true, labels: true, tags: true, monochrome: false });

  const legacy = JSON.stringify({ sound: 'yes', labels: false, tags: 0 });
  const { store } = storage({ [LEGACY_SETTINGS]: legacy });
  const q = await fresh();
  assert.deepEqual(q.getSettings(), { sound: true, labels: false, tags: true, monochrome: false });
  assert.deepEqual(q.updateSettings({ sound: false, labels: 'junk', extra: false }), {
    sound: false, labels: false, tags: true, monochrome: false,
  });
  assert.equal(store.get(LEGACY_SETTINGS), legacy);
  assert.deepEqual((await fresh()).getSettings(), { sound: false, labels: false, tags: true, monochrome: false });
});

test('cable color defaults to color for existing settings and persists across progress reset', async () => {
  storage({ [SETTINGS + 'initial']: JSON.stringify({ sound: false, labels: true, tags: true }) });
  const p = await fresh();
  assert.equal(p.getSettings().monochrome, false);
  p.updateSettings({ monochrome: true });
  p.resetAllProgress();
  const again = await fresh();
  assert.equal(again.getSettings().monochrome, true);
  assert.equal(again.updateSettings({ monochrome: 'false' }).monochrome, true);
  again.updateSettings({ monochrome: false });
  assert.equal((await fresh()).getSettings().monochrome, false);
});

test('revised course boards retain clears and separate old and current best times', async () => {
  const firstLayout = PROGRESS + 'initial:course-13:cleaning:color:800';
  const { store } = storage({ [firstLayout]: '1' });
  const p = await fresh();
  assert.equal(p.isCourseCleared('course-13'), true);
  assert.equal(p.getBest('course-13', 'cleaning', false), null);
  assert.equal(p.saveBest('course-13', 'cleaning', false, 1300), true);
  assert.equal(p.getBest('course-13', 'cleaning', false), 1300);
  assert.equal(store.get(firstLayout), '1');
});

test('reset stays reset on reload even when legacy progress still exists', async () => {
  const legacy = legacyProgress({ 'easy-01': { cleaning: { color: 30 } } });
  const { store } = storage({ [LEGACY_PROGRESS]: legacy });
  const p = await fresh();
  p.saveBest('easy-05', 'cleaning', true, 61000);
  p.markCleared('easy-05', 'plugging', false);
  const second = await fresh();
  assert.equal(second.getBest('easy-05', 'cleaning', true), 61000);
  assert.equal(second.isClearedBucket('easy-05', 'plugging', false), true);
  assert.equal(second.getBest('easy-05', 'plugging', false), null);
  second.resetAllProgress();
  assert.equal(p.totalCleared(), 0);
  assert.equal((await fresh()).totalCleared(), 0);
  assert.equal(store.get(LEGACY_PROGRESS), legacy);
});

test('two tabs writing before either has observed the other keep both records', async () => {
  const { mock } = storage();
  const first = await fresh();
  const second = await fresh();
  mock.beforeWrite = (key) => {
    if (!key.endsWith('easy-01:cleaning:color:1600')) return;
    mock.beforeWrite = null;
    assert.equal(second.saveBest('easy-02', 'cleaning', false, 800), true);
  };
  assert.equal(first.saveBest('easy-01', 'cleaning', false, 1600), true);
  assert.equal(second.getBest('easy-01', 'cleaning', false), 1600);
  assert.equal(first.getBest('easy-02', 'cleaning', false), 800);
});

test('overlapping writes to the same record bucket keep the faster time in either order', async () => {
  for (const [outer, inner] of [[1600, 700], [700, 1600]]) {
    const { mock } = storage();
    const first = await fresh();
    const second = await fresh();
    mock.beforeWrite = (key) => {
      if (!key.endsWith('easy-01:cleaning:color:' + outer)) return;
      mock.beforeWrite = null;
      assert.equal(second.saveBest('easy-01', 'cleaning', false, inner), true);
    };
    assert.equal(first.saveBest('easy-01', 'cleaning', false, outer), outer < inner);
    assert.equal(first.getBest('easy-01', 'cleaning', false), 700);
    assert.equal(second.getBest('easy-01', 'cleaning', false), 700);
    assert.equal(second.getBest('easy-01', 'cleaning', true), null);
  }
});

test('a reset during a save isolates the old generation', async () => {
  const { mock } = storage();
  const first = await fresh();
  const second = await fresh();
  mock.beforeWrite = (key) => {
    if (!key.endsWith('easy-01:cleaning:color:950')) return;
    mock.beforeWrite = null;
    second.resetAllProgress();
  };
  assert.equal(first.saveBest('easy-01', 'cleaning', false, 950), false);
  assert.equal((await fresh()).getBest('easy-01', 'cleaning', false), null);
  assert.equal(second.getBest('easy-01', 'cleaning', false), null);
});

test('a storage write failure falls back to in-memory records and reports that status', async () => {
  const { mock } = storage();
  const p = await fresh();
  mock.beforeWrite = () => { throw new Error('quota reached'); };

  assert.equal(p.saveBest('easy-01', 'cleaning', false, 950), true);
  assert.equal(p.getBest('easy-01', 'cleaning', false), 950);
  let run = startRun(RUNS[0], true);
  for (const spec of run.course.levels) run = finishStage(run, spec, { timeMs: 500 }, { perfect: true });
  assert.equal(p.recordRun(run).label, 'FIRST CLEAR');
  assert.equal(p.getRunBest(RUNS[0], true), 3000);
  p.savePerfect('easy-01', 'cleaning');
  assert(p.hasPerfect('easy-01', 'cleaning'));
  assert.equal(p.isProgressPersistent(), false);
  assert.equal(p.isCourseCleared('easy-01'), true);
  p.resetAllProgress();
  assert.equal(p.isCourseCleared('easy-01'), false);
  assert.equal(p.isProgressPersistent(), false);
});
