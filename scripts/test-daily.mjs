import assert from 'node:assert/strict';
import { test } from 'node:test';
import { COURSE_LEVELS } from '../src/config/levels.js';
import { dailySpec, isDailyDate, utcDay } from '../src/gen/dailyChallenge.js';
import { levelGen } from '../src/gen/levelGen.js';
import { assertMobileInputs, solveCleaning } from './course-checks.mjs';

const dateAt = i => utcDay(new Date(Date.UTC(2000, 0, 1 + i)));

test('daily dates change at midnight UTC and reject malformed or impossible calendar dates', () => {
  assert.equal(utcDay(new Date('2028-03-01T08:59:59.999+09:00')), '2028-02-29');
  assert.equal(utcDay(new Date('2028-03-01T09:00:00+09:00')), '2028-03-01');
  for (const day of ['2000-01-01', '2028-02-29', '2099-12-31']) assert(isDailyDate(day));
  for (const day of [undefined, null, 20280101, ['2028-01-01'], '2027-02-29', '2028-04-31', '2028-00-01',
    '2028-10-00', '2028-1-01', '2028-01-01\n', '2028-01-01T00:00Z', '1999-12-31', '2100-01-01']) {
    assert(!isDailyDate(day));
    assert.equal(dailySpec(day), null);
  }
});

test('every date uses one of the tested pairs and never mutates the course', () => {
  const original = structuredClone(COURSE_LEVELS);
  const pairs = new Set();
  let previous;
  for (let i = 0; i < 36525; i++) {
    const day = dateAt(i);
    const spec = dailySpec(day);
    assert.equal(spec.id, 'daily-' + day);
    assert.equal(spec.dailyDate, day);
    assert.equal(spec.recordRevision, 1);
    const pair = spec.sceneTemplateId + '/' + spec.seed;
    if (i < 128) pairs.add(pair);
    else assert(pairs.has(pair), day);
    assert.notEqual(spec.sceneTemplateId, previous);
    previous = spec.sceneTemplateId;
  }
  assert.equal(pairs.size, 128);
  assert.deepEqual(COURSE_LEVELS, original);
});

test('all 128 daily boards are distinct, solvable and tappable at mobile sizes', () => {
  const topologies = new Set();
  const sizes = new Set();
  for (let i = 0; i < 128; i++) {
    const day = dateAt(i);
    const spec = dailySpec(day);
    const level = levelGen(spec, 'cleaning', false);
    const retry = levelGen(dailySpec(day), 'cleaning', true);
    assert.deepEqual(level.cables, retry.cables, day + ' same wiring in MONO');
    assert.equal(level.cables.length, spec.cableCount, day);
    assert(spec.cableCount >= 5 && spec.cableCount <= 10);
    sizes.add(spec.cableCount);
    const wires = level.cables.map(c => c.portAId + '>' + c.portBId).sort();
    topologies.add(spec.sceneTemplateId + '/' + wires.join(','));
    assertMobileInputs(spec, 'cleaning');
    assert.equal(solveCleaning(spec), spec.scrambleCycle > 0 ? 1 : 0, day);
  }
  assert.equal(topologies.size, 128);
  assert.equal(Math.min(...sizes), 5);
  assert.equal(Math.max(...sizes), 10);
});
