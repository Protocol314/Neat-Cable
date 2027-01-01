/** Course and workshop input regression coverage without browser dependencies. */
import assert from 'node:assert/strict';
import { setTimeout as wait } from 'node:timers/promises';
import { test } from 'node:test';
import { setSoundEnabled } from '../src/audio/sfx.js';
import { getPatchBoard } from '../src/config/workshops.js';
import { createPatchBoard } from '../src/game/patchBoard.js';
import { patchLayout } from '../src/engine/patchLeads.js';
import { patchControls } from '../src/ui/patchControls.js';
import { COURSE_LEVELS, getLevel } from '../src/config/levels.js';
import { boardBounds, createCamera } from '../src/engine/camera.js';
import { attachInput } from '../src/engine/input.js';
import { loadLevel } from '../src/game/level.js';
import { createTimer, formatMs } from '../src/game/timer.js';
import { firstBlocker, placeTargets } from '../src/ui/connectionFocus.js';
import { plugTrayLayout } from '../src/ui/plugTrayLayout.js';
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
    game, cable, from, goal, camera, loose: { ...game.endPos(cable, 1) }, pointer, tap, input, starts, outcomes,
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

test('all eight workshop lanes accept each tip and socket without capturing a neighbour', t => {
  const { board, input, commands, pointer } = workshopInput(t, 'rack-pair');
  for (const [w, h] of [[288, 232], [304, 243], [344, 310], [383, 365], [384, 365], [820, 410]]) {
    const layout = patchLayout(board.spec, w, h);
    input.resize(layout);
    for (const [i, source] of layout.sources.entries()) {
      const target = layout.inputs[i];
      const start = { x: source.x, y: source.tip + 1.78 * layout.radius };
      for (const side of [-1, 1]) {
        pointer('pointerdown', start, 100);
        pointer('pointerup', { x: target.x + side * (target.box.w / 2 - 2), y: target.y }, 360);
        assert.deepEqual(commands.splice(0), [['source', i, 100, false], ['input', i, 360, false]]);
      }
    }
  }
});

test('a short staggered board keeps both rows clear of active tray controls', t => {
  const { board, input, commands, pointer, layout } = workshopInput(t, 'rack-pair', 0, 288, 232);
  while (board.phase === 'patch') {
    const open = board.spec.inputs.find(i => board.owner(i) < 0);
    assert(board.select(open));
    assert.equal(board.connect(open), 'linked');
  }
  input.refresh();
  for (const [i, source] of layout.sources.entries()) {
    const tray = layout.trays[i < 4 ? 0 : 1];
    pointer('pointerdown', { x: source.x, y: source.box.y + source.box.h - 2 }, 105);
    pointer('pointerup', { x: tray.x + tray.w / 2, y: tray.y + 2 }, 280);
    assert.deepEqual(commands.splice(0), [['source', i, 105, false], ['tray', tray.type, 280, false]]);
    assert(board.select(i));
    assert.equal(board.clip(tray.type), 'clipped');
    input.refresh();
  }
  assert(board.complete);
});

