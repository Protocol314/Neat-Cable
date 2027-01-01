import { layParticlesPolyline } from './cable.js';
import { integrate } from './physics/verlet.js';
import { solveConstraints } from './physics/constraints.js';

// All dimensions are CSS pixels in the lower half of the cabinet. The
// artwork, keyboard hit areas and pointer hit tests use this same layout.
export function patchLayout(spec, w, h) {
  const count = spec.cableCount;
  const edge = Math.min(14, w * 0.02);
  const pitch = (w - 2 * edge) / count;
  const center = column => edge + (column + 0.5) * pitch;
  const radius = Math.min(18, pitch * 0.205, h * 0.061);
  const top = Math.min(h * 0.21, radius * 1.9 + 30);
  const bottom = h - top;
  const mid = h / 2;
  const gap = bottom - top;
  const sources = spec.leads.map((_, i) => {
    const x = center(i);
    const y = top + gap * (0.44 + (i % 2) * 0.09);
    return { x, y: top, tip: y, box: { x: x - pitch / 2 + 1, y: 3, w: pitch - 2, h: y + 16 } };
  });
  const inputs = spec.leads.map((_, i) => {
    const x = center(spec.inputs.indexOf(i));
    const box = { x: x - pitch / 2 + 1, y: bottom - 22, w: pitch - 2, h: top + 19 };
    // TAKE appears above a seated BNC connector. Make the flag and the
    // entire lower panel one target once the broadcast switcher is armed.
    const takeY = bottom - radius - 20;
    const takeBox = { ...box, y: takeY - 13, h: h - takeY + 10 };
    return { x, y: bottom, box, takeBox, takeY };
  });
  const trayWidth = (w - 2 * edge - 12) / 2;
  const trays = ['FIBER', 'COPPER'].map((type, i) => ({
    type, x: edge + (trayWidth + 12) * i, y: mid - 23, w: trayWidth, h: 46,
  }));
  return { w, h, edge, pitch, top, bottom, mid, radius, sources, inputs, trays };
}

export function zoneAt(zones, x, y) {
  return zones.findIndex(rect => x >= rect.x && x <= rect.x + rect.w
    && y >= rect.y && y <= rect.y + rect.h);
}

// Fixed boots keep the plugs parallel to the jacks. A clipped wire feeds
// through the nearest channel of its tray before emerging at the bottom.
export function wireShape(board, layout, i) {
  const { sources, inputs, radius, mid, pitch } = layout;
  const { x, y, tip } = sources[i];
  const seated = board.routes[i] != null;
  const end = seated ? inputs[board.routes[i]] : { x, y: tip };
  const start = { x, y: y + radius * 0.9 };
  const stop = { x: end.x, y: end.y - radius };
  const span = stop.y - start.y;
  if (board.clipped.has(i)) {
    const bend = span * 0.13;
    return [start, { x, y: mid + bend }, { x: stop.x, y: mid + bend }, stop];
  }
  // A relaxed, vertical S with a small lateral bow. Loose ends stay in their
  // own columns so even six adjacent plugs remain separately selectable.
  const bow = Math.min(pitch * 0.21, span * 0.28, 27) * (i % 2 ? 1 : -1);
  const slack = seated && board.spec.trays ? 1.6 : 1;
  return Array.from({ length: 13 }, (_, step) => {
    if (step === 0) return start;
    if (step === 12) return stop;
    const t = step / 12;
    const mix = t * t * (3 - 2 * t);
    return {
      x: x + (stop.x - x) * mix + Math.sin(t * Math.PI * 2) * bow * slack,
      y: start.y + span * t,
    };
  });
}

// Only the cord in hand needs a live simulation. Both ends are pinned, so
// stretching to another socket cannot launch the plug across the cabinet.
export function liftedWire(board, layout, i) {
  const points = wireShape(board, layout, i);
  const first = points[0];
  const cable = { _n: 14, restLength: layout.bottom - layout.top, particles: [] };
  layParticlesPolyline(cable, points);
  const particles = cable.particles;
  const last = particles.at(-1);
  const world = { w: layout.w, h: layout.h, floorY: layout.h };
  particles[0].pinned = last.pinned = true;
  return {
    particles,
    step(x, y) {
      const distance = Math.hypot(x - first.x, y - first.y);
      cable.restLength = distance + Math.min(distance * 0.15, 24);
      cable.segLen = cable.restLength / (particles.length - 1);
      last.x = last.px = x;
      last.y = last.py = y;
      for (const p of particles) integrate(p, 1 / 60);
      solveConstraints(cable, [], world);
    },
  };
}
