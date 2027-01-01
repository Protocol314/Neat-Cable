import { canSeat } from './port.js';
import { sfx } from '../audio/sfx.js';

/**
 * Pointer and selection input. Dragging, tapping, and keyboard selection all
 * use the same seat rules. Unfinished pointer gestures can be rolled back.
 */

export const SNAP_PX = 30;
export const GRAB_PX = 24;
const DRAG_THRESHOLD_PX = 6;
const TOUCH_DRAG_THRESHOLD_PX = 10;
const DIRECT_PORT_PX = 6;
const EDGE_PAN_MARGIN = 44;
const EDGE_PAN_SPEED = 14;
const WRONG_POP_MS = 650;

function panEdge(position, size, inset = 0) {
  if (position < EDGE_PAN_MARGIN + inset) return -1;
  if (position > size - EDGE_PAN_MARGIN) return 1;
  return 0;
}

/**
 * `onFirstInteract(startedAt)` commits the first complete action. The
 * monotonic timestamp includes time spent in the gesture without counting a
 * first drag that was canceled or became a pinch.
 */
export function attachInput({ canvas, camera, game, spectator = false, callbacks = {} }) {
  const st = {
    mode: 'idle',
    grabbed: null,
    selected: null,
    snapPort: null,
    hover: null,
    pointer: { sx: 0, sy: 0, wx: 0, wy: 0 },
    pointers: new Map(),
    spaceHeld: false,
    frozen: false,
  };
  const popTimers = new Map();
  let press = null;
  let dragStart = null;
  let selectionStartedAt = 0;
  let interacted = false;
  let pinchDist = 0;
  let panLast = null;
  let hoverAt = 0;

  function refreshWorldPointer() {
    const w = camera.screenToWorld(st.pointer.sx, st.pointer.sy);
    st.pointer.wx = w.x;
    st.pointer.wy = w.y;
  }

  function readPointer(e) {
    const rect = canvas.getBoundingClientRect();
    st.pointer.sx = e.clientX - rect.left;
    st.pointer.sy = e.clientY - rect.top;
    refreshWorldPointer();
  }

  function hitConnector(e) {
    const { wx, wy } = st.pointer;
    const radius = GRAB_PX * (e.pointerType === 'touch' ? 1.8 : 1);
    return game.hitConnector(wx, wy, radius / camera.zoom);
  }

  function dropCandidate(cable, end) {
    const { wx, wy } = st.pointer;
    const r = SNAP_PX / camera.zoom;
    const nearest = game.nearestPortAny(wx, wy, r);
    if (!nearest || canSeat(cable, nearest, end)) return nearest;

    // The nearest jack owns a direct hit even at low zoom. Shrinking that
    // zone with the artwork redirected taps on occupied jacks to their neighbors.
    if (Math.hypot(wx - nearest.x, wy - nearest.y) * camera.zoom <= DIRECT_PORT_PX) return nearest;
    return game.findSnapPort(cable, wx, wy, r, end) || nearest;
  }

  function previewCandidate() {
    const { cable, end } = st.grabbed;
    const port = dropCandidate(cable, end);
    st.snapPort = canSeat(cable, port, end) ? port : null;
  }

  function validEnd(cable, end) {
    return (end === 0 || end === 1) && cable && game.cablesById.get(cable.id) === cable;
  }

  // A handle may be well away from its plug. Capture on the canvas so a
  // drag, a second finger and cancellation follow the same path as a direct grab.
  function beginConnectorPress(e, cable, end) {
    if (spectator || e.button !== 0 || !validEnd(cable, end)) return;
    onPointerDown(e, { cable, end });
  }

  function onPointerDown(e, handle = null) {
    if (st.frozen || ![0, 1, 2].includes(e.button)) return;
    canvas.setPointerCapture(e.pointerId);
    readPointer(e);
    const { sx, sy } = st.pointer;
    st.pointers.set(e.pointerId, { sx, sy });
    if (st.pointers.size === 2) { enterPinch(); return; }
    if (st.mode === 'pinch') return;

    const selectable = !spectator && !st.spaceHeld && e.button === 0;
    const touch = e.pointerType === 'touch';
    const hit = selectable ? handle ?? hitConnector(e) : null;
    // Pointer movement can arrive late or be coalesced into pointerup.
    // Keep the original press until a completed action commits the clock.
    press = { sx, sy, hit, selectable, touch, startedAt: performance.now() };
    st.mode = 'press';
  }

  function activatePress() {
    const threshold = press.touch ? TOUCH_DRAG_THRESHOLD_PX : DRAG_THRESHOLD_PX;
    if (Math.hypot(st.pointer.sx - press.sx, st.pointer.sy - press.sy) < threshold) return;
    if (press.hit) {
      const { cable, end } = press.hit;
      const { wx, wy } = st.pointer;
      clearSelection();
      dragStart = {
        original: game.grabCable(cable, end, wx, wy), time: press.startedAt,
        edgeX: panEdge(press.sx, camera.vw), edgeY: panEdge(press.sy, camera.vh, 52),
      };
      clearWrongTimer(cable, end);
      st.grabbed = press.hit;
      st.hover = null;
      st.mode = 'drag';
      sfx('pick');
    } else {
      panLast = press;
      st.mode = 'pan';
    }
    canvas.style.cursor = 'grabbing';
  }

  function onPointerMove(e) {
    if (st.frozen) return;
    const rec = st.pointers.get(e.pointerId);
    if (!rec && st.mode !== 'idle') return;
    readPointer(e);
    if (rec) {
      rec.sx = st.pointer.sx;
      rec.sy = st.pointer.sy;
    }

    if (st.mode === 'pinch') { updatePinch(); return; }
    if (st.mode === 'press') activatePress();
    if (st.mode === 'pan') {
      camera.panBy(panLast.sx - st.pointer.sx, panLast.sy - st.pointer.sy);
      panLast = { sx: st.pointer.sx, sy: st.pointer.sy };
      refreshWorldPointer();
    } else if (st.mode === 'drag') {
      previewCandidate();
    } else if (st.mode === 'idle') {
      hover(e);
    }
  }

  function hover(e) {
    if (spectator) return;
    const now = performance.now();
    if (now - hoverAt < 40) return;
    hoverAt = now;
    st.hover = hitConnector(e);
    canvas.style.cursor = st.hover ? 'grab' : st.spaceHeld ? 'grabbing' : 'default';
  }

  function resetGesture() {
    press = null;
    panLast = null;
    st.mode = 'idle';
    canvas.style.cursor = 'default';
  }

  function endPinchPointer() {
    if (st.pointers.size >= 2) pinchDist = pinchGeometry().distance;
    else if (st.pointers.size === 0) resetGesture();
  }

  function onPointerUp(e) {
    if (!st.pointers.delete(e.pointerId) || st.frozen) return;
    if (st.mode === 'pinch') { endPinchPointer(); return; }

    readPointer(e);
    if (st.mode === 'press') activatePress();
    const tap = st.mode === 'press' && press.selectable ? press : null;
    const wasDrag = st.mode === 'drag';
    resetGesture();
    if (wasDrag) releaseDrag();
    else if (tap) {
      // Small finger drift on lift must not redirect a tap to an adjacent socket.
      if (tap.touch && st.selected) {
        st.pointer.sx = tap.sx;
        st.pointer.sy = tap.sy;
        refreshWorldPointer();
      }
      handleTap(tap.hit, tap.startedAt);
    }
  }

  function onPointerCancel(e) {
    // Normal pointerup has already removed the pointer before capture loss.
    if (!st.pointers.delete(e.pointerId) || st.frozen) return;
    if (st.mode === 'pinch') { endPinchPointer(); return; }
    cancelDrag();
    resetGesture();
  }

  function onPointerLeave() {
    st.hover = null;
  }

  function recordInteraction(startedAt) {
    if (interacted) return;
    interacted = true;
    callbacks.onFirstInteract?.(startedAt);
  }

  function clearSelection() {
    if (!st.selected) return;
    st.selected = null;
    callbacks.onSelectionChange?.(null);
  }

  function selectConnector(cable, end, startedAt = performance.now()) {
    if (spectator || st.frozen || st.mode !== 'idle') return false;
    if (!validEnd(cable, end)) return false;
    st.selected = { cable, end };
    selectionStartedAt = startedAt;
    callbacks.onSelectionChange?.(st.selected);
    sfx('pick');
    return true;
  }

  function selectPort(port) {
    if (st.frozen || st.mode !== 'idle' || !st.selected || !port || game.portsById.get(port.id) !== port) return null;
    const { cable, end } = st.selected;
    if (cable.ends[end].seatedPortId === port.id) {
      clearSelection();
      return null;
    }
    if (!canSeat(cable, port, end)) {
      sfx('dull');
      callbacks.onSeatResult?.('reject', cable, port);
      return 'reject';
    }
    const startedAt = selectionStartedAt;
    clearSelection();
    recordInteraction(startedAt);
    clearWrongTimer(cable, end);
    return insertCable(cable, end, port);
  }

  function detachSelection() {
    if (st.frozen || st.mode !== 'idle' || !st.selected) return false;
    const { cable, end } = st.selected;
    if (!cable.ends[end].seatedPortId) return false;
    const pos = game.endPos(cable, end);
    const startedAt = selectionStartedAt;
    clearSelection();
    recordInteraction(startedAt);
    clearWrongTimer(cable, end);
    game.grabCable(cable, end, pos.x, pos.y);
    game.dropFree(cable, end);
    callbacks.onSeatResult?.('drop', cable, null);
    return true;
  }

  function handleTap(hit, startedAt) {
    if (st.selected) {
      const port = dropCandidate(st.selected.cable, st.selected.end);
      if (port) {
        selectPort(port);
        return;
      }
      clearSelection();
    }
    if (hit) selectConnector(hit.cable, hit.end, startedAt);
  }

  function releaseDrag() {
    const { cable, end } = st.grabbed;
    const port = dropCandidate(cable, end);
    const { wx, wy } = st.pointer;
    recordInteraction(dragStart.time);
    st.grabbed = null;
    st.snapPort = null;
    dragStart = null;

    if (canSeat(cable, port, end)) {
      insertCable(cable, end, port);
      return;
    }
    game.dropFree(cable, end, port, { x: wx, y: wy });
    if (port) sfx('dull');
    callbacks.onSeatResult?.(port ? 'reject' : 'drop', cable, port);
  }

  function insertCable(cable, end, port) {
    game.seat(cable, end, port);
    if (port.correctCableId === cable.id) {
      const seatedAt = performance.now();
      sfx('click');
      callbacks.onSeatResult?.('correct', cable, port);
      game.winCheck(seatedAt);
      return 'correct';
    }
    game.markWrong(cable, end);
    sfx('reject');
    game.flashPort(port);
    scheduleWrongPop(cable, end, port);
    callbacks.onSeatResult?.('wrong', cable, port);
    return 'wrong';
  }

  function clearWrongTimer(cable, end) {
    const key = cable.ends[end];
    clearTimeout(popTimers.get(key));
    popTimers.delete(key);
  }

  function scheduleWrongPop(cable, end, port) {
    const key = cable.ends[end];
    const stamp = key.wrongAt;
    clearWrongTimer(cable, end);
    const t = setTimeout(() => {
      popTimers.delete(key);
      if (key.wrongAt === stamp && game.isWrongSeated(cable, end, port.id)) {
        game.popOut(cable, end, port);
      }
    }, Math.max(0, stamp + WRONG_POP_MS - performance.now()));
    popTimers.set(key, t);
  }

  function cancelDrag() {
    if (!st.grabbed) return;
    const { cable, end } = st.grabbed;
    const { original } = dragStart;
    st.grabbed = null;
    st.snapPort = null;
    dragStart = null;
    const restored = game.restoreGrab(cable, end, original);
    if (restored && original.wrongAt && restored.correctCableId !== cable.id) {
      scheduleWrongPop(cable, end, restored);
    }
  }

  function onWheel(e) {
    if (st.frozen) return;
    e.preventDefault();
    const rect = canvas.getBoundingClientRect();
    camera.zoomAt(e.clientX - rect.left, e.clientY - rect.top, Math.exp(-e.deltaY * 0.0012));
    refreshWorldPointer();
    if (st.mode === 'drag') previewCandidate();
  }

  function enterPinch() {
    cancelDrag();
    // A pinch takes over a pending first gesture without starting the clock.
    if (!interacted) clearSelection();
    press = null;
    panLast = null;
    st.hover = null;
    st.mode = 'pinch';
    pinchDist = pinchGeometry().distance;
  }

  function pinchGeometry() {
    const [a, b] = st.pointers.values();
    return {
      distance: Math.hypot(a.sx - b.sx, a.sy - b.sy) || 1,
      cx: (a.sx + b.sx) / 2,
      cy: (a.sy + b.sy) / 2,
    };
  }

  function updatePinch() {
    if (st.pointers.size < 2) return;
    const { distance, cx, cy } = pinchGeometry();
    camera.zoomAt(cx, cy, distance / pinchDist);
    pinchDist = distance;
  }

  function onKeyDown(e) {
    if (st.frozen || e.defaultPrevented) return;
    if (e.key === 'Escape') clearSelection();
    if (e.target?.closest?.('button, summary, input, select, textarea, a, [contenteditable]')) return;
    if (e.code === 'Space') {
      st.spaceHeld = true;
      if (st.mode === 'idle') canvas.style.cursor = 'grabbing';
      e.preventDefault();
    } else if (e.key === 'r' || e.key === 'R') {
      callbacks.onResetKey?.();
    }
  }

  function onKeyUp(e) {
    if (e.code !== 'Space') return;
    st.spaceHeld = false;
    if (st.mode === 'idle') canvas.style.cursor = 'default';
  }

  function onContextMenu(e) { e.preventDefault(); }

  function update() {
    if (st.frozen || st.mode !== 'drag' || !st.grabbed) return;
    refreshWorldPointer();

    // Grabbing a plug or tag near an edge should not slide the sockets
    // under the finger. Re-entering that edge intentionally pans as usual.
    const dx = panEdge(st.pointer.sx, camera.vw);
    const dy = panEdge(st.pointer.sy, camera.vh, 52);
    if (dx !== dragStart.edgeX) dragStart.edgeX = 0;
    if (dy !== dragStart.edgeY) dragStart.edgeY = 0;
    const panX = dragStart.edgeX ? 0 : dx * EDGE_PAN_SPEED;
    const panY = dragStart.edgeY ? 0 : dy * EDGE_PAN_SPEED;
    if (panX || panY) {
      camera.panBy(panX, panY);
      refreshWorldPointer();
    }

    previewCandidate();
    let tx = st.pointer.wx, ty = st.pointer.wy;
    const p = st.snapPort;
    if (p) {
      const r = SNAP_PX / camera.zoom;
      const d = Math.hypot(p.x - tx, p.y - ty);
      const k = Math.max(0, 0.45 * (1 - d / r));
      tx += (p.x - tx) * k;
      ty += (p.y - ty) * k;
    }
    game.setDragTarget(st.grabbed.cable, st.grabbed.end, tx, ty);
  }

  function freeze() {
    st.frozen = true;
    cancelDrag();
    clearSelection();
    st.hover = null;
    st.pointers.clear();
    resetGesture();
  }

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerCancel);
  canvas.addEventListener('lostpointercapture', onPointerCancel);
  canvas.addEventListener('pointerleave', onPointerLeave);
  canvas.addEventListener('wheel', onWheel, { passive: false });
  canvas.addEventListener('contextmenu', onContextMenu);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);

  function dispose() {
    for (const t of popTimers.values()) clearTimeout(t);
    popTimers.clear();
    canvas.removeEventListener('pointerdown', onPointerDown);
    canvas.removeEventListener('pointermove', onPointerMove);
    canvas.removeEventListener('pointerup', onPointerUp);
    canvas.removeEventListener('pointercancel', onPointerCancel);
    canvas.removeEventListener('lostpointercapture', onPointerCancel);
    canvas.removeEventListener('pointerleave', onPointerLeave);
    canvas.removeEventListener('wheel', onWheel);
    canvas.removeEventListener('contextmenu', onContextMenu);
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
  }

  return {
    state: st, update, freeze, dispose, beginConnectorPress, selectConnector, selectPort, clearSelection, detachSelection,
    // The HUD can preview the exact timestamp that recordInteraction will commit.
    get pendingSince() {
      if (interacted) return null;
      if (dragStart) return dragStart.time;
      if (st.selected) return selectionStartedAt;
      return press?.hit ? press.startedAt : null;
    },
  };
}
