import { endParticle } from './cable.js';
import { sfx } from '../audio/sfx.js';

/**
 * Pointer FSM (grab / drag / release / pan / pinch) and the Seat State
 * Machine. Both cable ends are grabbable; a grab always carries
 * {cable, end}. Release rules per end:
 *   - no port near / type mismatch / occupied  → reject (drop free, bounce)
 *   - port is one of the cable's two designated ports → correct seat (+ winCheck)
 *   - type match but not this cable's port → wrong seat → pops out after 650 ms
 */

export const SNAP_PX = 30;   // screen-space snap radius
export const GRAB_PX = 24;   // screen-space grab radius
const EDGE_PAN_MARGIN = 44;  // auto-pan band while dragging (CSS px)
const EDGE_PAN_SPEED = 14;   // CSS px per physics step
const WRONG_POP_MS = 650;

/**
 * @param {{
 *   canvas: HTMLCanvasElement,
 *   camera: ReturnType<import('./camera.js').createCamera>,
 *   game: any,
 *   spectator?: boolean, View mode: camera only, no cable interaction
 *   callbacks?: {
 *     onFirstInteract?: () => void,
 *     onSeatResult?: (result: 'correct'|'wrong'|'reject'|'drop', cable: any, port: any) => void,
 *     onResetKey?: () => void,
 *   },
 * }} opts
 */
