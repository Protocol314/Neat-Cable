/** Shared campaign and daily tests use the same input and layout paths as the game. */
import assert from 'node:assert/strict';
import { setSoundEnabled } from '../src/audio/sfx.js';
import { boardBounds, createCamera } from '../src/engine/camera.js';
import { attachInput, GRAB_PX } from '../src/engine/input.js';
import { loadLevel } from '../src/game/level.js';
import { measurePrecision, puzzleHint } from '../src/game/objectives.js';
import { handleEnds, layoutLooseHandles, looseHandleWidth } from '../src/ui/looseHandleLayout.js';
import { placeTargets } from '../src/ui/connectionFocus.js';

globalThis.window = new EventTarget();
globalThis.Path2D ??= class Path2D { moveTo() {} bezierCurveTo() {} };
setSoundEnabled(false);

export function startBoard(spec, mode = 'cleaning') {
  const game = loadLevel(spec, mode, false);
  const input = attachInput({ canvas: new EventTarget(), game });
  return { game, input };
}

export function routeCable(game, input, cable) {
  assert.equal(input.selectConnector(cable, 1), true);
  return input.selectPort(game.portsById.get(cable.portBId));
}

export function assertOnline(game) {
  const { linked, units } = game.equipment;
  const required = game.level.ports.filter((p) => p.correctCableId && !p.secondary);
  assert.equal(required.length, game.level.cables.length * 2);
  assert.equal(linked.size, game.level.cables.length);
  assert.equal(units.length, new Set(required.map((p) => p.deviceId)).size);
  assert.equal(units.flatMap((unit) => unit.required).length, required.length);
  assert(units.every((unit) => unit.online && unit.count === unit.required.length && unit.count > 0));
}

export function solveCleaning(spec) {
  const { game, input } = startBoard(spec);
  try {
    return solveBoard(spec, game, input);
  } finally {
    input.dispose();
  }
}

function solveBoard(spec, game, input) {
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
  if (spec.intro || spec.courseGroup) {
    assert(measurePrecision(spec, 'cleaning', game.stats, true, game.cleanChain).perfect);
    assert(!measurePrecision(spec, 'cleaning', game.stats, false, game.cleanChain).perfect);
  }
  return detachCount;
}

export function assertMobileInputs(spec, mode) {
  const game = loadLevel(spec, mode, false);
  game.settle();
  const portArea = boardBounds(game, { portsOnly: true });
  const lesson = mode === 'cleaning' || spec.intro === 'connect' ? spec.intro : null;
  for (const [w, h] of [[320, 568], [360, 800], [390, 844], [568, 320]]) {
    const context = spec.id + ' ' + mode + ' ' + w;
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
