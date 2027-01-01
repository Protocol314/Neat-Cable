/** Course and workshop input regression coverage without browser dependencies. */
import assert from 'node:assert/strict';
import { setTimeout as wait } from 'node:timers/promises';
import { test } from 'node:test';
import { setSoundEnabled } from '../src/audio/sfx.js';
import { getPatchBoard } from '../src/config/workshops.js';
import { createPatchBoard } from '../src/game/patchBoard.js';
import { patchLayout } from '../src/engine/patchLeads.js';
import { patchControls } from '../src/ui/patchControls.js';
import { getLevel } from '../src/config/levels.js';
import { createCamera } from '../src/engine/camera.js';
import { attachInput } from '../src/engine/input.js';
import { loadLevel } from '../src/game/level.js';
import { createTimer, formatMs } from '../src/game/timer.js';
import { placeTargets } from '../src/ui/connectionFocus.js';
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

function workshopInput(t, name = 'remote-feed', index = 1, w = 304, h = 232) {
  let focused = null, now = 100;
  t.mock.method(performance, 'now', () => now);
  const controls = [], commands = [];
  const board = createPatchBoard(getPatchBoard(name));
  const layout = patchLayout(board.spec, w, h);
  class Zone extends EventTarget {
    style = {};
    getBoundingClientRect() {
      const { left, top, width, height } = this.style;
      const x = parseFloat(left), y = parseFloat(top);
      return { left: x, top: y, right: x + parseFloat(width), bottom: y + parseFloat(height) };
    }
    setAttribute(name, value) { this[name] = value; }
    setPointerCapture(id) { this.captured = id; }
    hasPointerCapture(id) { return this.captured === id; }
    releasePointerCapture() { this.captured = null; }
    focus() { focused = this; }
  }
  const surface = Object.assign(new Canvas(), {
    ownerDocument: { createElement: () => new Zone() },
    append: el => controls.push(el),
    classList: { add() {}, remove() {} },
  });
  const input = patchControls(surface, board, (...args) => commands.push(args), () => {});
  input.resize(layout);
  const plug = controls[index];
  const start = layout.sources[index], goal = layout.inputs[index];
  function pointer(type, pos, at, pointerId = 1) {
    now = at;
    const e = Object.assign(new Event(type), {
      clientX: pos.x, clientY: pos.y, pointerId, isPrimary: pointerId === 1, pointerType: 'touch', button: 0,
    });
    const target = type !== 'pointerdown' ? surface : controls.find(el => {
      const r = el.getBoundingClientRect();
      return !el.hidden && !el.disabled && pos.x >= r.left && pos.x < r.right && pos.y >= r.top && pos.y < r.bottom;
    });
    target?.dispatchEvent(e);
  }
  return { input, board, layout, commands, plug, start, goal, pointer, focus: () => focused };
}

for (const [name, index, w, h, tip] of [
  ['stereo-check', 0, 304, 243, 1.78], ['night-shift', 0, 344, 365, 1.78],
  ['cold-boot', 0, 374, 365, 1.31], ['cold-boot', 1, 374, 365, 1.56],
]) {
  test(name + ' accepts a drag starting on the visible tip of plug ' + index, t => {
    const { pointer, start, goal, layout, commands } = workshopInput(t, name, index, w, h);
    pointer('pointerdown', { x: start.x, y: start.tip + layout.radius * tip - 1 }, 100);
    pointer('pointerup', goal, 500);
    assert.deepEqual(commands, [['source', index, 100, false], ['input', index, 500, false]]);
  });
}

test('finger drift within the same TAKE button is accepted but sliding to another is cancelled', t => {
  const { pointer, board, input, commands, goal, layout } = workshopInput(t, 'first-take', 0);
  for (const i of board.spec.inputs) { board.select(i); board.connect(i); }
  input.refresh();
  pointer('pointerdown', goal, 100);
  pointer('pointerup', layout.inputs[1], 170);
  assert.deepEqual(commands, []);
  pointer('pointerdown', goal, 200);
  pointer('pointerup', { x: goal.x + 13, y: goal.y }, 280);
  assert.deepEqual(commands, [['input', 0, 280, false]]);
});

