import { levelGen } from '../gen/levelGen.js';
import { createGrid } from '../engine/grid.js';
import { integrate } from '../engine/physics/verlet.js';
import { solveConstraints } from '../engine/physics/constraints.js';
import { updateSleep, wakeCable, forceDormant } from '../engine/physics/sleep.js';
import { endParticle, deriveCableState, computeBBox } from '../engine/cable.js';
import { cablePath } from '../render/drawCable.js';
import { winStatus } from './winCheck.js';
import { createDeviceStatus } from './deviceStatus.js';
import { canSeat, remainingPorts } from '../engine/port.js';
import { sfx } from '../audio/sfx.js';

/**
 * Level runtime glue: owns the generated level, the physics step, per-end
 * seating mutations, and sleep/wake bookkeeping. Both cable ends are
 * interactive; a grabbed cable is "lifted" and ignores furniture surfaces
 * so it can never wedge between the desk/shelves and a device.
 */

const SETTLE_STEPS = 85;
const WRONG_WIGGLE_MS = 650;
const NO_SURFACES = [];

/**
 * @param {import('../config/levels.js').LevelSpec} spec
 * @param {'cleaning'|'plugging'} mode
 * @param {boolean} monochrome
 */
export function loadLevel(spec, mode, monochrome) {
  const level = levelGen(spec, mode, monochrome);
  const portsById = level.portsById;

  const portGrid = createGrid(140);
  for (const p of level.ports) portGrid.insert(p.x, p.y, p);

  const cablesById = new Map(level.cables.map((c) => [c.id, c]));

  const gl = {
    level,
    portsById,
    cablesById,
    equipment: createDeviceStatus(level),
    stats: { moves: 0, mistakes: 0 },
    cleanChain: mode === 'cleaning' && !!spec.chains,
    won: false,
    /** {cable, end, x, y, fromPort} while a cable end is grabbed */
    dragTarget: null,
    /** hooks wired by the play screen */
    onStaticChange: null,
    onProgress: null,
    onWin: null,
  };

  function bake(cable) {
    computeBBox(cable);
    return cablePath(cable.particles);
  }

  function notifyStatic() {
    if (gl.onStaticChange) gl.onStaticChange();
  }

  function notifyProgress(completed = null, seatedAt = null) {
    const activated = gl.equipment.sync(seatedAt);
    if (gl.onProgress) gl.onProgress(completed ?? winStatus(level.cables, portsById), activated);
  }

  function refreshState(cable) {
    cable.state = deriveCableState(cable, portsById);
  }

  // ---- physics step (fixed 60 Hz) -------------------------------------------

  function pinEnds(cable, now) {
    const P = cable.particles;
    for (let end = 0; end < 2; end++) {
      const p = end === 0 ? P[0] : P[P.length - 1];
      const rec = cable.ends[end];
      if (cable.grabbedEnd === end && gl.dragTarget
        && gl.dragTarget.cable === cable && gl.dragTarget.end === end) {
        p.pinned = true;
        p.x = p.px = gl.dragTarget.x;
        p.y = p.py = gl.dragTarget.y;
      } else if (rec.seatedPortId) {
        const port = portsById.get(rec.seatedPortId);
        let wx = port.x, wy = port.y;
        if (rec.wrongAt) {
          const t = now - rec.wrongAt;
          if (t < WRONG_WIGGLE_MS) {
            wx += Math.sin(t * 0.045) * 2.4 * (1 - t / WRONG_WIGGLE_MS); // rejection shake
          }
        }
        p.pinned = true;
        p.x = p.px = wx;
        p.y = p.py = wy;
      } else {
        p.pinned = false;
      }
    }
  }

  /** Light repulsion between active cables creates the tangle feel. */
  function applyRepulsion(active) {
    if (active.length < 2 || active.length > 8) return;
    for (let i = 0; i < active.length; i++) {
      for (let j = i + 1; j < active.length; j++) {
        const A = active[i], B = active[j];
        const r = (A.gauge + B.gauge) * 0.55;
        const r2 = r * r;
        for (const p of A.particles) {
          for (const q of B.particles) {
            const dx = q.x - p.x, dy = q.y - p.y;
            const d2 = dx * dx + dy * dy;
            if (d2 > r2 || d2 < 1e-9) continue;
            const d = Math.sqrt(d2);
            const push = ((r - d) / d) * 0.24;
            const ox = dx * push, oy = dy * push;
            if (!p.pinned) { p.x -= ox; p.y -= oy; }
            if (!q.pinned) { q.x += ox; q.y += oy; }
          }
        }
      }
    }
  }

  /** @param {number} dt seconds */
  function step(dt) {
    const now = performance.now();
    const active = [];
    for (const c of level.cables) {
      if (c.dormant) continue;
      active.push(c);
      pinEnds(c, now);
      for (const p of c.particles) integrate(p, dt);
      // grabbed = lifted: only the floor applies, never desk/shelf catching
      const lifted = c.grabbedEnd != null;
      solveConstraints(c, lifted ? NO_SURFACES : level.surfaces, level.world);
    }
    applyRepulsion(active);

    let staticChanged = false;
    for (const c of active) {
      if (c.grabbedEnd != null) { c.sleepFrames = 0; continue; }
      if (updateSleep(c, bake)) staticChanged = true;
      else computeBBox(c); // keep culling boxes fresh while awake
    }
    if (staticChanged) notifyStatic();
  }

  /**
   * Load-time pre-relax: run the sim synchronously until the initial state
   * settles, then bake everything dormant so The F starts at 60fps.
   */
  function settle(steps = SETTLE_STEPS) {
    const dt = 1 / 60;
    const now = performance.now();
    // Hold the two floor positions only while arranging a fresh Plugging board.
    // Release both before any hit test, move, or saved result can observe them.
    const staging = mode === 'plugging' && gl.stats.moves === 0 && !gl.dragTarget;
    for (let s = 0; s < steps; s++) {
      for (const c of level.cables) {
        if (staging) {
          c.particles[0].pinned = true;
          c.particles.at(-1).pinned = true;
        } else pinEnds(c, now);
        for (const p of c.particles) integrate(p, dt);
        solveConstraints(c, level.surfaces, level.world);
      }
    }
    for (const c of level.cables) {
      if (staging) pinEnds(c, now);
      forceDormant(c, bake);
    }
  }

  // ---- interaction API (consumed by engine/input.js) --------------------------

  /** Current position of a cable end's connector. */
  function endPos(cable, end) {
    const rec = cable.ends[end];
    if (rec.seatedPortId) return portsById.get(rec.seatedPortId);
    return endParticle(cable, end);
  }

  /** Nearest grabbable connector (either end of any cable) within r. */
  function hitConnector(wx, wy, r) {
    let best = null, bd = r * r;
    for (const c of level.cables) {
      for (let end = 0; end < 2; end++) {
        const t = endPos(c, end);
        const dx = t.x - wx, dy = t.y - wy;
        const d2 = dx * dx + dy * dy;
        if (d2 < bd) { bd = d2; best = { cable: c, end: /** @type {0|1} */ (end) }; }
      }
    }
    return best;
  }

  /** Nearest port of ANY type within r (Seat State Machine input). */
  function nearestPortAny(wx, wy, r) {
    const near = portGrid.queryCircle(wx, wy, r);
    let best = null, bd = Infinity;
    for (const p of near) {
      const dx = p.x - wx, dy = p.y - wy;
      const d2 = dx * dx + dy * dy;
      if (d2 < bd) { bd = d2; best = p; }
    }
    return best;
  }

  /** The nearest free port of the matching type within r is the snap candidate. */
  function findSnapPort(cable, wx, wy, r, end = cable.grabbedEnd) {
    const near = portGrid.queryCircle(wx, wy, r);
    let best = null, bd = Infinity;
    for (const p of near) {
      if (!canSeat(cable, p, end)) continue;
      const dx = p.x - wx, dy = p.y - wy;
      const d2 = dx * dx + dy * dy;
      if (d2 < bd) { bd = d2; best = p; }
    }
    return best;
  }

  /** The designated ports this cable still has to fill (for hover hints). */
  function remainingTargets(cable) {
    return remainingPorts(cable, portsById);
  }

  function unseatEnd(cable, end) {
    const rec = cable.ends[end];
    if (!rec.seatedPortId) return;
    const port = portsById.get(rec.seatedPortId);
    if (port && port.occupiedBy === cable.id && port.occupiedEnd === end) {
      port.occupiedBy = null;
      port.occupiedEnd = null;
    }
    rec.seatedPortId = null;
    rec.wrongAt = 0;
  }

  function grabCable(cable, end, wx, wy) {
    const original = {
      seatedPortId: cable.ends[end].seatedPortId,
      wrongAt: cable.ends[end].wrongAt,
      dormant: cable.dormant,
      sleepFrames: cable.sleepFrames,
      particles: cable.particles.map((p) => ({ ...p })),
    };
    if (wakeCable(cable)) notifyStatic();
    unseatEnd(cable, end);
    cable.grabbedEnd = end;
    cable.sleepFrames = 0;
    refreshState(cable);
    gl.dragTarget = { cable, end, x: wx, y: wy, fromPort: original.seatedPortId };
    notifyProgress();
    return original;
  }

  /** Restore a canceled grab without passing through the seat/win rules. */
  function restoreGrab(cable, end, original) {
    const port = portsById.get(original.seatedPortId);
    const canRestoreSeat = !!port && !port.occupiedBy;
    if (canRestoreSeat) {
      placeEnd(cable, end, port);
      cable.ends[end].wrongAt = original.wrongAt;
    } else {
      cable.grabbedEnd = null;
      gl.dragTarget = null;
    }
    for (const [index, particle] of cable.particles.entries()) {
      Object.assign(particle, original.particles[index]);
    }
    if (port && !canRestoreSeat) endParticle(cable, end).pinned = false;
    refreshState(cable);
    if (original.dormant) {
      forceDormant(cable, bake);
      notifyStatic();
    } else {
      cable.sleepFrames = original.sleepFrames;
      computeBBox(cable);
    }
    notifyProgress();
    return canRestoreSeat ? port : null;
  }

  function setDragTarget(cable, end, x, y) {
    if (gl.dragTarget && gl.dragTarget.cable === cable && gl.dragTarget.end === end) {
      gl.dragTarget.x = x;
      gl.dragTarget.y = y;
    }
  }

  /** Physical seat of one end; correctness handling stays in input.js. */
  function seat(cable, end, port) {
    gl.stats.moves++;
    placeEnd(cable, end, port);
  }

  function placeEnd(cable, end, port) {
    if (wakeCable(cable)) notifyStatic();
    unseatEnd(cable, end);
    const rec = cable.ends[end];
    rec.seatedPortId = port.id;
    port.occupiedBy = cable.id;
    port.occupiedEnd = end;
    cable.grabbedEnd = null;
    cable.sleepFrames = 0;
    gl.dragTarget = null;
    const p = endParticle(cable, end);
    p.pinned = true;
    p.x = p.px = port.x;
    p.y = p.py = port.y;
    refreshState(cable);
  }

  /** Mark a just-seated end wrong (starts the shake; input schedules popOut). */
  function markWrong(cable, end) {
    gl.stats.mistakes++;
    if (cable.chain) gl.cleanChain = false;
    cable.ends[end].wrongAt = performance.now();
    refreshState(cable);
    notifyProgress();
  }

  /** Is this end still wrong-seated in that port? (popOut timer guard) */
  function isWrongSeated(cable, end, portId) {
    const rec = cable.ends[end];
    if (rec.seatedPortId !== portId) return false;
    const port = portsById.get(portId);
    return !!port && port.correctCableId !== cable.id;
  }

  /**
   * Wire, not rubber band: on release, dump most of the stored velocity so
   * a stretched chain relaxes instead of whipping across the room.
   */
  function dampVelocities(cable, keep = 0.3) {
    for (const p of cable.particles) {
      p.px = p.x - (p.x - p.px) * keep;
      p.py = p.y - (p.y - p.py) * keep;
    }
  }

  /**
   * Drop with no seat. If bounceFrom is a port (type-mismatch bounce), the
   * end gets a small push away from the socket.
   */
  function dropFree(cable, end, bounceFrom = null, position = null) {
    gl.stats.moves++;
    // A canceled grab uses restoreGrab. Only a committed unplug breaks the bonus.
    if (cable.chain && (gl.dragTarget?.fromPort || cable.ends[end].seatedPortId)) gl.cleanChain = false;
    unseatEnd(cable, end);
    if (cable.grabbedEnd === end) cable.grabbedEnd = null;
    gl.dragTarget = null;
    const p = endParticle(cable, end);
    p.pinned = false;
    if (position) {
      p.x = p.px = position.x;
      p.y = p.py = position.y;
    }
    dampVelocities(cable);
    if (bounceFrom) {
      const dx = p.x - bounceFrom.x, dy = p.y - bounceFrom.y;
      const d = Math.hypot(dx, dy) || 1;
      p.px = p.x - (dx / d) * 3.2;
      p.py = p.y - (dy / d) * 3.2 + 1.2;
    }
    refreshState(cable);
    notifyProgress();
  }

  /** Wrong-seat ejection: pushed out along the socket facing + gravity. */
  function popOut(cable, end, port) {
    if (wakeCable(cable)) notifyStatic();
    unseatEnd(cable, end);
    if (cable.grabbedEnd === end) cable.grabbedEnd = null;
    const p = endParticle(cable, end);
    p.pinned = false;
    dampVelocities(cable);
    p.px = p.x - Math.cos(port.angle) * 3.6 - (Math.random() - 0.5) * 2;
    p.py = p.y - Math.sin(port.angle) * 3.6;
    refreshState(cable);
    sfx('pop');
    notifyProgress();
  }

  function flashPort(port) {
    port.flashUntil = performance.now() + 450;
  }

  function winCheck(seatedAt = performance.now()) {
    const ws = winStatus(level.cables, portsById);
    notifyProgress(ws, seatedAt);
    if (ws.won && !gl.won) {
      gl.won = true;
      if (gl.onWin) gl.onWin(seatedAt);
    }
    return ws.won;
  }

  Object.assign(gl, {
    step,
    settle,
    endPos,
    hitConnector,
    nearestPortAny,
    findSnapPort,
    remainingTargets,
    grabCable,
    restoreGrab,
    setDragTarget,
    seat,
    markWrong,
    isWrongSeated,
    dropFree,
    popOut,
    flashPort,
    refreshState,
    winCheck,
    winStatus: () => winStatus(level.cables, portsById),
  });

  return gl;
}
