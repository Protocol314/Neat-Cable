import assert from 'node:assert/strict';
import { test } from 'node:test';
import { WORKSHOPS, PATCH_BOARDS, getPatchBoard } from '../src/config/workshops.js';
import { createPatchBoard, minimumActions, trayFor } from '../src/game/patchBoard.js';
import { patchLayout, liftedWire, wireShape, zoneAt } from '../src/engine/patchLeads.js';
import { challengeUrl, parseChallenge, targetDelta } from '../src/share/challengeLink.js';
import { instruction, trayPrompt, waitingFor } from '../src/ui/patchHints.js';
import { resultMeta } from '../src/ui/resultMeta.js';

function solve(board) {
  const { leads } = board.spec;
  for (let step = 0; step < leads.length * 2 && board.phase === 'patch'; step++) {
    const free = leads.findIndex((_, i) => board.owner(i) === -1);
    if (free === -1) {
      const blocker = leads.findIndex((_, i) => !board.correct(i));
      assert(board.select(blocker));
      assert(board.unplug());
    } else {
      assert(board.select(free));
      assert.equal(board.connect(free), 'linked');
    }
  }
  assert.deepEqual(board.signals(), leads.map(() => true));
  if (board.phase === 'take') assert.equal(board.take(board.spec.take), 'live');
  if (board.phase === 'tray') {
    for (const [i, wire] of leads.entries()) {
      assert(board.select(i));
      assert.equal(board.clip(trayFor(wire)), 'clipped');
    }
  }
  assert(board.complete);
}

test('five independent workshops have stable IDs, legal jacks and acyclic signal chains', () => {
  assert.equal(WORKSHOPS.length, 5);
  assert.equal(PATCH_BOARDS.length, 10);
  assert.equal(new Set(PATCH_BOARDS.map(b => b.code)).size, 10);
  for (const spec of PATCH_BOARDS) {
    assert.equal(getPatchBoard(spec.id), spec);
    assert.equal(spec.recordRevision, 2);
    assert.equal(spec.cableCount, 8);
    assert.equal(spec.cableCount, spec.leads.length);
    assert(spec.crossed.length >= (spec.number === 1 ? 2 : 4));
    assert(spec.inputs.filter((input, i) => input !== i).length >= 6);
    if (spec.trays) {
      for (let col = 0; col < spec.inputs.length; col += 2) {
        const rx = spec.inputs[col], net = spec.inputs[col + 1];
        assert.equal(spec.leads[rx].input, 'ABCD'[col / 2] + ' RX');
        assert.equal(spec.leads[net].input, 'ABCD'[col / 2] + ' NET');
        assert.deepEqual(spec.leads[net].needs, [rx]);
      }
    }
    const indices = spec.leads.map((_, i) => i);
    assert.deepEqual([...spec.inputs].sort(), indices);
    for (const key of ['out', 'input']) {
      assert.equal(new Set(spec.leads.map(l => l[key])).size, spec.cableCount);
    }
    for (const [i, lead] of spec.leads.entries()) {
      assert(lead.needs.every(j => j >= 0 && j < i));
      assert(lead.out.length <= 5 && lead.input.length <= 5);
    }
    const board = createPatchBoard(spec);
    assert.equal(board.linked, 0);
    for (const [i, j] of spec.crossed || []) {
      assert.equal(spec.leads[i].type, spec.leads[j].type);
      assert.equal(board.owner(j), i);
      assert.notEqual(i, j);
    }
  }
});

for (const spec of PATCH_BOARDS) {
  test(spec.code + ' ' + spec.title + ' can be solved at the minimum with the public controls', () => {
    const board = createPatchBoard(spec);
    const initial = JSON.stringify(spec);
    solve(board);
    // Only the second board in each room needs a manual cycle break.
    const extra = Number(spec.number === 2) + (spec.trays ? 8 : spec.take != null ? 1 : 0);
    assert.equal(board.stats.moves, spec.cableCount + extra);
    assert.equal(minimumActions(spec), board.stats.moves);
    assert(board.precision(true).perfect);
    assert(!board.precision(false).perfect);
    assert.equal(board.select(0), false);
    assert.equal(board.unplug(), false);
    assert.equal(board.connect(0), 'idle');
    assert.equal(board.take(0), 'idle');
    assert.equal(board.clip('COPPER'), 'idle');
    assert.equal(JSON.stringify(spec), initial);
    assert.equal(createPatchBoard(spec).linked, 0);
  });
}