export function attachInput({ canvas, camera, game, spectator = false, callbacks = {} }) {
  const st = {
    mode: 'idle', // 'idle' | 'pan' | 'drag' | 'pinch'
    /** @type {{cable: any, end: 0|1}|null} */
    grabbed: null,
    snapPort: null,
    /** @type {{cable: any, end: 0|1}|null} */
    hover: null,
    pointer: { sx: 0, sy: 0, wx: 0, wy: 0 },
    pointers: new Map(), // pointerId -> {sx, sy}
    spaceHeld: false,
    pinchDist: 0,
    panLast: null,
    frozen: false,
    interacted: false,
  };
  /** pending wrong-seat ejection timers — cleared on dispose */
  const popTimers = new Set();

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

  function grabRadiusWorld(e) {
    const touch = e && e.pointerType === 'touch';
    return (GRAB_PX * (touch ? 1.8 : 1)) / camera.zoom;
  }

  // ---- pointer handlers ----------------------------------------------------

  function onPointerDown(e) {
    if (st.frozen) return;
    canvas.setPointerCapture(e.pointerId);
    readPointer(e);
    st.pointers.set(e.pointerId, { sx: st.pointer.sx, sy: st.pointer.sy });

    if (st.pointers.size === 2) { enterPinch(); return; }
    if (st.mode === 'pinch') return;

    if (!spectator && !st.spaceHeld && e.button === 0) {
      const hit = game.hitConnector(st.pointer.wx, st.pointer.wy, grabRadiusWorld(e));
      if (hit) { startDrag(hit); return; }
    }
    if (e.button === 0 || e.button === 1 || e.button === 2) {
      st.mode = 'pan';
      st.panLast = { sx: st.pointer.sx, sy: st.pointer.sy };
      canvas.style.cursor = 'grabbing';
    }
  }

  function startDrag(hit) {
    st.mode = 'drag';
    st.grabbed = hit;
    st.snapPort = null;
    st.hover = null;
    game.grabCable(hit.cable, hit.end, st.pointer.wx, st.pointer.wy);
    if (!st.interacted) {
      st.interacted = true;
      callbacks.onFirstInteract?.();
    }
    sfx('pick');
    canvas.style.cursor = 'grabbing';
  }

  function onPointerMove(e) {
    if (st.frozen) return;
    readPointer(e);
    const rec = st.pointers.get(e.pointerId);
    if (rec) { rec.sx = st.pointer.sx; rec.sy = st.pointer.sy; }

    if (st.mode === 'pinch') { updatePinch(); return; }
    if (st.mode === 'pan' && st.panLast) {
      camera.panBy(st.panLast.sx - st.pointer.sx, st.panLast.sy - st.pointer.sy);
      st.panLast = { sx: st.pointer.sx, sy: st.pointer.sy };
      refreshWorldPointer();
      return;
    }
    if (st.mode === 'drag' && st.grabbed) {
      st.snapPort = game.findSnapPort(st.grabbed.cable, st.pointer.wx, st.pointer.wy, SNAP_PX / camera.zoom);
      return;
    }
    hover(e);
  }

  let hoverAt = 0;
  function hover(e) {
    if (spectator) return;
    const now = performance.now();
    if (now - hoverAt < 40) return;
    hoverAt = now;
    const hit = game.hitConnector(st.pointer.wx, st.pointer.wy, grabRadiusWorld(e));
    st.hover = hit;
    canvas.style.cursor = hit ? 'grab' : st.spaceHeld ? 'grabbing' : 'default';
  }

  function onPointerUp(e) {
    st.pointers.delete(e.pointerId);
    if (st.frozen) return;

    if (st.mode === 'pinch') {
      if (st.pointers.size < 2) { st.mode = 'idle'; st.panLast = null; }
      return;
    }
    if (st.mode === 'drag') release();
    st.mode = 'idle';
    st.panLast = null;
    canvas.style.cursor = 'default';
  }

  // ---- Seat State Machine ---------------------------------------------------

  function release() {
    const grabbed = st.grabbed;
    let snap = st.snapPort;
    st.grabbed = null;
    st.snapPort = null;
    if (!grabbed) return;
    const { cable, end } = grabbed;

    const tip = endParticle(cable, end);
    const worldSnapR = SNAP_PX / camera.zoom;
    // A snap candidate can go stale after a zoom without pointer movement —
    // revalidate its distance before trusting it.
    if (snap && Math.hypot(snap.x - tip.x, snap.y - tip.y) > worldSnapR * 1.25) snap = null;
    // Prefer the highlighted snap candidate; otherwise whatever port is nearest.
    const port = snap || game.nearestPortAny(tip.x, tip.y, worldSnapR);

    if (!port) {
      game.dropFree(cable, end, null);
      callbacks.onSeatResult?.('drop', cable, null);
      return;
    }
    if (port.type !== cable.type) {
      // Type mismatch → doesn't plug in at all: bounce off.
      game.dropFree(cable, end, port);
      sfx('dull');
      callbacks.onSeatResult?.('reject', cable, port);
      return;
    }
    if (port.occupiedBy) {
      // Occupied — including this cable's own other end.
      game.dropFree(cable, end, port);
      sfx('dull');
      callbacks.onSeatResult?.('reject', cable, port);
      return;
    }

    game.seat(cable, end, port); // physically plugs in either way
    if (port.correctCableId === cable.id) {
      sfx('click');
      callbacks.onSeatResult?.('correct', cable, port);
      game.winCheck();
    } else {
      game.markWrong(cable, end);
      sfx('reject');
      game.flashPort(port);
      // stamp = this exact seat event; a re-seat into the same port within
      // the window gets its own timer instead of inheriting this one
      const stamp = cable.ends[end].wrongAt;
      const t = setTimeout(() => {
        popTimers.delete(t);
        if (cable.ends[end].wrongAt === stamp && game.isWrongSeated(cable, end, port.id)) {
          game.popOut(cable, end, port);
        }
      }, WRONG_POP_MS);
      popTimers.add(t);
      callbacks.onSeatResult?.('wrong', cable, port);
    }
  }

  // ---- camera gestures -------------------------------------------------------

  function onWheel(e) {
    if (st.frozen) return;
    e.preventDefault();
    const rect = canvas.getBoundingClientRect();
    camera.zoomAt(e.clientX - rect.left, e.clientY - rect.top, Math.exp(-e.deltaY * 0.0012));
    refreshWorldPointer();
  }

  /**
   * Abort a drag WITHOUT running the seat machine — a second finger means
   * the player wants to pinch-zoom, not plug the cable wherever it happens
   * to hover.
   */
  function cancelDrag() {
    const grabbed = st.grabbed;
    st.grabbed = null;
    st.snapPort = null;
    if (!grabbed) return;
    game.dropFree(grabbed.cable, grabbed.end, null);
    callbacks.onSeatResult?.('drop', grabbed.cable, null);
  }

  function enterPinch() {
    if (st.mode === 'drag') cancelDrag();
    st.mode = 'pinch';
    st.panLast = null;
    const pts = [...st.pointers.values()];
    st.pinchDist = Math.hypot(pts[0].sx - pts[1].sx, pts[0].sy - pts[1].sy) || 1;
  }

  function updatePinch() {
    const pts = [...st.pointers.values()];
    if (pts.length < 2) return;
    const d = Math.hypot(pts[0].sx - pts[1].sx, pts[0].sy - pts[1].sy) || 1;
    const cx = (pts[0].sx + pts[1].sx) / 2, cy = (pts[0].sy + pts[1].sy) / 2;
    camera.zoomAt(cx, cy, d / st.pinchDist);
    st.pinchDist = d;
  }

  function onKeyDown(e) {
    if (st.frozen) return; // win settle window — no reset/pan shortcuts
    if (e.code === 'Space') {
      st.spaceHeld = true;
      if (st.mode === 'idle') canvas.style.cursor = 'grabbing';
      e.preventDefault();
    } else if (e.key === 'r' || e.key === 'R') {
      callbacks.onResetKey?.();
    }
  }

  function onKeyUp(e) {
    if (e.code === 'Space') {
      st.spaceHeld = false;
      if (st.mode === 'idle') canvas.style.cursor = 'default';
    }
  }

  function onContextMenu(e) { e.preventDefault(); }

  // ---- per-physics-step update ------------------------------------------------

  /**
   * Called from the fixed-timestep loop: edge auto-pan while dragging and
   * magnetic easing of the drag target toward the snap candidate.
   */
  function update() {
    if (st.frozen || st.mode !== 'drag' || !st.grabbed) return;

    // The camera can move without a pointermove (minimap jump, edge pan) —
    // re-derive the world position of the (screen-fixed) pointer every step.
    refreshWorldPointer();

    let dx = 0, dy = 0;
    if (st.pointer.sx < EDGE_PAN_MARGIN) dx = -EDGE_PAN_SPEED;
    else if (st.pointer.sx > camera.vw - EDGE_PAN_MARGIN) dx = EDGE_PAN_SPEED;
    if (st.pointer.sy < EDGE_PAN_MARGIN + 52) dy = -EDGE_PAN_SPEED;
    else if (st.pointer.sy > camera.vh - EDGE_PAN_MARGIN) dy = EDGE_PAN_SPEED;
    if (dx || dy) {
      camera.panBy(dx, dy);
      refreshWorldPointer();
    }
    // Refresh the snap candidate every step: zoom/pan can move the world
    // under a stationary pointer, and pointermove alone would go stale.
    st.snapPort = game.findSnapPort(st.grabbed.cable, st.pointer.wx, st.pointer.wy, SNAP_PX / camera.zoom);

    // Magnet easing toward the snap candidate.
    let tx = st.pointer.wx, ty = st.pointer.wy;
    const p = st.snapPort;
    if (p) {
      const r = SNAP_PX / camera.zoom;
      const d = Math.hypot(p.x - tx, p.y - ty);
      if (d < r) {
        const k = 0.45 * (1 - d / r);
        tx += (p.x - tx) * k;
        ty += (p.y - ty) * k;
      }
    }
    game.setDragTarget(st.grabbed.cable, st.grabbed.end, tx, ty);
  }

  /** Stop reacting to everything (win freeze) and drop a held cable pin. */
  function freeze() {
    st.frozen = true;
    st.grabbed = null;
    st.snapPort = null;
    st.hover = null;
    canvas.style.cursor = 'default';
  }

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerUp);
  canvas.addEventListener('wheel', onWheel, { passive: false });
  canvas.addEventListener('contextmenu', onContextMenu);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);

  function dispose() {
    for (const t of popTimers) clearTimeout(t); // no phantom pops after unmount
    popTimers.clear();
    canvas.removeEventListener('pointerdown', onPointerDown);
    canvas.removeEventListener('pointermove', onPointerMove);
    canvas.removeEventListener('pointerup', onPointerUp);
    canvas.removeEventListener('pointercancel', onPointerUp);
    canvas.removeEventListener('wheel', onWheel);
    canvas.removeEventListener('contextmenu', onContextMenu);
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
  }

  return { state: st, update, freeze, dispose };
}