test('finger drift within the same TAKE button is accepted but sliding to another is cancelled', t => {
  const { pointer, board, input, commands, goal, layout } = workshopInput(t, 'first-take', 0);
  while (board.phase === 'patch') {
    const open = board.spec.inputs.find(i => board.owner(i) < 0);
    assert(board.select(open));
    assert.equal(board.connect(open), 'linked');
  }
  assert.equal(board.phase, 'take');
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

test('new or removed ends cannot steal a stationary handle or hide a control', () => {
  const ends = Array.from({ length: 8 }, (_, i) => ({ id: String(i), x: 160 + i, y: 250, needsHandle: true }));
  const original = layoutLooseHandles(ends, 320, 480);
  const changed = [{ ...ends[0], id: 'new', ...original.get('4') }, ...ends.slice(1)];
  const next = layoutLooseHandles(changed, 320, 480, [], [], original);
  for (const { id } of ends.slice(1)) assert.deepEqual(next.get(id), original.get(id));
  const { x, y } = next.get('4');
  const blocked = [{ left: x - 25, top: y - 22, right: x + 25, bottom: y + 22 }];
  const resized = layoutLooseHandles(changed, 320, 480, blocked, [], next);
  assert.equal(resized.size, ends.length);
  for (const p of resized.values()) assert(Math.abs(p.x - x) >= 51 || Math.abs(p.y - y) >= 44);
});

test('a mobile handle can start a drag away from its plug, even over the other end', (t) => {
  const { game, input, camera, from, cable, goal, pointer, starts } = firstBoot(t);
  const { x, y } = camera.worldToScreen(from.x, from.y);
  const down = { clientX: x, clientY: y, button: 0, pointerType: 'touch', pointerId: 1 };
  input.beginConnectorPress(down, { ...cable }, 1);
  input.beginConnectorPress(down, cable, 2);
  assert.equal(input.state.mode, 'idle');
  input.beginConnectorPress(down, cable, 1);
  pointer('pointermove', goal, 'touch');
  assert.equal(input.state.snapPort, goal);
  assert.equal(cable.ends[0].seatedPortId, from.id);
  pointer('pointerup', goal, 'touch');
  assert(game.won);
  assert.deepEqual(game.stats, { moves: 1, mistakes: 0 });
  assert.equal(starts.length, 1);
});

test('dragging in from a handle near the edge leaves sockets still until deliberate re-entry', (t) => {
  const { input, camera, cable, pointer } = firstBoot(t);
  camera.setViewport(320, 480, 1);
  camera.fitWorld(camera.world);
  const initial = camera.rev;
  input.beginConnectorPress({ clientX: 293, clientY: 360, button: 0, pointerType: 'touch', pointerId: 1 }, cable, 1);
  const slide = (x) => {
    pointer('pointermove', camera.screenToWorld(x, 338), 'touch');
    input.update();
  };
  slide(282);
  slide(252);
  assert.equal(camera.rev, initial);
  slide(302);
  assert(camera.rev > initial);
  pointer('pointercancel', camera.screenToWorld(302, 338), 'touch');
});

test('a second finger or capture loss cancels a handle drag without committing it', (t) => {
  const { game, input, from, cable, goal, pointer, starts } = firstBoot(t);
  for (const cancel of ['lostpointercapture', 'pointercancel', 'pinch']) {
    const down = { clientX: 35, clientY: 120, button: 0, pointerType: 'touch', pointerId: 1 };
    input.beginConnectorPress(down, cable, 0);
    pointer('pointermove', goal, 'touch');
    assert.equal(from.occupiedBy, null);
    if (cancel === 'pinch') {
      pointer('pointerdown', from, 'touch', 2);
      pointer('pointerup', from, 'touch', 2);
      pointer('pointerup', goal, 'touch');
    } else {
      pointer(cancel, goal, 'touch');
    }
    assert.equal(input.state.mode, 'idle');
    assert.equal(from.occupiedBy, cable.id);
    assert.equal(input.pendingSince, null);
    assert.equal(starts.length, 0);
    assert.equal(game.stats.moves, 0);
  }
});

test('finger drift keeps the tapped handle and the initially targeted socket', (t) => {
  const { game, input, cable, camera, goal, pointer, loose, starts } = firstBoot(t);
  const { x, y } = camera.worldToScreen(loose.x, loose.y);
  input.beginConnectorPress({ clientX: x + 8, clientY: y, pointerId: 1, pointerType: 'touch', button: 0 }, cable, 1);
  pointer('pointerup', loose, 'touch');
  assert.equal(input.state.selected?.end, 1);
  assert.equal(starts.length, 0);
  // Compress two actual adjacent sockets to within the width of a fingertip.
  const adjacent = game.level.ports.filter((p) => p !== goal && p.type === goal.type)
    .sort((a, b) => Math.hypot(a.x - goal.x, a.y - goal.y) - Math.hypot(b.x - goal.x, b.y - goal.y))[0];
  camera.zoom = 8 / Math.hypot(adjacent.x - goal.x, adjacent.y - goal.y);
  pointer('pointerdown', goal, 'touch');
  pointer('pointermove', adjacent, 'touch');
  pointer('pointerup', adjacent, 'touch');
  assert(game.won);
  assert.deepEqual(game.stats, { moves: 1, mistakes: 0 });
});

test('blocked sockets distinguish a movable chain from a closed swap and spare ports', () => {
  const board = (stage) => loadLevel(COURSE_LEVELS[stage - 1], 'cleaning', true);
  const chain = board(8);
  const last = chain.level.cables[4];
  const first = firstBlocker(chain, last, 1);
  assert.equal(first.port.label, 'D04');
  assert.equal(first.unplug, false);
  const lead = chain.cablesById.get(first.port.occupiedBy);
  assert.equal(firstBlocker(chain, lead, 1), null);
  chain.seat(lead, 1, chain.portsById.get(lead.portBId));
  assert.equal(firstBlocker(chain, last, 1).port.label, 'D05');
  for (const stage of [10, 18, 24]) {
    const swap = board(stage);
    const cable = swap.level.cables.find((c) => !c.chain && c.ends[1].seatedPortId);
    const result = firstBlocker(swap, cable, 1);
    assert.equal(result.port.id, cable.ends[1].seatedPortId);
    assert.equal(result.unplug, true);
  }
  const outage = board(17);
  assert.equal(firstBlocker(outage, outage.level.cables.find((c) => c.alternatePortId), 1), null);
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

for (const gesture of ['tap', 'drag', 'drag without pointermove']) {
  test('first touch includes the full press until seating: ' + gesture, t => {
    const { game, input, starts, pointer, tap, loose, goal } = firstBoot(t);
    const timer = createTimer();
    let now = 90;
    t.mock.method(performance, 'now', () => now);
    game.onWin = seatedAt => {
      timer.start(starts[0]);
      timer.stop(seatedAt);
    };
    pointer('pointerdown', loose, 'touch');
    now += 180;
    if (gesture === 'tap') pointer('pointerup', loose, 'touch');
    if (gesture === 'drag') pointer('pointermove', goal, 'touch');
    const preview = timer.elapsed(input.pendingSince);
    assert.equal(starts.length, 0);
    now += 120;
    if (gesture === 'tap') tap(goal);
    else pointer('pointerup', goal, 'touch');
    assert(game.won);
    assert.equal(timer.elapsed(), 300);
    assert.equal(preview, 180);
    assert.deepEqual(starts, [90]);
  });
}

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

test('Plugging 24 keeps the C05 guide above E05 in either target order', () => {
  const lower = { x: 97, y: 202 }, upper = { x: 99, y: 182 };
  for (const points of [[lower, upper], [upper, lower]]) {
    const buttons = placeTargets(points, 320, 480, 64);
    assert(buttons[points.indexOf(upper)].y + 22 < upper.y);
    assert(buttons[points.indexOf(lower)].y - 22 > lower.y);
  }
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

test('Plugging accepts either end first via touch taps and drags across all 24 stages', () => {
  for (const [w, h] of [[320, 480], [480, 290], [320, 290]]) {
    for (const spec of COURSE_LEVELS) {
      const game = loadLevel(spec, 'plugging', false);
      game.settle();
      const camera = createCamera();
      camera.setViewport(w, h, 1);
      camera.fitWorld(game.level.world);
      const tray = plugTrayLayout(w, h, spec.cableCount);
      const { top, left, gap, pairWidth, pairHeight } = tray;
      camera.fitTouchBoard(boardBounds(game, { includeCurves: true }), top, game.level.ports, tray.sideInset);
      const canvas = new Canvas();
      const input = attachInput({ canvas, camera, game });
      const touch = (clientX, clientY) => ({ pointerType: 'touch', pointerId: 1, button: 0, clientX, clientY });
      const emit = (type, point) => canvas.dispatchEvent(Object.assign(new Event(type), point));
      try {
        for (const [index, cable] of game.level.cables.entries()) {
          const cell = index % tray.size;
          const ports = game.remainingTargets(cable);
          if ((index + spec.index) % 2) ports.reverse();
          for (const [step, port] of ports.entries()) {
            const end = (index + step + Number(w > h)) % 2;
            const point = touch(left + (cell % tray.columns) * (pairWidth + gap) + pairWidth * (end ? 0.75 : 0.25),
              top + Math.floor(cell / tray.columns) * (pairHeight + gap) + pairHeight - 23);
            const { x, y } = camera.worldToScreen(port.x, port.y);
            input.beginConnectorPress(point, cable, end);
            if (step === Number(w > h)) {
              emit('pointerup', point);
              assert.equal(input.state.selected?.cable, cable);
              assert.equal(input.state.selected.end, end);
              emit('pointerdown', touch(x, y));
              emit('pointerup', touch(x + 5, y + 3));
            } else {
              emit('pointermove', touch(x, y));
              input.update();
              assert.equal(input.state.snapPort, port, spec.id);
              emit('pointerup', touch(x, y));
            }
            assert.equal(cable.ends[end].seatedPortId, port.id, spec.id);
            game.step(1 / 60);
          }
        }
        assert(game.won, spec.id);
        assert.deepEqual(game.stats, { moves: 2 * spec.cableCount, mistakes: 0 }, spec.id);
      } finally {
        input.dispose();
      }
    }
  }
});

// Taps over the occupied jack used to jump to the free HDMI socket next
// to it at the original mobile zoom (about 0.19 in both of these lessons).
for (const [number, occupied, neighbor, source] of [[2, 'A02', 'A01', 0], [4, 'C01', 'C02', 1]]) {
  test('Plugging stage ' + number + ' keeps a nearby tap on occupied ' + occupied, (t) => {
    const game = loadLevel(COURSE_LEVELS[number - 1], 'plugging', false);
    const camera = createCamera();
    camera.setViewport(320, 568, 1);
    camera.fitWorld(game.level.world);
    camera.zoom = 0.19;
    const canvas = new Canvas();
    const results = [];
    const input = attachInput({ canvas, game, camera, callbacks: {
      onSeatResult: (result, cable, port) => results.push([result, port?.label]),
    } });
    t.after(input.dispose);
    const port = game.level.ports.find((p) => p.label === occupied);
    const cable = game.level.cables[1];
    game.seat(game.level.cables[source], 0, port);
    const { x, y } = camera.worldToScreen(port.x, port.y);
    const aim = camera.screenToWorld(x - 1, y + 2.5);
    assert.equal(game.nearestPortAny(aim.x, aim.y, 30 / camera.zoom), port);
    assert.equal(game.findSnapPort(cable, aim.x, aim.y, 30 / camera.zoom, 1)?.label, neighbor);
    assert(input.selectConnector(cable, 1));
    for (const type of ['pointerdown', 'pointerup']) {
      canvas.dispatchEvent(Object.assign(new Event(type), {
        clientX: x - 1, clientY: y + 2.5, pointerType: 'touch', pointerId: 1, button: 0,
      }));
    }
    assert.deepEqual(results, [['reject', occupied]]);
    assert.equal(input.state.selected?.end, 1);
    assert.equal(cable.ends[1].seatedPortId, null);
    assert.deepEqual(game.stats, { moves: 1, mistakes: 0 });
    const free = game.remainingTargets(cable)[0];
    assert.equal(input.selectPort(free), 'correct');
    assert.equal(game.winStatus().plugs, 2);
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
