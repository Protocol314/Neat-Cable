/** Pointer regression coverage with the real First Boot level and no browser dependencies. */
import assert from 'node:assert/strict';
import { setTimeout as wait } from 'node:timers/promises';
import { test } from 'node:test';
import { setSoundEnabled } from '../src/audio/sfx.js';
import { getLevel } from '../src/config/levels.js';
import { createCamera } from '../src/engine/camera.js';
import { attachInput } from '../src/engine/input.js';
import { loadLevel } from '../src/game/level.js';
import { layoutLooseHandles, LOOSE_HANDLE_HEIGHT, LOOSE_HANDLE_WIDTH } from '../src/ui/looseHandleLayout.js';

globalThis.Path2D = class {
  moveTo() {}
  lineTo() {}
  bezierCurveTo() {}
};
globalThis.window = new EventTarget();
setSoundEnabled(false);

class Canvas extends EventTarget {
  style = {};
  getBoundingClientRect() { return { left: 0, top: 0 }; }
  setPointerCapture() {}
}

function firstBoot(t) {
  const game = loadLevel(getLevel('easy-01'), 'cleaning', false);
  game.settle();
  const camera = createCamera();
  camera.setViewport(1440, 900, 1);
  camera.fitWorld(game.level.world);

  const canvas = new Canvas();
  const starts = [];
  const outcomes = [];
  const input = attachInput({
    canvas,
    camera,
    game,
    callbacks: {
      onFirstInteract: (startedAt) => starts.push(startedAt),
      onSeatResult: (result, cable, port) => outcomes.push({ result, port }),
    },
  });
  t.after(input.dispose);

  const cable = game.level.cables[0];
  const from = game.portsById.get(cable.portAId);
  const goal = game.portsById.get(cable.portBId);
  const screen = ({ x, y }) => camera.worldToScreen(x, y);
  function pointer(type, pos, pointerType = 'mouse', pointerId = 1) {
    const { x, y } = screen(pos);
    const e = new Event(type, { cancelable: true });
    Object.assign(e, { clientX: x, clientY: y, pointerId, pointerType, button: 0 });
    canvas.dispatchEvent(e);
  }
  function tap(pos) {
    pointer('pointerdown', pos, 'touch');
    pointer('pointerup', pos, 'touch');
  }
  return {
    game, cable, from, goal, loose: { ...game.endPos(cable, 1) }, pointer, tap, input, starts, outcomes,
  };
}

test('crowded touch handles leave room for controls and unmarked connectors', () => {
  const ends = [
    { id: 'a', x: 140, y: 168 },
    { id: 'b', x: 142, y: 170 },
    { id: 'ordinary', x: 185, y: 168 },
    { id: 'offscreen', x: -2, y: 168 },
  ];
  const blocked = { left: 0, top: 0, right: 320, bottom: 150 };
  const handles = layoutLooseHandles(ends, 320, 560, [blocked]);
  assert.deepEqual([...handles.keys()], ['a', 'b']);
  for (const { x, y } of handles.values()) {
    assert(y - LOOSE_HANDLE_HEIGHT / 2 >= blocked.bottom);
    assert(Math.abs(x - ends[2].x) >= LOOSE_HANDLE_WIDTH / 2
      || Math.abs(y - ends[2].y) >= LOOSE_HANDLE_HEIGHT / 2);
  }
  assert.deepEqual(handles, layoutLooseHandles(ends, 320, 560, [blocked]));
});

test('overlapping destination flags get handles even when their connectors are apart', () => {
  const ends = [
    { id: 'a', x: 100, y: 168, tagX: 138, tagY: 180 },
    { id: 'b', x: 156, y: 168, tagX: 145, tagY: 180 },
  ];
  const handles = layoutLooseHandles(ends, 320, 560);
  assert.deepEqual([...handles.keys()], ['a', 'b']);
  for (const { x, y } of handles.values()) {
    for (const end of ends) {
      assert(Math.abs(x - end.x) >= LOOSE_HANDLE_WIDTH / 2
        || Math.abs(y - end.y) >= LOOSE_HANDLE_HEIGHT / 2);
    }
  }
});