test('blocked leads point to the free end of each chain or a necessary unplug', () => {
  for (const [id, index, first, action] of [
    ['cue-mix', 3, 3, 'unplug'], ['print-queue', 2, 2, 'unplug'],
    ['remote-feed', 0, 1, 'move'], ['orbit-clock', 4, 0, 'move'],
    ['spine-link', 3, 1, 'move'], ['spine-link', 6, 6, 'unplug'],
    ['remote-feed', 4, 4, 'unplug'], ['orbit-clock', 7, 7, 'unplug'],
    ['stereo-check', 0, 4, 'move'], ['cold-boot', 3, 5, 'move'],
  ]) {
    const b = createPatchBoard(getPatchBoard(id));
    assert.equal(b.blockedStep(), null);
    b.select(index);
    assert.deepEqual(b.blockedStep(), { action, lead: first });
    assert(instruction(b).includes(b.spec.leads[first].out + ' first.'));
    assert.equal(b.connect(index), 'occupied');
    assert.deepEqual(b.stats, { moves: 0, mistakes: 0 });
    for (let n = 0; n < b.spec.cableCount && !b.correct(index); n++) {
      const step = b.blockedStep();
      if (step?.action === 'unplug') assert(b.unplug());
      else {
        const i = step?.lead ?? index;
        if (b.selected !== i) b.select(i);
        assert.equal(b.blockedStep(), null);
        assert.equal(b.connect(i), 'linked');
      }
      if (b.phase === 'patch' && !b.correct(index)) b.select(index);
    }
    assert(b.correct(index));
    assert.equal(b.blockedStep(), null);
    solve(b);
    assert(b.precision(true).perfect);
  }
});

test('signal and tray hints name a remaining task without changing progress', () => {
  const b = createPatchBoard(getPatchBoard('rack-pair'));
  for (const i of [4, 1, 2, 0, 3, 6, 5, 7]) {
    b.select(i);
    assert.equal(b.connect(i), 'linked');
    assert.equal(waitingFor(b, 4), i === 4 ? 'A NET linked. Waiting for ODF 2.' : '');
  }
  assert.equal(b.phase, 'tray');
  assert.match(trayPrompt(b, 'FIBER'), /LC plug/);
  assert.match(trayPrompt(b, 'COPPER'), /RJ45 plug/);
  assert.equal(b.selected, null);
  for (const i of [0, 1, 2, 3]) {
    b.select(i);
    assert.equal(b.blockedStep(), null);
    assert.equal(b.clip('FIBER'), 'clipped');
  }
  assert.match(trayPrompt(b, 'FIBER'), /full.*RJ45/);
  assert.deepEqual(b.stats, { moves: 12, mistakes: 0 });
});

test('audio channels depend on their own upstream signal and go silent when it is removed', () => {
  const b = createPatchBoard(getPatchBoard('stereo-check'));
  for (const i of [6, 7, 5, 3, 1]) { b.select(i); assert.equal(b.connect(i), 'linked'); }
  assert.deepEqual(b.signals(), [false, true, false, true, false, true, false, true]);
  b.select(1);
  b.unplug();
  assert.deepEqual(b.signals(), Array(8).fill(false));
  assert.equal(b.linked, 4);
  b.select(0);
  assert.equal(b.connect(1), 'wrong');
  assert.equal(b.connect(3), 'occupied');
  assert.equal(b.stats.mistakes, 1);
  b.cancel();
  solve(b);
  assert(!b.precision(true).perfect);
});

test('a wrong broadcast cut or wrong cable tray never advances the final task', () => {
  for (const id of ['first-take', 'rack-pair']) {
    const b = createPatchBoard(getPatchBoard(id));
    assert.equal(b.take(0), 'idle');
    assert.equal(b.clip('COPPER'), 'idle');
    while (b.phase === 'patch') {
      const free = b.spec.inputs.find(i => b.owner(i) < 0);
      assert(b.select(free));
      assert.equal(b.connect(free), 'linked');
    }
    assert(!b.complete);
    if (b.spec.trays) {
      b.select(0);
      assert.equal(b.clip('COPPER'), 'wrong');
      assert.equal(b.clipped.size, 0);
      assert.equal(b.clip('FIBER'), 'clipped');
      assert(!b.select(0));
    } else {
      assert.equal(b.take(3), 'idle');
      assert.equal(b.take(1), 'wrong');
    }
    assert.equal(b.stats.mistakes, 1);
    assert(!b.complete);
  }
});

