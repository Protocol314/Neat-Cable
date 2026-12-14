import { createCable, layParticlesPolyline } from './cable.js';
import { solveConstraints } from './physics/constraints.js';
import { integrate } from './physics/verlet.js';

export const BOARD = { w: 640, h: 544, floorY: 528 };
export const TRAYS = [{ name: 'DATA', y: 178 }, { name: 'POWER', y: 302 }];
export const TRAY_WIDTH = 452;
export const TRAY_HEIGHT = 102;

// Outer sockets feed the lower tray. Lane assignments are stable in any order.
const SOCKETS = [
  ['P1', 'power', 38, 386, 475, 1, 1],
  ['P2', 'power', 78, 93, 405, 1, 0],
  ['D1', 'rj45', 118, 533, 411, 0, 1],
  ['D2', 'rj45', 158, 241, 479, 0, 0],
];
const COLORS = ['#ee6a65', '#f3b653', '#50c5ed', '#50d9a4'];

export function trayAt({ x, y }) {
  if (Math.abs(x - BOARD.w / 2) > TRAY_WIDTH / 2) return null;
  return TRAYS.find((tray) => Math.abs(y - tray.y) <= TRAY_HEIGHT / 2) ?? null;
}

function pin(p, { x, y }) {
  p.pinned = true;
  p.x = p.px = x;
  p.y = p.py = y;
}

function lead([id, type, x, hx, hy, trayIndex, lane], index) {
  const a = { x, y: 62 }, b = { x: BOARD.w - x, y: 62 };
  const grip = { x: hx, y: hy };
  const length = (Math.hypot(hx - x, hy - a.y) + Math.hypot(b.x - hx, hy - b.y)) * 1.04;
  const cable = createCable({ id, type, portAId: 'L' + id, portBId: 'R' + id, restLength: length, particleMax: 45 });
  cable.color = COLORS[index];
  cable.gauge = type === 'power' ? 11 : 9;
  layParticlesPolyline(cable, [a, grip, b]);
  const mid = cable.particles.reduce((best, p) => (
    Math.hypot(p.x - hx, p.y - hy) < Math.hypot(best.x - hx, best.y - hy) ? p : best
  ));
  pin(cable.particles[0], a);
  pin(cable.particles.at(-1), b);
  pin(mid, grip);
  for (let i = 0; i < 65; i++) relax(cable);
  return { cable, a, b, mid, gripIndex: cable.particles.indexOf(mid), tray: TRAYS[trayIndex], lane, clipped: false,
    loose: cable.particles.map((p) => ({ ...p, px: p.x, py: p.y })) };
}

function relax(cable) {
  for (const p of cable.particles) integrate(p, 1 / 60);
  solveConstraints(cable, [], BOARD);
}

// The spring clips take up slack. Pin the straight run inside the tray and
// give both corners a bend radius instead of stretching a hanging cable flat.
function lockRun(wire) {
  const { cable, a, b, lane, tray } = wire;
  const y = tray.y + (lane ? 13 : -13);
  const r = 34;
  layParticlesPolyline(cable, [
    a, { x: a.x, y: y - r }, { x: a.x + 8, y: y - 10 }, { x: a.x + r, y },
    { x: b.x - r, y }, { x: b.x - 8, y: y - 10 }, { x: b.x, y: y - r }, b,
  ]);
  for (const p of cable.particles) pin(p, p);
  wire.mid = cable.particles[Math.floor(cable.particles.length / 2)];
  wire.clipped = true;
}

function restore(wire) {
  const { cable, loose } = wire;
  cable.particles = loose.map((p) => ({ ...p }));
  wire.mid = cable.particles[wire.gripIndex];
  wire.clipped = false;
}

/** This optional board starts with both plugs already installed. */
export function createRoutingClips() {
  const wires = SOCKETS.map(lead);
  const history = [];
  const stats = { moves: 0, mistakes: 0, get clips() { return history.length; } };
  let selected = null;
  function cancel() {
    if (selected) restore(selected);
    selected = null;
  }
  return {
    wires,
    stats,
    get selected() { return selected; },
    get count() { return history.length; },
    get complete() { return history.length === wires.length; },
    select(wire) {
      if (!wires.includes(wire) || wire.clipped) return false;
      cancel();
      selected = wire;
      return true;
    },
    move(point) {
      if (!selected) return;
      pin(selected.mid, point);
      relax(selected.cable);
    },
    drop(tray) {
      if (!selected) return false;
      if (tray) stats.moves++;
      if (selected.tray !== tray) {
        if (tray) stats.mistakes++;
        cancel();
        return false;
      }
      lockRun(selected);
      history.push(selected);
      selected = null;
      return true;
    },
    undo() {
      cancel();
      if (history.length) {
        stats.moves++;
        restore(history.pop());
      }
    },
    cancel,
  };
}