test('a workshop drag includes the full interval through the final release', t => {
  const { pointer, start, goal, input, commands } = workshopInput(t);
  pointer('pointerdown', start, 105);
  pointer('pointermove', goal, 901);
  assert.equal(input.pendingSince, 105);
  pointer('pointerup', goal, 1032, 2);
  assert.equal(commands.length, 0);
  pointer('pointerup', goal, 1672);
  assert.deepEqual(commands, [['source', 1, 105, false], ['input', 1, 1672, false]]);
  assert.equal(input.pendingSince, null);
});

test('cancel, losing capture, rotation and releasing off-board cannot change a workshop cable', t => {
  const { pointer, start, goal, input, layout, board, commands } = workshopInput(t);
  for (const type of ['pointercancel', 'lostpointercapture', 'resize', 'pointerup']) {
    pointer('pointerdown', start, 105);
    pointer('pointermove', goal, 200);
    if (type === 'resize') input.resize(layout);
    else pointer(type, { x: -48, y: -22 }, 240);
    pointer('pointerup', goal, 280);
    assert(!input.drag && !input.pressing);
    assert.equal(board.routes[1], 2);
    assert.equal(commands.length, 0);
  }
});

test('small finger movements are taps and keyboard focus follows the physical column', t => {
  const { pointer, start, input, board, commands, focus } = workshopInput(t);
  pointer('pointerdown', start, 100);
  pointer('pointerup', { x: start.x + 7, y: start.y }, 170);
  assert.deepEqual(commands, [['source', 1, 100, false]]);
  board.select(1);
  input.refresh(true);
  assert.match(focus()['aria-label'], /^Input IN 2 /);
  assert.equal(board.spec.leads[1].input, 'IN 1');
});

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

test('the first selection previews the same time that the first seat commits', (t) => {
  const { input, starts, tap, loose, goal } = firstBoot(t);
  const timer = createTimer();
  let now = 100;
  t.mock.method(performance, 'now', () => now);
  tap(loose);
  now += 3210;
  assert.equal(formatMs(timer.elapsed(input.pendingSince)), '00:03.2');
  assert.equal(timer.elapsed(), 0);
  input.clearSelection();
  assert.equal(timer.elapsed(input.pendingSince), 0);
  tap(loose);
  now += 720;
  assert.equal(timer.elapsed(input.pendingSince), 720);
  tap(goal);
  assert.deepEqual(starts, [3310]);
  assert.equal(input.pendingSince, null);
  timer.start(starts[0]);
  assert.equal(timer.elapsed(), 720);
});

test('drag previews roll back on cancellation or a pinch without starting the clock', (t) => {
  const { input, starts, pointer, tap, loose, goal } = firstBoot(t);
  pointer('pointerdown', loose, 'touch');
  pointer('pointermove', goal, 'touch');
  assert(Number.isFinite(input.pendingSince));
  pointer('pointercancel', goal, 'touch');
  assert.equal(input.pendingSince, null);
  tap(loose);
  pointer('pointerdown', goal, 'touch');
  pointer('pointerdown', loose, 'touch', 2);
  assert.equal(input.pendingSince, null);
  assert.equal(starts.length, 0);
});

test('zoom follows the closest target and offscreen labels keep separate touch areas', () => {
  const camera = createCamera();
  camera.setViewport(320, 568, 1);
  camera.fitWorld({ w: 2000, h: 1200 });
  const far = { x: 100, y: 800 }, near = { x: 1200, y: 550 };
  camera.zoomToSelection(4, [far, near], far);
  assert.deepEqual(camera.worldToScreen(near.x, near.y), { x: 160, y: 284 });
  const [a, b] = placeTargets([{ x: -120, y: 220 }, { x: -100, y: 225 }], 320, 568, 148);
  assert.equal(a.arrow, '←');
  assert.equal(b.arrow, '←');
  assert(Math.abs(a.y - b.y) >= 44 || Math.abs(a.x - b.x) >= 64);
  camera.zoomToSelection(1.55, [], far);
  assert.deepEqual(camera.worldToScreen(far.x, far.y), { x: 160, y: 284 });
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

test('the last seat fixes the time before notifications and equipment startup', (t) => {
  const { game, loose, goal, tap, starts } = firstBoot(t);
  const timer = createTimer();
  let now = 130;
  t.mock.method(performance, 'now', () => now);
  game.onProgress = () => { now += 80; };
  game.onWin = (seatedAt) => {
    timer.start(starts[0]);
    timer.stop(seatedAt);
  };
  tap(loose);
  now += 1234;
  tap(goal);
  now += 1500;
  assert(game.won);
  assert.equal(timer.elapsed(), 1234);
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