test('dense touch handles occupy independent cells on small mobile boards', () => {
  const ends = Array.from({ length: 40 }, (_, index) => ({
    id: String(index), x: 38 + (index % 10) * 18, y: 200 + Math.floor(index / 10) * 14,
  }));
  for (const [width, height] of [[320, 560], [360, 800], [667, 375]]) {
    const handles = layoutLooseHandles(ends, width, height, [
      { left: 0, top: 0, right: width, bottom: 96 },
      { left: 12, top: height - 56, right: 164, bottom: height - 12 },
      { left: width - 132, top: height - 74, right: width - 12, bottom: height - 12 },
      { left: width - 110, top: height - 128, right: width - 12, bottom: height - 84 },
    ]);
    assert.equal(handles.size, ends.length, `missing handles in ${width}×${height}`);
    const placed = [...handles.values()];
    for (const [index, { x, y }] of placed.entries()) {
      assert(x >= LOOSE_HANDLE_WIDTH / 2 && x <= width - LOOSE_HANDLE_WIDTH / 2);
      assert(y >= LOOSE_HANDLE_HEIGHT / 2 && y <= height - LOOSE_HANDLE_HEIGHT / 2);
      assert(placed.slice(0, index).every((other) => Math.abs(x - other.x) >= LOOSE_HANDLE_WIDTH
        || Math.abs(y - other.y) >= LOOSE_HANDLE_HEIGHT));
    }
  }
});

test('uses the fresh pointer-up position without a physics frame', (t) => {
  const { game, cable, loose, goal, input, pointer, starts } = firstBoot(t);
  pointer('pointerdown', loose);
  pointer('pointermove', goal);
  assert.equal(input.state.snapPort?.id, goal.id);
  assert.equal(starts.length, 0);
  pointer('pointerup', goal);
  assert.equal(cable.ends[1].seatedPortId, goal.id);
  assert.equal(game.won, true);
  assert.equal(starts.length, 1);
  assert(Number.isFinite(starts[0]));
});

test('moving away on pointer-up does not lock a stale preview', (t) => {
  const { game, cable, loose, goal, input, pointer } = firstBoot(t);
  pointer('pointerdown', loose);
  pointer('pointermove', goal);
  assert.equal(input.state.snapPort?.id, goal.id);
  input.update();
  game.step(1 / 60);
  pointer('pointerup', { x: 750, y: 300 });
  assert.equal(cable.ends[1].seatedPortId, null);
  assert.equal(game.won, false);
});

test('a touch release can finish a drag without a preceding move event', (t) => {
  const { game, loose, goal, pointer } = firstBoot(t);
  pointer('pointerdown', loose, 'touch');
  pointer('pointerup', goal, 'touch');
  assert.equal(game.won, true);
});

for (const kind of ['occupied', 'mismatched']) {
  test('rejects a release at the center of a socket that is ' + kind, (t) => {
    const { game, cable, loose, from, pointer, outcomes } = firstBoot(t);
    const port = kind === 'occupied' ? from : game.level.ports.find((p) => p.type !== cable.type);
    assert(port);
    pointer('pointerdown', loose);
    pointer('pointermove', port);
    pointer('pointerup', port);
    assert.equal(outcomes.at(-1)?.result, 'reject');
    assert.equal(outcomes.at(-1)?.port?.id, port.id);
    assert.equal(cable.ends[0].seatedPortId, from.id);
    assert.equal(cable.ends[1].seatedPortId, null);
    assert.equal(game.won, false);
  });
}

test('a same-type wrong socket never wins and releases the cable', async (t) => {
  const { game, cable, loose, pointer, outcomes } = firstBoot(t);
  const wrong = game.level.ports.find((p) => p.type === cable.type && p.correctCableId !== cable.id);
  assert(wrong);
  pointer('pointerdown', loose);
  pointer('pointermove', wrong);
  pointer('pointerup', wrong);
  assert.equal(outcomes.at(-1)?.result, 'wrong');
  assert.equal(cable.ends[1].seatedPortId, wrong.id);
  assert.equal(game.won, false);
  await wait(700);
  assert.equal(cable.ends[1].seatedPortId, null);
  assert.equal(wrong.occupiedBy, null);
});

