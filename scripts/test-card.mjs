import assert from 'node:assert/strict';
import test from 'node:test';
import { PATCH_BOARDS } from '../src/config/workshops.js';
import { COURSE_LEVELS } from '../src/config/levels.js';
import { TRAY_CHALLENGE } from '../src/game/modes.js';
import { RUNS } from '../src/game/runs.js';
import { compareTime } from '../src/game/timer.js';
import { RESULT_SCENE_SIZE } from '../src/share/capture.js';
import { buildResultCard } from '../src/ui/shareCard.js';

// Record drawing commands without depending on fonts or a native canvas.
async function render(data) {
  const text = [], windows = [];
  const gradient = () => ({ addColorStop() {} });
  const context = {
    createLinearGradient: gradient, createRadialGradient: gradient,
    save() {}, restore() {}, beginPath() {}, closePath() {}, clip() {},
    arc() {}, arcTo() {}, moveTo() {}, lineTo() {}, rect() {},
    fill() {}, stroke() {}, fillRect() {}, strokeRect() {},
    drawImage(scene, x, y, w, h) { windows.push({ scene, x, y, w, h }); },
    fillText(value) { text.push(value); },
  };
  const beforeCanvas = {}, playCanvas = {};
  const original = globalThis.document;
  globalThis.document = { createElement: () => ({ getContext: () => context }) };
  try {
    const card = await buildResultCard({ beforeCanvas, playCanvas, ...data });
    assert.equal(card.width, 1200);
    assert.equal(card.height, 900);
    const [left, right] = windows;
    assert.equal(windows.length, 2);
    assert.equal(left.scene, beforeCanvas);
    assert.equal(right.scene, playCanvas);
    assert(left.x + left.w < right.x && right.x + right.w < card.width);
    assert.equal(left.y, right.y);
    for (const { w, h } of windows) assert.deepEqual({ w, h }, RESULT_SCENE_SIZE);
    assert(text.includes('BEFORE') && text.includes('AFTER'));
    return text.join('\n');
  } finally {
    if (original === undefined) delete globalThis.document;
    else globalThis.document = original;
  }
}

const result = {
  spec: COURSE_LEVELS[8], mode: 'cleaning', stageLabel: 'COURSE 09', mono: true,
  precision: { perfect: true }, stageScore: compareTime(18426, 21803, 18426),
};

test('comparison card keeps the stage, palette, millisecond time and personal improvement', async () => {
  const text = await render(result);
  for (const label of ['COURSE 09', 'Bench Switch', 'MONO', 'PERFECT NEAT!', '00:18.426', 'NEW BEST', 'IMPROVED 3.377s']) {
    assert(text.includes(label), label);
  }
});

test('workshop cards keep their room, board, cable count, palette and exact time', async () => {
  for (const spec of PATCH_BOARDS) {
    const text = await render({ ...result, spec, mode: 'patch' });
    for (const label of [spec.roomTitle.toUpperCase(), 'WORKSHOP ' + spec.code, spec.title,
      spec.cableCount + ' CABLES', 'PATCH · MONO', '00:18.426', 'PERFECT NEAT!']) assert(text.includes(label), label);
    assert.doesNotMatch(text, /COURSE 09/);
  }
});

test('daily cards identify the puzzle date and distinguish live streaks from replays', async () => {
  const daily = { ...result, spec: { ...result.spec, dailyDate: '2026-03-01' } };
  const text = await render({ ...daily, streak: 7 });
  assert.match(text, /DAILY CHALLENGE/);
  assert.match(text, /2026-03-01/);
  assert.match(text, /7-DAY STREAK/);
  const replay = await render({ ...daily, streak: null });
  assert.match(replay, /DAILY REPLAY/);
  assert.doesNotMatch(replay, /STREAK/);
});

test('run card labels the pictured final stage and displays the aggregate time', async () => {
  const course = RUNS.at(-1);
  const run = { course, splits: course.levels.map(() => ({ precision: { perfect: false } })) };
  const text = await render({ ...result, spec: course.levels.at(-1), run, runScore: compareTime(131007, null, 131007) });
  assert.match(text, /FINAL STAGE 24 · Cold Start Audit/);
  assert.match(text, /Full Run/);
  assert.match(text, /02:11\.007/);
  assert.doesNotMatch(text, /00:18\.426|PERFECT NEAT!/);
});

test('Cable Tray and untimed stages preserve their completion status on the new card', async () => {
  for (const [mode, label] of [['routing', '4/4 CLIPPED'], ['practice', 'COMPLETE'], ['plugging', 'ALL LINKED']]) {
    const text = await render({
      spec: mode === 'routing' ? TRAY_CHALLENGE : COURSE_LEVELS[0],
      stageLabel: mode === 'routing' ? 'BONUS' : 'COURSE 01', mode,
    });
    assert(text.includes(label));
    assert.doesNotMatch(text, /NEW BEST|IMPROVED/);
  }
});
