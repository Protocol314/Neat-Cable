import { navigate } from '../router.js';
import { createHUD } from '../hud.js';
import { session, setMonochrome } from '../../game/store.js';
import { MODES, TRAY_CHALLENGE as spec } from '../../game/modes.js';
import { BOARD, TRAYS, TRAY_WIDTH, TRAY_HEIGHT, createRoutingClips, trayAt } from '../../engine/routingClips.js';
import { drawRouting } from '../../render/drawRouting.js';
import { saveBonus, savePerfect, isProgressPersistent } from '../../storage/progress.js';
import { measurePrecision } from '../../game/objectives.js';
import { sfx } from '../../audio/sfx.js';
import { buildResultCard } from '../shareCard.js';
import { RESULT_SCENE_SIZE } from '../../share/capture.js';
import '../../styles/routing.css';

const mode = 'routing', stageLabel = 'BONUS';
const pct = (n, extent) => (100 * n / extent) + '%';

export function mount(root, { challenge } = {}) {
  const board = createRoutingClips();
  const initialMono = challenge?.mono ?? session.get().monochrome;
  let mono = initialMono, mixed = false;
  let drag = null, timer = 0;
  const host = document.createElement('div');
  host.className = 'screen routing';
  root.append(host);
  const hud = createHUD(host, {
    spec, mode, stageLabel, challenge,
    onMenu: () => { if (!board.complete) navigate('levelSelect', { focusLevel: spec.id }); },
    onReset: reset,
    onToggleMono() {
      if (board.complete || challenge) return;
      mono = !mono;
      mixed = true;
      setMonochrome(mono);
      paint();
    },
  });
  hud.setLesson(MODES.routing.hint);
  const panel = document.createElement('div');
  panel.className = 'routing__board';
  const canvas = document.createElement('canvas');
  canvas.width = BOARD.w * 2;
  canvas.height = BOARD.h * 2;
  canvas.setAttribute('aria-hidden', 'true');
  panel.append(canvas);
  const status = document.createElement('p');
  status.setAttribute('role', 'status');
  const controls = document.createElement('div');
  controls.className = 'routing__controls';
  host.append(panel, status, controls);

  function button(parent, name, cls, fn) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = cls;
    b.textContent = name;
    b.addEventListener('click', fn);
    parent.append(b);
    return b;
  }

  const grips = board.wires.map((wire) => {
    const b = button(panel, wire.cable.id, 'routing__grip', (e) => {
      // Pointer release is handled once, including a release away from the grip.
      if (e.detail === 0) choose(wire, true);
    });
    b.setAttribute('aria-label', wire.cable.id + ' · ' + wire.tray.name + ' cable');
    b.addEventListener('pointerdown', (e) => {
      if (drag || e.button !== 0 || board.complete) return;
      b.setPointerCapture(e.pointerId);
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false };
    });
    b.addEventListener('pointermove', (e) => {
      if (drag?.id !== e.pointerId) return;
      if (!drag.moved) {
        if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 5) return;
        drag.moved = true;
        board.select(wire);
        paint();
        sfx('pick');
      }
      const point = localPoint(e);
      board.move(point);
      positionGrip(b, wire);
      drawRouting(canvas, board, mono, trayAt(point));
    });
    b.addEventListener('pointerup', (e) => {
      if (drag?.id !== e.pointerId) return;
      const moved = drag.moved;
      drag = null;
      if (moved) drop(trayAt(localPoint(e)), false);
      else choose(wire, false);
    });
    b.addEventListener('lostpointercapture', (e) => {
      if (drag?.id === e.pointerId) cancel();
    });
    return b;
  });
  const rails = TRAYS.map((tray) => {
    const b = button(panel, '', 'routing__tray', (e) => drop(tray, !e.detail));
    b.style.width = pct(TRAY_WIDTH, BOARD.w);
    b.style.height = pct(TRAY_HEIGHT, BOARD.h);
    b.style.top = pct(tray.y, BOARD.h);
    return b;
  });
  const undo = button(controls, 'Undo clip', 'btn btn--small', () => {
    if (drag || board.complete) return;
    board.undo();
    sfx('pick');
    paint();
  });
  const clear = button(controls, 'Cancel', 'btn btn--small', cancel);
  const results = button(controls, 'NEAT! · Results ›', 'btn btn--primary', showResult);

  function localPoint(e) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(BOARD.w, (e.clientX - rect.left) * BOARD.w / rect.width)),
      y: Math.max(0, Math.min(BOARD.h, (e.clientY - rect.top) * BOARD.h / rect.height)),
    };
  }

  function positionGrip(b, wire) {
    b.style.left = pct(wire.mid.x, BOARD.w);
    b.style.top = pct(wire.mid.y, BOARD.h);
  }

  function paint(message) {
    hud.setMono(mono);
    hud.setProgress({ seated: board.count, total: board.wires.length });
    status.textContent = message || (board.selected
      ? board.selected.cable.id + ' selected · Choose a tray'
      : 'P = Power  ·  D = Data');
    grips.forEach((b, i) => {
      const wire = board.wires[i];
      b.hidden = wire.clipped;
      b.setAttribute('aria-pressed', String(board.selected === wire));
      b.style.setProperty('--wire', mono ? '#b6bfc8' : wire.cable.color);
      positionGrip(b, wire);
    });
    rails.forEach((b, i) => {
      const tray = TRAYS[i];
      const count = board.wires.filter((w) => w.tray === tray && w.clipped).length;
      b.setAttribute('aria-label', tray.name + ' tray · ' + count + '/2');
      b.disabled = board.complete;
    });
    undo.disabled = !board.count;
    clear.disabled = !board.selected;
    clear.hidden = undo.hidden = board.complete;
    results.hidden = !board.complete;
    drawRouting(canvas, board, mono);
  }

  function choose(wire, keyboard) {
    if (drag || board.complete) return;
    if (board.selected === wire) return cancel();
    board.select(wire);
    sfx('pick');
    paint();
    if (keyboard) rails[0].focus();
  }

  function cancel() {
    const previous = board.selected;
    drag = null;
    board.cancel();
    paint();
    if (previous) grips[board.wires.indexOf(previous)].focus({ preventScroll: true });
  }

  function drop(tray, keyboard) {
    if (drag || board.complete) return;
    const wire = board.selected;
    if (!wire) return paint('Select a cable tag first.');
    const ok = board.drop(tray);
    sfx(ok ? 'click' : 'dull');
    const message = ok ? wire.cable.id + ' · ' + tray.name + ' clip locked'
      : tray ? 'Wrong tray · ' + wire.cable.id + ' needs ' + wire.tray.name : 'Drop the tag onto a tray.';
    paint(message);
    if (board.complete) {
      const monoPure = mono && !mixed;
      const precision = measurePrecision(spec, mode, board.stats, monoPure);
      saveBonus(spec.id, monoPure);
      if (precision.perfect) savePerfect(spec.id, mode);
      sfx('chime');
      hud.setLesson('All four clips locked.');
      status.textContent = '✓ DATA 2/2  ·  ✓ POWER 2/2';
      const result = { spec, mode, mono: monoPure, stageLabel, precision, challenge, mixed, persistent: isProgressPersistent() };
      session.set({ lastResult: { ...result, renderCard() {
        const snapshot = (state, palette) => {
          const pane = document.createElement('canvas');
          pane.width = RESULT_SCENE_SIZE.w;
          pane.height = RESULT_SCENE_SIZE.h;
          drawRouting(pane, state, palette);
          return pane;
        };
        return buildResultCard({ ...result, beforeCanvas: snapshot(createRoutingClips(), initialMono), playCanvas: snapshot(board, mono) });
      } } });
      results.focus({ preventScroll: true });
      timer = setTimeout(showResult, 1050);
    } else if (keyboard) {
      const next = ok ? grips.find((b) => !b.hidden) : grips[board.wires.indexOf(wire)];
      next.focus();
    }
  }

  function showResult() {
    if (!board.complete || results.disabled) return;
    results.disabled = true;
    clearTimeout(timer);
    navigate('result');
  }

  function reset() {
    if (!board.complete) navigate('routing', { challenge });
  }
  function keyDown(e) {
    if (board.complete || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === 'Escape') cancel();
    if (e.key.toLowerCase() === 'r') reset();
  }
  window.addEventListener('keydown', keyDown);
  paint();
  grips[0].focus({ preventScroll: true });
  return () => {
    clearTimeout(timer);
    window.removeEventListener('keydown', keyDown);
  };
}