test('cancel restores a wrong seat and preserves its ejection deadline', async (t) => {
  const { game, cable, loose, pointer } = firstBoot(t);
  const wrong = game.level.ports.find((p) => p.type === cable.type && p.correctCableId !== cable.id);
  assert(wrong);
  pointer('pointerdown', loose);
  pointer('pointerup', wrong);
  const originalStamp = cable.ends[1].wrongAt;
  assert(originalStamp > 0);

  pointer('pointerdown', wrong);
  pointer('pointermove', loose);
  assert.equal(wrong.occupiedBy, null);
  pointer('pointercancel', loose);
  assert.equal(wrong.occupiedBy, cable.id);
  assert.equal(cable.ends[1].wrongAt, originalStamp);
  assert.equal(game.won, false);
  await wait(700);
  assert.equal(wrong.occupiedBy, null);
});

for (const type of ['pointercancel', 'lostpointercapture']) {
  test(type + ' restores the original connection and does not start timing', (t) => {
    const { game, cable, from, goal, pointer, starts } = firstBoot(t);
    pointer('pointerdown', from, 'touch');
    pointer('pointermove', goal, 'touch');
    pointer(type, goal, 'touch');
    assert.equal(cable.ends[0].seatedPortId, from.id);
    assert.equal(from.occupiedBy, cable.id);
    assert.equal(goal.occupiedBy, null);
    assert.equal(starts.length, 0);
    assert.equal(game.won, false);
  });
}

test('a second finger cancels a pending or already moving connector without timing', (t) => {
  const { cable, from, goal, pointer, starts } = firstBoot(t);
  const finger = { x: from.x + 140, y: from.y - 150 };
  for (const moving of [false, true]) {
    pointer('pointerdown', from, 'touch');
    if (moving) pointer('pointermove', goal, 'touch');
    pointer('pointerdown', finger, 'touch', 2);
    pointer('pointermove', { x: finger.x + 80, y: finger.y }, 'touch', 2);
    pointer('pointerup', goal, 'touch');
    pointer('pointerup', finger, 'touch', 2);
    assert.equal(cable.ends[0].seatedPortId, from.id);
    assert.equal(from.occupiedBy, cable.id);
    assert.equal(goal.occupiedBy, null);
    assert.equal(starts.length, 0);
  }
});

test('two touch taps share the correct seat and timer path', (t) => {
  const { game, cable, loose, goal, tap, input, starts } = firstBoot(t);
  tap(loose);
  assert.equal(input.state.selected?.cable.id, cable.id);
  assert.equal(starts.length, 0);
  tap(goal);
  assert.equal(input.state.selected, null);
  assert.equal(game.won, true);
  assert.equal(starts.length, 1);
});

test('controls can select a connector and socket through the same path', (t) => {
  const { game, cable, goal, input, starts } = firstBoot(t);
  input.selectConnector(cable, 1);
  input.clearSelection();
  assert.equal(input.state.selected, null);
  assert.equal(starts.length, 0);
  input.selectConnector(cable, 1);
  input.selectPort(goal);
  assert.equal(game.won, true);
  assert.equal(starts.length, 1);
});

test('Space remains available to focused connection-picker controls', (t) => {
  const { input } = firstBoot(t);
  for (const tag of ['summary', 'button']) {
    const e = new Event('keydown', { cancelable: true });
    Object.defineProperty(e, 'target', {
      value: { closest: (selector) => selector.split(/\s*,\s*/).includes(tag) },
    });
    e.code = 'Space';
    e.key = ' ';
    window.dispatchEvent(e);
    assert.equal(e.defaultPrevented, false, tag + ' keeps its native Space action');
    assert.equal(input.state.spaceHeld, false);
  }
});
