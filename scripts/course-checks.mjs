/** Shared campaign and daily tests use the same input and layout paths as the game. */
import assert from 'node:assert/strict';
import { setSoundEnabled } from '../src/audio/sfx.js';
import { TIER_PARAMS } from '../src/config/tiers.js';
import { boardBounds, createCamera } from '../src/engine/camera.js';
import { attachInput, GRAB_PX } from '../src/engine/input.js';
import { loadLevel } from '../src/game/level.js';
import { measurePrecision, puzzleHint } from '../src/game/objectives.js';
import { handleEnds, layoutLooseHandles, looseHandleWidth } from '../src/ui/looseHandleLayout.js';
import { plugTrayLayout } from '../src/ui/plugTrayLayout.js';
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
  const plugging = mode === 'plugging';
  const portArea = boardBounds(game, { portsOnly: !plugging, includeCurves: plugging });
  const lesson = spec.intro;
  const alwaysShow = !plugging && !!(lesson || spec.courseGroup);
  const sizes = [[320, 568], [360, 800], [390, 844], [568, 320]];
  if (alwaysShow || plugging) sizes.push([320, 480], [360, 640], [480, 290]);
  if (plugging) sizes.push([320, 290], [375, 667], [390, 400], [370, 320], [370, 290], [369, 349], [844, 390]);
  for (const [w, h] of sizes) {
    const context = spec.id + ' ' + mode + ' ' + w + '×' + h;
    const camera = createCamera();
    camera.setViewport(w, h, 1);
    camera.fitWorld(game.level.world);
    const world = game.level.world;
    const tray = plugging ? plugTrayLayout(w, h, spec.cableCount) : null;
    const map = !plugging && h > 560 && !lesson && spec.courseGroup !== 'maker'
      && (TIER_PARAMS[spec.tier].minimap || world.w / w > 2.4);
    const mapWidth = Math.max(90, Math.min(200, w - 200));
    const mapHeight = Math.max(58, Math.min(150, Math.round(mapWidth * world.h / world.w)));
    const zoomTop = h - 58 - (map ? mapHeight + 8 : 0);
    const controlsTop = tray?.top ?? zoomTop;
    if (lesson || spec.courseGroup) camera.fitTouchBoard(portArea, controlsTop, plugging ? game.level.ports : null, tray?.sideInset);
    const project = (p) => camera.worldToScreen(p.x, p.y);
    if (tray) {
      const right = tray.left + tray.columns * tray.pairWidth + (tray.columns - 1) * tray.gap;
      const bottom = tray.top + tray.rows * tray.pairHeight + (tray.rows - 1) * tray.gap;
      assert((tray.pairWidth - 2) / 2 >= 44 && tray.pairHeight - 20 >= 44, context + ' touch size');
      assert(tray.size + Number(tray.pages > 1) <= tray.columns * tray.rows, context + ' navigation');
      assert(tray.size > 0 && tray.pages * tray.size >= spec.cableCount, context + ' access to all pairs');
      assert(tray.left >= 0 && right <= w && bottom <= h, context + ' clipped tray');
      for (const device of game.equipment.subjects) {
        const a = project(device);
        const b = project({ x: device.x + device.w, y: device.y + device.h });
        assert(a.x >= 9 && b.x <= w - 9 && a.y >= 104 && b.y <= controlsTop, context + ' clipped equipment');
      }
      if (w === 320 && h === 568 && spec.intro) {
        const devices = game.equipment.subjects;
        const span = Math.max(...devices.map(d => d.x + d.w)) - Math.min(...devices.map(d => d.x));
        assert(span * camera.zoom > 240, context + ' small introductory board');
      }
      assert(tray.inline ? tray.left >= 62 && right <= w - (tray.stackZoom ? 56 : 106) : bottom <= zoomTop, context);
      if (tray.stackZoom) assert(controlsTop >= 220, context + ' board height');
    }
    if (alwaysShow || tray) {
      const center = camera.worldToScreen(portArea.x + portArea.w / 2, portArea.y + portArea.h / 2);
      assert(Math.abs(center.y - (118 + controlsTop - 16) / 2) < 1, context + ' off-center board');
    }
    const ends = handleEnds(game, camera, {
      alwaysShow, tags: true, readableTags: !!lesson || ['desk', 'maker'].includes(spec.courseGroup),
    });
    assert.equal(ends.length, spec.cableCount * (mode === 'cleaning' ? 1 : 2), context);
    const bottom = 64 + (map ? mapHeight + 22 : 0);
    const controls = [
      { left: 0, top: 0, right: w, bottom: alwaysShow ? 104 : h < 360 ? 94 : 108 },
      { left: 12, top: h - 54, right: 164, bottom: h - 14 },
      { left: w - 106, top: zoomTop, right: w - 12, bottom: zoomTop + 44 },
    ];
    if (map) controls.push({ left: w - mapWidth - 12, top: h - mapHeight - 12, right: w - 12, bottom: h - 12 });
    const sockets = game.level.ports.map(project);
    const handles = tray ? null : layoutLooseHandles(ends, w, h, controls, sockets);
    if (alwaysShow) {
      assert.equal(handles.size, spec.cableCount, context);
      const remaining = ends.slice(1);
      const after = layoutLooseHandles(remaining, w, h, controls, sockets, handles);
      for (const end of remaining) assert.deepEqual(after.get(end.id), handles.get(end.id), context);
    }
    for (const end of ends) {
      const key = context + ' ' + end.id;
      const marker = handles?.get(end.id);
      if (tray) {
        assert(end.y >= 104 && end.y < controlsTop, key + ' obscured plug');
        if (tray.stackZoom) assert(end.x < w - 56, key + ' plug under zoom');
      } else if (marker) {
        const half = looseHandleWidth(h) / 2;
        assert(controls.every((box) => marker.x + half <= box.left || marker.x - half >= box.right
          || marker.y + 22 <= box.top || marker.y - 22 >= box.bottom), key);
        if (alwaysShow) assert(Math.hypot(marker.x - end.x, marker.y - end.y) <= 180, key + ' distant tag');
      } else {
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
      if (alwaysShow || tray) {
        for (const port of targets) {
          if (tray) assert(port.x > 44 && port.x < w - 44 && port.y < controlsTop && port.y >= 104, key + ' port near edge');
          assert(controls.every((box) => port.x < box.left || port.x > box.right
            || port.y < box.top || port.y > box.bottom), key + ' covered port');
        }
      }
      const buttons = placeTargets(targets, w, h, bottom);
      if (tray && targets.length === 2) {
        const [a, b] = targets, [p, q] = buttons;
        assert((q.x - p.x) * (b.x - a.x) + (q.y - p.y) * (b.y - a.y) >= 0, key + ' inverted labels');
        for (const [from, to, other] of [[a, p, b], [b, q, a]]) {
          const dx = to.x - from.x, dy = to.y - from.y;
          const length = Math.hypot(dx, dy);
          assert(length <= 96, key + ' distant guide');
          // Project the other socket onto the guide. Its ring must stay clear.
          const x = other.x - from.x, y = other.y - from.y;
          const t = Math.max(0, Math.min(1, (x * dx + y * dy) / (length * length)));
          assert(Math.hypot(x - t * dx, y - t * dy) >= 7, key + ' guide across socket');
        }
      }
      for (const [index, p] of buttons.entries()) {
        assert(p.x >= 32 && p.x <= w - 32 && p.y >= 124 && p.y <= h - bottom - 22, key);
        assert(buttons.slice(index + 1).every((q) => Math.abs(p.x - q.x) >= 64 || Math.abs(p.y - q.y) >= 44), key);
        assert(targets.every((q) => Math.abs(p.x - q.x) >= 32 || Math.abs(p.y - q.y) >= 22), key);
      }
    }
  }
}