test('all workshop links restore their own layout, palette and personal target', () => {
  for (const spec of PATCH_BOARDS) {
    for (const mono of [true, false]) {
      const result = { spec, mono, mode: 'patch', stageScore: { timeMs: 14923 } };
      const hash = new URL(challengeUrl(result)).hash;
      const challenge = parseChallenge(hash);
      assert.deepEqual(challenge, { spec, mono, course: null, mode: 'patch', targetMs: 14923 });
      assert.equal(targetDelta({ ...result, challenge }), 0);
      assert(resultMeta(result).shareText.includes(spec.roomTitle));
      for (const wrong of [hash.replace('/2/patch', '/1/patch'), hash.replace('/2/patch', '/3/patch'), hash.replace('/patch/', '/cleaning/'),
        hash.replace(spec.id, 'easy-01'), hash.replace('workshop/', 'stage/'), hash.replace('14923', '86400001')]) {
        assert.equal(parseChallenge(wrong), null);
      }
    }
  }
});

test('plug and input hit areas stay separate with usable sizes on short or narrow displays', () => {
  for (const spec of PATCH_BOARDS) {
    for (const w of [288, 304, 320, 344, 374, 383, 384, 412, 520, 820]) for (const h of [210, 232, 243, 268, 290, 310, 365, 410]) {
      const layout = patchLayout(spec, w, h);
      const sockets = layout.inputs.map(p => p.box);
      const plugs = layout.sources.map(p => p.box);
      for (const [i, rect] of [...plugs, ...sockets].entries()) {
        assert(rect.x >= 0 && rect.x + rect.w <= w && rect.y >= 0 && rect.y + rect.h <= h);
        assert(rect.w >= 44 && rect.h >= 44);
        for (const other of [...plugs, ...sockets].slice(i + 1)) {
          assert(rect.x + rect.w <= other.x || other.x + other.w <= rect.x
            || rect.y + rect.h <= other.y || other.y + other.h <= rect.y);
        }
        assert.equal(zoneAt([...plugs, ...sockets], rect.x + rect.w / 2, rect.y + rect.h / 2), i);
      }
      assert(Math.max(...plugs.map(b => b.y + b.h)) < Math.min(...sockets.map(b => b.y)));
      if (spec.trays) {
        assert(layout.trayLabelY + 9 < layout.trays[0].y);
        if (layout.staggered && h >= 232) {
          assert(Math.max(...plugs.map(b => b.y + b.h)) < layout.trays[0].y);
        }
        assert(layout.trays[0].y + layout.trays[0].h < Math.min(...sockets.map(b => b.y)));
      }
      for (const [i, p] of layout.sources.entries()) {
        assert.equal(zoneAt(plugs, p.x, p.tip), i);
        // Include the full TS/TRS metal nose and the top of a seated boot.
        assert.equal(zoneAt(plugs, p.x, p.tip + 1.78 * layout.radius + 4), i);
        const target = layout.inputs[i];
        assert.equal(zoneAt(sockets, target.x, target.y), i);
        assert.equal(zoneAt(sockets, target.x, target.y - 1.55 * layout.radius - 3), i);
        if (spec.take != null && !spec.leads[i].needs.length) {
          const takeZones = layout.inputs.map(p => p.takeBox);
          for (const y of [target.takeY - 9, target.takeY + 9, target.y, target.box.y + target.box.h - 10]) {
            assert.equal(zoneAt(takeZones, target.x, y), i);
          }
        }
      }
    }
  }
});

test('clipped leads turn behind the tray, even on tall boards', () => {
  for (const spec of PATCH_BOARDS.filter(s => s.trays)) {
    const b = createPatchBoard(spec);
    solve(b);
    for (const [w, h] of [[288, 210], [374, 365], [820, 410]]) {
      const layout = patchLayout(spec, w, h);
      const tray = layout.trays[0];
      for (const i of b.clipped) {
        const points = wireShape(b, layout, i);
        const turns = points.slice(1, -1);
        assert(turns.every(p => p.y > tray.y && p.y < tray.y + tray.h));
        // The spline uses two neighbours per end to set its tangent.
        assert(points.slice(0, 3).every(p => p.x === layout.sources[i].x));
        assert(points.slice(-3).every(p => p.x === layout.inputs[i].x));
      }
    }
  }
});

test('dragging is reversible and all cable paths stay finite, including the tray guides', () => {
  for (const spec of PATCH_BOARDS) {
    const b = createPatchBoard(spec);
    const layout = patchLayout(spec, 320, 250);
    const original = b.routes.slice();
    for (const i of spec.inputs) {
      const lifted = liftedWire(b, layout, i);
      for (let t = 0; t < 16; t++) lifted.step(t * 20 + 5, 210);
      assert(lifted.particles.every(p => Number.isFinite(p.x) && Number.isFinite(p.y)));
      assert.equal(lifted.particles.at(-1).x, 305);
    }
    assert.deepEqual(b.routes, original);
    solve(b);
    for (const i of spec.inputs) {
      const points = wireShape(b, layout, i);
      assert.equal(points[0].x, layout.sources[i].x);
      assert.equal(points.at(-1).x, layout.inputs[i].x);
    }
  }
});
