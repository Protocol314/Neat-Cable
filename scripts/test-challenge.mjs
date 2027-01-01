import assert from 'node:assert/strict';
import { test } from 'node:test';
import { COURSE_LEVELS } from '../src/config/levels.js';
import { RUNS } from '../src/game/runs.js';
import { TRAY_CHALLENGE } from '../src/game/modes.js';
import { dailySpec } from '../src/gen/dailyChallenge.js';
import { parseChallenge, challengeUrl, targetDelta } from '../src/share/challengeLink.js';
import { initialBoard, sceneView } from '../src/share/capture.js';
import { resultMeta } from '../src/ui/resultMeta.js';

const stageScore = { timeMs: 18426 };
const hashOf = result => new URL(challengeUrl(result)).hash;
const cleaning = { spec: COURSE_LEVELS[8], mode: 'cleaning', mono: true, stageScore };

test('all 24 stages round-trip their board, mode and palette without accepting a supplied best', () => {
  for (const spec of COURSE_LEVELS) {
    for (const mono of [true, false]) {
      for (const mode of ['cleaning', 'plugging', ...(spec.intro ? ['practice'] : [])]) {
        const score = mode === 'cleaning' ? stageScore : null;
        const url = new URL(challengeUrl({ spec, mode, mono, stageScore: score }));
        assert.equal(url.origin, 'https://neat-cable.jtech-co.workers.dev');
        assert.equal(url.search, '');
        const challenge = parseChallenge(url.hash);
        assert.deepEqual(challenge, { spec, mode, mono, targetMs: score?.timeMs ?? null, course: null });
      }
    }
  }
  assert.equal(challengeUrl({ ...cleaning, mixed: true }), null);
  const bonus = { spec: TRAY_CHALLENGE, mode: 'routing', mono: false };
  assert.deepEqual(parseChallenge(hashOf(bonus)), { ...bonus, targetMs: null, course: null });
});

test('targets are compared with the player’s own time and only the new result is reshared', () => {
  const challenge = parseChallenge(hashOf(cleaning));
  for (const delta of [-500, 0, 500]) {
    const timeMs = stageScore.timeMs + delta;
    const attempt = { ...cleaning, challenge, stageScore: { timeMs } };
    assert.equal(targetDelta(attempt), delta);
    assert.equal(parseChallenge(hashOf(attempt)).targetMs, timeMs);
  }
  assert.equal(targetDelta(cleaning), null);
  assert.equal(parseChallenge(hashOf({ ...cleaning, stageScore: { timeMs: 0 } })).targetMs, 0);
});

test('a run link starts at its first stage and compares only the final total', () => {
  for (const course of RUNS) {
    const run = { course };
    const result = { ...cleaning, spec: course.levels.at(-1), run, runScore: { timeMs: 88000 } };
    const challenge = parseChallenge(hashOf(result));
    assert.equal(challenge.course, course);
    assert.equal(challenge.spec, course.levels[0]);
    assert.equal(challenge.targetMs, 88000);
    assert.equal(targetDelta({ challenge, stageScore }), null);
    assert.equal(targetDelta({ challenge, stageScore, runScore: { timeMs: 88001 } }), 1);
    assert.equal(parseChallenge(hashOf({ ...result, runScore: null })).course, null);
  }
});

test('a daily link replays its own date after rollover and rejects future or impossible dates', () => {
  const spec = dailySpec('2028-02-29');
  const result = { ...cleaning, spec, streak: 3 };
  const fragment = hashOf(result);
  assert.deepEqual(parseChallenge(fragment, '2028-03-01').spec, spec);
  assert.equal(parseChallenge(fragment, '2028-02-28'), null);
  assert.equal(parseChallenge(fragment.replace('2028', '2027'), '2028-03-01'), null);
  assert.match(resultMeta(result).shareText, /DAILY · 2028-02-29.*3 DAY STREAK/);
});

test('invalid fields, old layouts, arbitrary identifiers and injected text fail closed', () => {
  const valid = hashOf(cleaning);
  for (const bad of [
    '', null, valid + '/extra', valid + '?url=https://example.com', valid + ' '.repeat(160),
    valid.replace('v1', 'v2'), valid.replace('/2/', '/1/'),
    valid.replace('mono', '%3Cscript%3E'), valid.replace('mono', 'mixed'),
    valid.replace('cleaning', 'plugging'), valid.replace('cleaning', 'view'),
    valid.replace('cleaning', 'practice').replace('18426', '-'),
    valid.replace(cleaning.spec.id, 'hard-10'), valid.replace('stage', '__proto__'),
    ...['NaN', '1e3', '-1', '1.5', '86400001', '0001', 'Infinity'].map(t => valid.replace('18426', t)),
  ]) assert.equal(parseChallenge(bad), null, bad);
});

test('comparison frames contain both complete layouts and all cable curves', () => {
  globalThis.Path2D ??= class Path2D { moveTo() {} bezierCurveTo() {} };
  for (const spec of COURSE_LEVELS) {
    const a = initialBoard(spec, 'cleaning', false);
    const b = initialBoard(spec, 'plugging', true);
    const frame = sceneView([a, b], 532 / 408);
    assert.deepEqual(frame, sceneView([b, a], 532 / 408));
    for (const game of [a, b]) {
      for (const cable of game.level.cables) {
        for (const p of cable.particles) {
          assert(p.x >= frame.x && p.x <= frame.x + frame.w && p.y >= frame.y && p.y <= frame.y + frame.h);
        }
      }
    }
  }
});
