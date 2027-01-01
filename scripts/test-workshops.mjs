import assert from 'node:assert/strict';
import { test } from 'node:test';
import { WORKSHOPS, PATCH_BOARDS, getPatchBoard } from '../src/config/workshops.js';
import { createPatchBoard, minimumActions, trayFor } from '../src/game/patchBoard.js';
import { patchLayout, liftedWire, wireShape, zoneAt } from '../src/engine/patchLeads.js';
import { challengeUrl, parseChallenge, targetDelta } from '../src/share/challengeLink.js';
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
    assert.equal(spec.cableCount, spec.leads.length);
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
    const extra = ({ A2: 1, R2: 1, B1: 1, B2: 1, D1: 4, D2: 6 })[spec.code] ?? 0;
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

test('audio channels depend on their own upstream signal and go silent when it is removed', () => {
  const b = createPatchBoard(getPatchBoard('stereo-check'));
  for (const i of [2, 3, 1]) { b.select(i); b.connect(i); }
  assert.deepEqual(b.signals(), [false, true, false, true]);
  b.select(1);
  b.unplug();
  assert.deepEqual(b.signals(), [false, false, false, false]);
  assert.equal(b.linked, 2);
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
    for (const i of b.spec.inputs) { b.select(i); b.connect(i); }
    assert(!b.complete);
    if (b.spec.trays) {
      b.select(0);
      assert.equal(b.clip('COPPER'), 'wrong');
      assert.equal(b.clipped.size, 0);
      assert.equal(b.clip('FIBER'), 'clipped');
      assert(!b.select(0));
    } else {
      assert.equal(b.take(2), 'idle');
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
      for (const wrong of [hash.replace('/1/patch', '/2/patch'), hash.replace('/patch/', '/cleaning/'),
        hash.replace(spec.id, 'easy-01'), hash.replace('workshop/', 'stage/'), hash.replace('14923', '86400001')]) {
        assert.equal(parseChallenge(wrong), null);
      }
    }
  }
});

test('plug and input hit areas stay separate with usable sizes on short or narrow displays', () => {
  for (const spec of PATCH_BOARDS) {
    for (const [w, h] of [[288, 210], [304, 310], [354, 380], [520, 210], [800, 420]]) {
      const layout = patchLayout(spec, w, h);
      const sockets = layout.inputs.map(p => p.box);
      const plugs = layout.sources.map(p => p.box);
      for (const [i, rect] of [...plugs, ...sockets].entries()) {
        assert(rect.x >= 0 && rect.x + rect.w <= w && rect.y >= 0 && rect.y + rect.h <= h);
        assert(rect.w >= 44 && rect.h >= 44);
        assert.equal(zoneAt([...plugs, ...sockets], rect.x + rect.w / 2, rect.y + rect.h / 2), i);
      }
      assert(Math.max(...plugs.map(b => b.y + b.h)) < Math.min(...sockets.map(b => b.y)));
      for (const [i, p] of layout.sources.entries()) {
        assert.equal(zoneAt(plugs, p.x, p.tip), i);
        const target = layout.inputs[i];
        assert.equal(zoneAt(sockets, target.x, target.y), i);
        if (spec.take != null && !spec.leads[i].needs.length) {
          const takeZones = layout.inputs.map(p => p.takeBox);
          for (const y of [target.takeY - 9, target.takeY + 9, target.y, h - 10]) {
            assert.equal(zoneAt(takeZones, target.x, y), i);
          }
        }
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
