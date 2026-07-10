/**
 * Storage-corruption regression suite (Node):
 *   node scripts/test-storage.mjs
 *
 * localStorage is user-editable; every case below previously crashed the
 * level select (TypeError on null levels) or silently swallowed a win
 * (property write on a primitive bucket). progress.js must survive ANY
 * stored garbage and preserve whatever valid values exist.
 *
 * Each case imports a fresh module instance via a query-string cache-buster.
 */

const store = new Map();
globalThis.localStorage = {
  getItem: (k) => store.get(k) ?? null,
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
};

const PROGRESS_KEY = 'neatcable.progress.v1';
const SETTINGS_KEY = 'neatcable.settings.v1';

let caseId = 0;
async function fresh() {
  caseId++;
  return import(`../src/storage/progress.js?case=${caseId}`);
}

let failures = 0;
function assert(cond, msg) {
  if (!cond) {
    failures++;
    console.error('  FAIL', msg);
  }
}

// ---- 1. levels: null passes typeof-object checks — must not crash ----------
{
  store.clear();
  store.set(PROGRESS_KEY, JSON.stringify({ v: 1, levels: null }));
  const p = await fresh();
  assert(p.getBest('easy-01', 'cleaning', false) === null, 'null-levels: getBest returns null');
  assert(p.isCleared('easy-01') === false, 'null-levels: isCleared false');
  assert(p.totalCleared() === 0, 'null-levels: totalCleared 0');
  assert(p.isTierUnlocked('easy') === true, 'null-levels: easy unlocked');
  console.log('ok  levels:null survives');
}

// ---- 2. primitive bucket — saveBest must repair the slot, not throw ---------
{
  store.clear();
  store.set(PROGRESS_KEY, JSON.stringify({ v: 1, levels: { 'easy-01': { cleaning: 5 } } }));
  const p = await fresh();
  const rec = p.saveBest('easy-01', 'cleaning', false, 12345);
  assert(rec === true, 'primitive bucket: first save is a record');
  assert(p.getBest('easy-01', 'cleaning', false) === 12345, 'primitive bucket: value persisted');
  assert(p.isCleared('easy-01') === true, 'primitive bucket: now cleared');
  console.log('ok  primitive bucket repaired by saveBest');
}

// ---- 3. mixed garbage — valid entries preserved, junk dropped ----------------
{
  store.clear();
  store.set(PROGRESS_KEY, JSON.stringify({
    v: 1,
    levels: {
      'easy-01': { cleaning: { color: 12345, mono: 'junk' }, plugging: [1, 2] },
      'easy-02': 'trash',
      'easy-03': { plugging: { color: true, mono: -5 } },
      'easy-04': null,
    },
  }));
  const p = await fresh();
  assert(p.getBest('easy-01', 'cleaning', false) === 12345, 'mixed: valid time preserved');
  assert(p.getBest('easy-01', 'cleaning', true) === null, 'mixed: junk mono dropped');
  assert(p.isCleared('easy-02') === false, 'mixed: string level dropped');
  assert(p.isClearedBucket('easy-03', 'plugging', false) === true, 'mixed: true clear preserved');
  assert(p.getBest('easy-03', 'plugging', true) === null, 'mixed: negative time dropped');
  assert(p.isCleared('easy-04') === false, 'mixed: null level dropped');
  console.log('ok  mixed garbage sanitized, valid values kept');
}

// ---- 4. settings garbage — booleans coerce to defaults ------------------------
{
  store.clear();
  store.set(SETTINGS_KEY, JSON.stringify('banana'));
  let p = await fresh();
  let s = p.getSettings();
  assert(s.sound === true && s.labels === true && s.tags === true, 'settings: string payload → defaults');

  store.set(SETTINGS_KEY, JSON.stringify({ sound: 'yes', labels: false, tags: 0 }));
  p = await fresh();
  s = p.getSettings();
  assert(s.sound === true, 'settings: non-boolean sound → default');
  assert(s.labels === false, 'settings: valid boolean respected');
  assert(s.tags === true, 'settings: non-boolean tags → default');
  console.log('ok  settings coercion');
}

// ---- 5. unparseable JSON — clean defaults -------------------------------------
{
  store.clear();
  store.set(PROGRESS_KEY, '{{{not json');
  store.set(SETTINGS_KEY, '[[[');
  const p = await fresh();
  assert(p.totalCleared() === 0, 'broken JSON: empty progress');
  assert(p.getSettings().sound === true, 'broken JSON: default settings');
  console.log('ok  unparseable JSON falls back');
}

// ---- 6. round-trip: writes survive a fresh load --------------------------------
{
  store.clear();
  let p = await fresh();
  p.saveBest('easy-05', 'cleaning', true, 61000);
  p.markCleared('easy-05', 'plugging', false);
  p = await fresh();
  assert(p.getBest('easy-05', 'cleaning', true) === 61000, 'roundtrip: timed best persisted');
  assert(p.isClearedBucket('easy-05', 'plugging', false) === true, 'roundtrip: untimed clear persisted');
  assert(p.getBest('easy-05', 'plugging', false) === null, 'roundtrip: untimed clear is not a time');
  p.resetAllProgress();
  assert(p.totalCleared() === 0, 'roundtrip: reset clears');
  console.log('ok  write/read round-trip');
}

if (failures) {
  console.error(`\n${failures} failure(s)`);
  process.exit(1);
}
console.log('\nAll storage-corruption tests passed.');
