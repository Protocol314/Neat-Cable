/** localStorage migration, recovery, and multi-tab save regressions. */
import assert from 'node:assert/strict';
import { test } from 'node:test';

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
  assert.equal(p.isProgressPersistent(), false);
  assert.equal(p.isCourseCleared('easy-01'), true);
  p.resetAllProgress();
  assert.equal(p.isCourseCleared('easy-01'), false);
  assert.equal(p.isProgressPersistent(), false);
});
