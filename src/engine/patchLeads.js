import { layParticlesPolyline } from './cable.js';
import { integrate } from './physics/verlet.js';
import { solveConstraints } from './physics/constraints.js';

// Maximum lengths in units of the port radius, shared with the plug artwork.
export const JACK_TIP = 1.78;
export const BOOT_LENGTH = 1.55;

// All dimensions are CSS pixels in the lower half of the cabinet. The
// artwork, keyboard hit areas and pointer hit tests use this same layout.
export function patchLayout(spec, w, h) {
  const count = spec.cableCount;
  const edge = Math.min(14, w * 0.02);
  const pitch = (w - 2 * edge) / count;
  const center = column => edge + (column + 0.5) * pitch;
  // On phones eight adjacent 44px buttons would overlap. Keep the eight
  // physical lanes but stagger neighbouring plug and socket pairs by a row.
  const staggered = pitch < 46;
  const radius = staggered ? Math.min(10, pitch * 0.24, h * 0.031) : Math.min(18, pitch * 0.205, h * 0.061);
  const top = Math.min(h * 0.21, radius * 1.9 + 30);
  const bottom = h - top;
  const gap = bottom - top;
  const row = Math.max(44, Math.min(88, (h - 58) / 4));
  const socketRow = Math.max(44, row * 0.82);
  const tileWidth = Math.min(54, pitch + edge * 2 - 1);
  const mid = staggered ? Math.min(h / 2, h - 2 * socketRow - 28) : h / 2;
  // Allow a finger to start just beyond the metal tip or the strain relief.
  const reach = radius * JACK_TIP + 5;
  const inputY = bottom - Math.max(22, radius * BOOT_LENGTH + 4);
  const sources = spec.leads.map((_, i) => {
    const x = center(i);
    if (staggered) {
      const y = 2 + (i % 2) * (row + 2);
      const box = { x: x - tileWidth / 2, y, w: tileWidth, h: row };
      return { x, y: y + 17 + radius * 0.6, tip: y + row - reach, box };
    }
    const tip = top + gap * (0.44 + (i % 2) * 0.09);
    return { x, y: top, tip, box: { x: x - pitch / 2 + 1, y: 3, w: pitch - 2, h: tip + reach - 3 } };
  });
  const inputs = spec.leads.map((_, i) => {
    const column = spec.inputs.indexOf(i);
    const x = center(column);
    if (staggered) {
      const y = h - (1 + column % 2) * (socketRow + 2);
      const box = { x: x - tileWidth / 2, y, w: tileWidth, h: socketRow };
      // The flag sits over the seated jack. Its input name stays visible.
      return { x, y: y + socketRow * 0.39, box, takeBox: box, takeY: y + socketRow * 0.39 };
    }
    const box = { x: x - pitch / 2 + 1, y: inputY, w: pitch - 2, h: h - 3 - inputY };
    const takeY = bottom - radius - 20;
    const takeBox = { ...box, y: takeY - 13, h: h - takeY + 10 };
    return { x, y: bottom, box, takeBox, takeY };
  });
  const trayWidth = (w - 2 * edge - 12) / 2;
  const trays = ['FIBER', 'COPPER'].map((type, i) => ({
    type, x: edge + (trayWidth + 12) * i, y: mid - 23, w: trayWidth, h: 46,
  }));
  const trayLabelY = Math.min(top + radius + 19, trays[0].y - 12);
  return { w, h, edge, pitch, top, bottom, mid, radius, sources, inputs, trays, trayLabelY, staggered };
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
    // Straight runs enter and leave the rail. Two extra control points
    // keep the smoothing spline's sideways bend behind its cover.
    return [start, { x, y: mid - 9 }, { x, y: mid },
      { x: stop.x, y: mid }, { x: stop.x, y: mid + 9 }, stop];
  }
  // Keep bends in the open space between the two staggered banks. This
  // leaves every label and the loose plugs clear of crossing wires.
  if (layout.staggered && seated) {
    const exit = sources[1].box.y + sources[1].box.h;
    const entry = Math.min(...inputs.map(p => p.box.y));
    const bend = (entry - exit) * 0.25;
    return [start, { x, y: exit - 6 }, { x, y: exit },
      { x: x + (stop.x - x) * 0.18, y: exit + bend },
      { x: stop.x + (x - stop.x) * 0.18, y: entry - bend },
      { x: stop.x, y: entry }, { x: stop.x, y: entry + 6 }, stop];
  }
  // A relaxed, vertical S with a small lateral bow. Loose ends stay in their own lanes.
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
