/** Release course contracts and solve paths using the same selection API as the game. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setSoundEnabled } from '../src/audio/sfx.js';
import { CONNECTORS } from '../src/config/connectors.js';
import { COURSE_LEVELS, LEVELS, getLevel, nextLevel } from '../src/config/levels.js';
import { createCamera } from '../src/engine/camera.js';
import { attachInput, GRAB_PX } from '../src/engine/input.js';
import { loadLevel } from '../src/game/level.js';
import { levelGen } from '../src/gen/levelGen.js';

globalThis.window = new EventTarget();
globalThis.Path2D ??= class Path2D { moveTo() {} bezierCurveTo() {} };
setSoundEnabled(false);

function startStage(t, levelId, mode = 'cleaning') {
  const game = loadLevel(getLevel(levelId), mode, false);
  const input = attachInput({ canvas: new EventTarget(), game });
  t.after(input.dispose);
  return { game, input };
}

function routeCable(game, input, cable) {
  assert.equal(input.selectConnector(cable, 1), true);
  return input.selectPort(game.portsById.get(cable.portBId));
}

test('the intro course teaches one operation at a time and restarts deterministically', () => {
  const intro = LEVELS.filter((level) => level.intro);
  assert.deepEqual(intro.map(({ id, cableCount, intro: lesson }) => [id, cableCount, lesson]), [
    ['easy-01', 1, 'connect'],
    ['easy-02', 2, 'match-labels'],
    ['easy-03', 3, 'free-port'],
  ]);
  for (const spec of intro) {
    const first = levelGen(spec, 'cleaning', false);
    const retry = levelGen(spec, 'cleaning', false);
    assert.deepEqual(retry, first, spec.id + ' retry has the same layout and connections');
  }
});

test('First Boot clears in one connection', (t) => {
  const { game, input } = startStage(t, 'easy-01');
  const [cable] = game.level.cables;
  assert.equal(cable.ends[1].seatedPortId, null);
  assert.equal(routeCable(game, input, cable), 'correct');
  assert.equal(game.winStatus().won, true);
});

test('the second stage distinguishes two free sockets of the same type by ID', (t) => {
  const { game, input } = startStage(t, 'easy-02');
  const [first, second] = game.level.cables;
  const target = game.portsById.get(first.portBId);
  const other = game.portsById.get(second.portBId);
  assert.equal(first.type, second.type);
  assert.notEqual(target.label, other.label);
  assert.equal(target.occupiedBy, null);
  assert.equal(other.occupiedBy, null);
  for (const cable of [first, second]) assert.equal(cable.ends[1].seatedPortId, null);

  assert.equal(input.selectConnector(first, 1), true);
  assert.equal(input.selectPort(other), 'wrong');
  assert.equal(game.winStatus().seated, 0);
  assert.equal(routeCable(game, input, first), 'correct');
  assert.equal(routeCable(game, input, second), 'correct');
  assert.equal(game.winStatus().won, true);
});

test('the third stage requires freeing a target occupied by the wrong end', (t) => {
  const { game, input } = startStage(t, 'easy-03');
  const wronglySeated = game.level.cables.filter((cable) => cable.ends[1].seatedPortId);
  assert.equal(wronglySeated.length, 1);
  const [blocker] = wronglySeated;
  const blockedPort = game.portsById.get(blocker.ends[1].seatedPortId);
  assert(blockedPort);
  const blockedCable = game.cablesById.get(blockedPort.correctCableId);
  assert(blockedCable);
  assert.notEqual(blockedCable, blocker);
  assert.equal(blockedCable.portBId, blockedPort.id);
  assert.equal(blockedCable.ends[1].seatedPortId, null);
  assert.equal(game.portsById.get(blocker.portBId).occupiedBy, null);
  assert.equal(routeCable(game, input, blockedCable), 'reject');
  assert.equal(blockedPort.occupiedBy, blocker.id);

  assert.equal(input.selectConnector(blocker, 1), true);
  assert.equal(input.detachSelection(), true);
  assert.equal(blockedPort.occupiedBy, null);
  for (const cable of game.level.cables) assert.equal(routeCable(game, input, cable), 'correct');
  assert.equal(game.winStatus().won, true);
});

test('the revised course keeps old clears without comparing old best times', async () => {
  const storageKey = 'neatcable.progress.v1';
  const legacy = {
    v: 1,
    levels: {
      'easy-01': { cleaning: { color: 800, mono: null } },
      'easy-02': { cleaning: { color: 500, mono: null }, plugging: { color: true, mono: null } },
    },
  };
  const values = new Map([[storageKey, JSON.stringify(legacy)]]);
  globalThis.localStorage = {
    get length() { return values.size; },
    key: (index) => [...values.keys()][index] ?? null,
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => { values.set(key, value); },
    removeItem: (key) => values.delete(key),
  };

  const { getBest, isCleared, isClearedBucket, isCourseCleared, saveBest } = await import('../src/storage/progress.js');
  assert.equal(getBest('easy-01', 'cleaning', false), null);
  assert.equal(isCourseCleared('easy-01'), true);
  assert.equal(getBest('easy-02', 'cleaning', false), null);
  assert.equal(isCleared('easy-02'), true);
  assert.equal(isCourseCleared('easy-02'), false);
  assert.equal(isClearedBucket('easy-02', 'plugging', false), true);
  assert.equal(saveBest('easy-02', 'cleaning', false, 1200), true);
  assert.equal(saveBest('easy-02', 'cleaning', false, 1700), false);
  assert.equal(getBest('easy-02', 'cleaning', false), 1200);

  assert.deepEqual(JSON.parse(values.get(storageKey)), legacy);
  assert.equal(values.get('neatcable.progress.v2:initial:easy-02@2:cleaning:color:1200'), '1');
});

test('the 24-stage course has six stages per group in increasing order', () => {
  assert.equal(COURSE_LEVELS.length, 24);
  assert.deepEqual(COURSE_LEVELS.slice(0, 3), LEVELS.slice(0, 3));
  for (const [offset, group] of ['desk', 'maker', 'rack', 'research'].entries()) {
    const chapter = COURSE_LEVELS.slice(offset * 6, (offset + 1) * 6);
    assert(chapter.every(({ courseGroup }) => (courseGroup || 'desk') === group));
    assert(chapter.every((stage, index) => index === 0 || stage.cableCount >= chapter[index - 1].cableCount));
  }
  assert.equal(COURSE_LEVELS.at(-1).cableCount, 20);
  assert.equal(LEVELS.length, 50);
  assert.equal(nextLevel('easy-03').id, 'easy-04');
  for (const [index, level] of COURSE_LEVELS.entries()) {
    assert.equal(level.index, index + 1);
    assert.equal(getLevel(level.id), level);
  }
});

test('course boards after First Boot leave room for separate socket bezels', () => {
  for (const spec of COURSE_LEVELS.slice(1)) {
    const { ports } = levelGen(spec, 'cleaning', false);
    for (const [index, port] of ports.entries()) {
      const shape = CONNECTORS[port.type].port;
      for (const other of ports.slice(index + 1)) {
        const otherShape = CONNECTORS[other.type].port;
        const overlapsX = Math.abs(port.x - other.x) < (shape.w + otherShape.w) / 2 + 6;
        const overlapsY = Math.abs(port.y - other.y) < (shape.h + otherShape.h) / 2 + 6;
        assert(!(overlapsX && overlapsY), spec.id + ': overlapping bezels for ' + port.label + ' and ' + other.label);
      }
    }
  }
});

test('Bench Switch loose ends remain separately tappable after settling at 320px', () => {
  const spec = COURSE_LEVELS[8];
  const original = levelGen({ ...spec, looseEndOffsets: undefined }, 'cleaning', false);
  const game = loadLevel(spec, 'cleaning', false);
  const topology = ({ cables }) => cables.map(({ portAId, portBId, type, restLength, color }) => (
    [portAId, portBId, type, restLength, color]
  ));
  assert.deepEqual(topology(game.level), topology(original));
  game.settle();

  const points = game.level.cables.flatMap((cable) => [
    game.endPos(cable, 0), game.endPos(cable, 1),
    game.portsById.get(cable.portAId), game.portsById.get(cable.portBId),
  ]);
  const xs = points.map(({ x }) => x), ys = points.map(({ y }) => y);
  const x = Math.min(...xs), y = Math.min(...ys);
  const camera = createCamera();
  camera.setViewport(320, 700, 1);
  camera.fitWorld(game.level.world);
  camera.fitRegion({ x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }, { left: 48, right: 48 });

  const loose = game.level.cables.filter((cable) => !cable.ends[1].seatedPortId);
  const screenPoints = loose.map((cable) => {
    const { x, y } = game.endPos(cable, 1);
    const point = camera.worldToScreen(x, y);
    for (const dx of [-8, 0, 8]) {
      const tap = camera.screenToWorld(point.x + dx, point.y);
      const hit = game.hitConnector(tap.x, tap.y, GRAB_PX * 1.8 / camera.zoom);
      assert.equal(hit?.cable.id, cable.id);
      assert.equal(hit.end, 1);
    }
    return point;
  });
  for (const [i, first] of screenPoints.entries()) {
    for (const second of screenPoints.slice(i + 1)) {
      assert(Math.hypot(first.x - second.x, first.y - second.y) >= 30);
    }
  }
});

function solveCleaning(t, spec) {
  const { game, input } = startStage(t, spec.id);
  const pending = new Set(game.level.cables);
  let detachCount = 0;
  while (pending.size) {
    const cable = [...pending].find((candidate) => !game.portsById.get(candidate.portBId).occupiedBy);
    if (!cable) {
      const [blocker] = pending;
      assert.equal(input.selectConnector(blocker, 1), true);
      assert.equal(input.detachSelection(), true);
      detachCount++;
      continue;
    }
    assert.equal(routeCable(game, input, cable), 'correct');
    pending.delete(cable);
  }
  assert.equal(game.winStatus().won, true);
  return detachCount;
}

for (const spec of COURSE_LEVELS) {
  test(`${spec.title} can be cleared and restarted in both modes`, (t) => {
    assert.equal(solveCleaning(t, spec), spec.scrambleCycle > 0 ? 1 : 0);

    const { game, input } = startStage(t, spec.id, 'plugging');
    for (const cable of game.level.cables) {
      assert.equal(input.selectConnector(cable, 0), true);
      assert.equal(input.selectPort(game.portsById.get(cable.portAId)), 'correct');
      assert.equal(routeCable(game, input, cable), 'correct');
    }
    assert.equal(game.winStatus().won, true);
    const retry = loadLevel(spec, 'cleaning', false);
    assert.deepEqual(retry.level, levelGen(spec, 'cleaning', false));
  });
}

test('the preserved archive layouts remain solvable for compatibility', (t) => {
  for (const id of ['hard-10', 'the_f-10']) solveCleaning(t, getLevel(id));
});
