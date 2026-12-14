/** Release course contracts and solve paths using the same selection API as the game. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setSoundEnabled } from '../src/audio/sfx.js';
import { CONNECTORS } from '../src/config/connectors.js';
import { COURSE_LEVELS, LEVELS, getLevel, nextLevel } from '../src/config/levels.js';
import { boardBounds, createCamera } from '../src/engine/camera.js';
import { attachInput, GRAB_PX } from '../src/engine/input.js';
import { loadLevel } from '../src/game/level.js';
import { handleEnds, layoutLooseHandles, looseHandleWidth } from '../src/ui/looseHandleLayout.js';
import { placeTargets } from '../src/ui/connectionFocus.js';
import { levelGen } from '../src/gen/levelGen.js';
import { BOOT_MS, drawDeviceEffects } from '../src/render/deviceEffects.js';
import { labSteps, measurePrecision, puzzleHint } from '../src/game/objectives.js';
import { TRAY_CHALLENGE } from '../src/game/modes.js';
import { createRoutingClips, TRAYS, trayAt } from '../src/engine/routingClips.js';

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
  assert.equal(game.equipment.linked.size, 0);
  assert(game.equipment.units.every((unit) => !unit.online));
  assert.equal(game.winStatus().seated, 0);
  assert.equal(routeCable(game, input, first), 'correct');
  assert.equal(routeCable(game, input, second), 'correct');
  assert.equal(game.winStatus().won, true);
  assert.deepEqual(game.stats, { moves: 3, mistakes: 1 });
  assert(!measurePrecision(game.level.spec, 'cleaning', game.stats, true).perfect);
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
  const camera = createCamera();
  camera.setViewport(320, 700, 1);
  camera.fitWorld(game.level.world);
  camera.fitRegion(boardBounds(game, { portsOnly: true }), { left: 48, right: 48 });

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

test('Plugging counts each correct plug once without relaxing the win condition', (t) => {
  const { game, input } = startStage(t, COURSE_LEVELS.at(-1).id, 'plugging');
  for (const cable of game.level.cables) {
    input.selectConnector(cable, 1);
    assert.equal(input.selectPort(game.portsById.get(cable.portAId)), 'correct');
  }
  assert.deepEqual(game.winStatus(), { plugs: 20, seated: 0, total: 20, won: false });
  assert.equal(game.equipment.linked.size, 0);
  assert(game.equipment.units.every(({ count, online }) => count === 0 && !online));
  const cable = game.level.cables[0];
  input.selectConnector(cable, 1);
  input.selectPort(game.portsById.get(cable.portBId));
  assert.equal(game.winStatus().plugs, 20);
  input.selectConnector(cable, 1);
  input.detachSelection();
  assert.equal(game.winStatus().plugs, 19);
});

test('all course boards keep separate mobile inputs and destination buttons in both modes', () => {
  for (const spec of COURSE_LEVELS) for (const mode of ['cleaning', 'plugging']) {
    const game = loadLevel(spec, mode, false);
    game.settle();
    const portArea = boardBounds(game, { portsOnly: true });
    const lesson = mode === 'cleaning' || spec.intro === 'connect' ? spec.intro : null;
    for (const [w, h] of [[320, 568], [360, 800], [390, 844], [568, 320]]) {
      const context = spec.title + ' ' + mode + ' ' + w;
      const camera = createCamera();
      camera.setViewport(w, h, 1);
      camera.fitWorld(game.level.world);
      if (lesson || spec.courseGroup) {
        camera.fitRegion(portArea, { left: 48, right: 48 });
      }
      const project = (p) => camera.worldToScreen(p.x, p.y);
      const ends = handleEnds(game, camera, {
        tags: true, readableTags: !!lesson || ['desk', 'maker'].includes(spec.courseGroup),
      });
      assert.equal(ends.length, spec.cableCount * (mode === 'cleaning' ? 1 : 2), context);
      const map = h > 360 && !lesson && spec.courseGroup !== 'maker';
      const bottom = map ? 148 : 64;
      const controls = [
        { left: 0, top: 0, right: w, bottom: h < 360 ? 94 : 108 },
        { left: 12, top: h - 54, right: 164, bottom: h - 14 },
        { left: w - 106, top: h - bottom, right: w - 12, bottom: h - bottom + 44 },
      ];
      if (map) controls.push({ left: 188, top: h - 80, right: w - 12, bottom: h - 12 });
      const handles = layoutLooseHandles(ends, w, h, controls, game.level.ports.map(project));
      for (const end of ends) {
        const key = context + ' ' + end.id;
        if (!handles.has(end.id)) {
          assert(!end.needsHandle, key);
          for (const dx of [-6, 0, 6]) {
            const p = camera.screenToWorld(end.x + dx, end.y);
            const hit = game.hitConnector(p.x, p.y, GRAB_PX * 1.8 / camera.zoom);
            assert.equal(hit?.cable.id, end.cable.id, key);
            assert.equal(hit.end, end.end, key);
          }
          for (const marker of handles.values()) {
            assert(Math.abs(marker.x - end.x) >= looseHandleWidth(h) / 2 || Math.abs(marker.y - end.y) >= 22, key);
            if (end.tagX !== undefined) {
              assert(Math.abs(marker.x - end.tagX) >= (looseHandleWidth(h) + end.tagWidth) / 2
                || Math.abs(marker.y - end.tagY) >= (44 + end.tagHeight) / 2, key);
            }
          }
        }
        const targets = game.remainingTargets(end.cable).map(project);
        const buttons = placeTargets(targets, w, h, bottom);
        for (const [index, p] of buttons.entries()) {
          assert(p.x >= 32 && p.x <= w - 32 && p.y >= 124 && p.y <= h - bottom - 22, key);
          assert(buttons.slice(index + 1).every((q) => Math.abs(p.x - q.x) >= 64 || Math.abs(p.y - q.y) >= 44), key);
          assert(targets.every((q) => Math.abs(p.x - q.x) >= 32 || Math.abs(p.y - q.y) >= 22), key);
        }
      }
    }
  }
});

test('desktop play keeps the active equipment in frame below the HUD', () => {
  const camera = createCamera();
  camera.setViewport(1280, 720, 1);
  for (const spec of COURSE_LEVELS) {
    const game = loadLevel(spec, 'cleaning', false);
    game.settle();
    camera.fitWorld(game.level.world);
    camera.fitRegion(boardBounds(game));
    for (const d of game.equipment.subjects) {
      const start = camera.worldToScreen(d.x, d.y);
      const end = camera.worldToScreen(d.x + d.w, d.y + d.h);
      assert(start.x >= 0 && start.y >= 100 && end.x <= 1280 && end.y <= 720, spec.title + ' ' + d.kind);
    }
  }
});

// Read the instrument labels without a DOM or rasterizer.
function readPanels(game, options) {
  const labels = [];
  const ctx = new Proxy({
    createRadialGradient: () => ({ addColorStop() {} }),
    fillText: (text) => labels.push(text),
  }, { get: (target, key) => target[key] ?? (() => {}) });
  const view = { x: 0, y: 0, ...game.level.world };
  const moving = drawDeviceEffects(ctx, game.equipment, view, 1, { lowFx: true, ...options });
  return { labels, moving };
}

test('a switch reports an active data port before the entire rack is ready', (t) => {
  const { game, input } = startStage(t, COURSE_LEVELS[12].id);
  const { racks, linked } = game.equipment;
  const sw = racks[0].modules.find(({ device }) => device.kind === 'switch');
  const port = sw.required.find((p) => p.type === 'rj45');
  const cable = game.cablesById.get(port.correctCableId);
  assert(!readPanels(game, { animate: true }).moving);
  assert.equal(routeCable(game, input, cable), 'correct');
  assert(linked.has(cable.id) && !sw.online);
  assert.equal(sw.count, 1);
  assert(readPanels(game, { animate: true }).moving);
  assert(!readPanels(game).moving);
  assert(!readPanels(game).labels.includes('ONLINE'));
  input.selectConnector(cable, 1);
  assert(input.detachSelection());
  assert(!readPanels(game, { animate: true }).moving);
  for (const cord of game.level.cables) assert.equal(routeCable(game, input, cord), 'correct');
  assert(readPanels(game).labels.includes('ONLINE'));
});

test('the static card and reduced motion skip boot, even on the winning frame', (t) => {
  const { game, input } = startStage(t, 'easy-01');
  assert(!readPanels(game).labels.includes('SYSTEM ONLINE'));
  routeCable(game, input, game.level.cables[0]);
  const now = game.equipment.units[0].startedAt;
  assert(readPanels(game, { animate: true, now }).labels.includes('BOOTING'));
  const still = readPanels(game, { now });
  assert(still.labels.includes('SYSTEM ONLINE'));
  assert.equal(still.moving, false);
  assert.deepEqual(readPanels(game, { animate: true, now: now + BOOT_MS }).labels, still.labels);
});

for (const [stage, kind, count, starting, running] of [
  [19, 'microscope', 7, 'SCAN', 'LOCK'],
  [22, 'quantum', 7, 'COOL', '12 mK'],
  [24, 'quantum', 6, 'COOL', '12 mK'],
]) {
  test('stage ' + stage + ' responds to both ends of only the required instrument links', (t) => {
    const { game, input } = startStage(t, COURSE_LEVELS[stage - 1].id, 'plugging');
    const unit = game.equipment.units.find(({ device }) => device.kind === kind);
    const notices = [];
    game.onProgress = (_, devices) => notices.push(...devices);
    assert.equal(unit.required.length, count);
    assert(!readPanels(game).labels.includes(running));
    let cable, peer;
    for (const [index, port] of unit.required.entries()) {
      cable = game.cablesById.get(port.correctCableId);
      peer = game.portsById.get(port.id === cable.portAId ? cable.portBId : cable.portAId);
      input.selectConnector(cable, 1);
      assert.equal(input.selectPort(port), 'correct');
      assert.equal(unit.count, index);
      assert.equal(unit.online, false);
      input.selectConnector(cable, 0);
      assert.equal(input.selectPort(peer), 'correct');
    }
    assert(!game.won && unit.online);
    assert.equal(notices.filter((d) => d === unit.device).length, 1);
    assert(readPanels(game, { animate: true, now: unit.startedAt + BOOT_MS / 2 }).labels.includes(starting));
    assert(readPanels(game).labels.includes(running));

    notices.length = 0;
    const original = game.grabCable(cable, 0, peer.x, peer.y);
    assert(!unit.online && !game.equipment.linked.has(cable.id));
    game.restoreGrab(cable, 0, original);
    assert(unit.online && game.equipment.linked.has(cable.id));
    assert.equal(notices.length, 0);
    assert(readPanels(game, { animate: true, now: performance.now() }).labels.includes(running));
    input.selectConnector(cable, 0);
    assert(input.detachSelection());
    assert.equal(unit.count, count - 1);
    assert(!unit.online && !readPanels(game).labels.includes(running));
  });
}

function assertOnline(game) {
  const { linked, units } = game.equipment;
  const required = game.level.ports.filter((p) => p.correctCableId && !p.secondary);
  assert.equal(required.length, game.level.cables.length * 2);
  assert.equal(linked.size, game.level.cables.length);
  assert.equal(units.length, new Set(required.map((p) => p.deviceId)).size);
  assert.equal(units.flatMap((unit) => unit.required).length, required.length);
  assert(units.every((unit) => unit.online && unit.count === unit.required.length && unit.count > 0));
}

test('open chains move in order without detaching, including both banks of Twin Instruments', (t) => {
  const stages = COURSE_LEVELS.filter((s) => s.chains);
  assert.deepEqual(stages.map((s) => s.index), [8, 12, 15, 20, 23, 24]);
  for (const spec of stages) {
    const { game, input } = startStage(t, spec.id);
    for (const chain of spec.chains) {
      const ports = chain.map((name) => game.level.ports.find((p) => p.label === name));
      const leads = ports.map((p) => game.cablesById.get(p.correctCableId));
      assert.equal(ports[0].occupiedBy, null);
      assert.equal(leads.at(-1).ends[1].seatedPortId, null);
      assert.equal(routeCable(game, input, leads.at(-1)), 'reject');
      input.clearSelection();
      for (const [i, lead] of leads.entries()) {
        assert.equal(lead.ends[1].seatedPortId, ports[i + 1]?.id ?? null);
        assert.equal(routeCable(game, input, lead), 'correct');
      }
    }
    assert(game.cleanChain);
    assert(!loadLevel(spec, 'plugging', false).cleanChain);
  }
});

test('committed unplugs lose only the optional chain bonus, canceled drags do not', (t) => {
  const spec = COURSE_LEVELS[7];
  const { game, input } = startStage(t, spec.id);
  const first = game.level.cables.find((c) => c.chain && !game.portsById.get(c.portBId).occupiedBy);
  const origin = game.endPos(first, 1);
  const saved = game.grabCable(first, 1, origin.x, origin.y);
  game.restoreGrab(first, 1, saved);
  assert(game.cleanChain);
  assert.deepEqual(game.stats, { moves: 0, mistakes: 0 });
  input.selectConnector(first, 1);
  assert(input.detachSelection());
  assert(!game.cleanChain);
  for (const c of game.level.cables) assert.equal(routeCable(game, input, c), 'correct');
  assert(game.won && !game.cleanChain);
  assert.deepEqual(game.stats, { moves: spec.cableCount + 1, mistakes: 0 });
  assert(!measurePrecision(spec, 'cleaning', game.stats, true, game.cleanChain).perfect);
  assert(startStage(t, spec.id).game.cleanChain);
});

test('the offline port rejects input and either spare restores the same complete rack', (t) => {
  const spec = COURSE_LEVELS[16];
  assert(!levelGen(spec, 'plugging', false).ports.some((p) => p.closed || p.partnerId));
  for (const name of spec.outage.spares) {
    const { game, input } = startStage(t, spec.id);
    const failed = game.level.ports.find((p) => p.closed);
    const spare = game.level.ports.find((p) => p.label === name);
    const cable = game.cablesById.get(spare.correctCableId);
    assert.deepEqual(game.remainingTargets(cable).map((p) => p.label), spec.outage.spares);
    input.selectConnector(cable, 1);
    assert.equal(input.selectPort(failed), 'reject');
    assert.deepEqual(game.stats, { moves: 0, mistakes: 0 });
    assert.equal(game.findSnapPort(cable, failed.x, failed.y, 1, 1), null);
    assert.equal(input.selectPort(spare), 'correct');
    assert.deepEqual(game.remainingTargets(cable), []);
    input.selectConnector(cable, 0);
    assert.equal(input.selectPort(game.portsById.get(spare.partnerId)), 'reject');
    input.clearSelection();
    const revision = game.equipment.revision;
    input.selectConnector(cable, 1);
    assert.equal(input.selectPort(game.portsById.get(spare.partnerId)), 'correct');
    assert(game.equipment.revision > revision && game.equipment.linked.has(cable.id));
    input.selectConnector(cable, 1);
    assert.equal(input.selectPort(spare), 'correct');
    const pending = game.level.cables.filter((c) => c !== cable);
    const blocker = pending.find((c) => c.ends[1].seatedPortId);
    input.selectConnector(blocker, 1);
    input.detachSelection();
    const other = pending.find((c) => c.ends[1].seatedPortId);
    assert.equal(routeCable(game, input, other), 'correct');
    for (const c of pending) if (c !== other) assert.equal(routeCable(game, input, c), 'correct');
    assert(game.won);
    assertOnline(game);
    assert(!failed.occupiedBy && !game.portsById.get(spare.partnerId).occupiedBy);
    assert.equal(game.stats.mistakes, 0);
    assert(!measurePrecision(spec, 'cleaning', game.stats, true).perfect);
  }
});

test('the lab allows data first and recomputes suggested steps on unplug', (t) => {
  for (const spec of COURSE_LEVELS.slice(18)) {
    const { game, input } = startStage(t, spec.id, 'plugging');
    const steps = labSteps(game);
    assert(steps.every(({ total, linked, next }) => total && !linked && next));
    const c = game.cablesById.get(steps[2].next.correctCableId);
    input.selectConnector(c, 0);
    input.selectPort(game.portsById.get(c.portAId));
    assert.equal(labSteps(game)[2].linked, 0);
    assert.equal(routeCable(game, input, c), 'correct');
    assert.equal(labSteps(game)[2].linked, 1);
    input.selectConnector(c, 0);
    input.detachSelection();
    assert.equal(labSteps(game)[2].linked, 0);
    assert.match(puzzleHint(game), /POWER 0.*CONTROL 0.*DATA 0/);
  }
});

test('a clip retains both sockets, rejects the wrong tray and restores the grip on undo', () => {
  const board = createRoutingClips();
  const [wire] = board.wires;
  const original = { ...wire.mid };
  board.select(wire);
  board.move({ x: 320, y: 178 });
  assert.equal(wire.mid.y, 178);
  assert.equal(wire.cable.particles[0].x, wire.a.x);
  assert.equal(wire.cable.particles.at(-1).x, wire.b.x);
  assert.equal(board.drop(trayAt(wire.mid)), false);
  assert.equal(board.count, 0);
  assert.deepEqual(wire.mid, original);
  board.select(wire);
  board.move({ x: 310, y: 300 });
  assert(board.drop(trayAt(wire.mid)));
  assert.equal(board.count, 1);
  assert(!board.select(wire));
  board.undo();
  assert.equal(board.count, 0);
  assert.equal(board.stats.moves, 3);
  assert.equal(board.stats.mistakes, 1);
  assert(!measurePrecision(TRAY_CHALLENGE, 'routing', board.stats, true).perfect);
  assert.deepEqual(wire.mid, original);
  assert.equal(trayAt({ x: 40, y: TRAYS[1].y }), null);
});

test('the four routing clips lock into parallel lanes in all 24 orders', () => {
  function orders(items) {
    if (!items.length) return [[]];
    return items.flatMap((i) => orders(items.filter((j) => i !== j)).map((rest) => [i, ...rest]));
  }
  for (const order of orders([0, 1, 2, 3])) {
    const board = createRoutingClips();
    const lanes = new Set();
    for (const i of order) {
      assert(!board.complete);
      const wire = board.wires[i];
      const target = TRAYS[wire.cable.type === 'power' ? 1 : 0];
      assert(board.select(wire));
      assert(board.drop(target));
      assert.equal(trayAt(wire.mid), target);
      lanes.add(wire.mid.y);
      assert(wire.cable.particles.filter((p) => p.x >= 205 && p.x <= 435)
        .every((p) => p.pinned && Math.abs(p.y - wire.mid.y) < 0.01));
    }
    assert.equal(lanes.size, 4);
    assert(board.complete);
    assert(measurePrecision(TRAY_CHALLENGE, 'routing', board.stats, true).perfect);
    assert(!measurePrecision(TRAY_CHALLENGE, 'routing', board.stats, false).perfect);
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
  assertOnline(game);
  if (spec.chains) assert(game.cleanChain);
  if (spec.courseGroup === 'research') assert.match(puzzleHint(game), /READY/);
  if (COURSE_LEVELS.includes(spec)) {
    assert(measurePrecision(spec, 'cleaning', game.stats, true, game.cleanChain).perfect);
    assert(!measurePrecision(spec, 'cleaning', game.stats, false, game.cleanChain).perfect);
  }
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
    assert.equal(game.winStatus().plugs, 2 * spec.cableCount);
    assert(measurePrecision(spec, 'plugging', game.stats, true).perfect);
    assertOnline(game);
    const retry = loadLevel(spec, 'cleaning', false);
    assert.deepEqual(retry.level, levelGen(spec, 'cleaning', false));
  });
}

test('the preserved archive layouts remain solvable for compatibility', (t) => {
  for (const id of ['hard-10', 'the_f-10']) solveCleaning(t, getLevel(id));
});
