import { ITER } from './verlet.js';

/**
 * Distance + surface constraints (Technical Whitepaper §4.3 A, §7.1).
 * Surfaces are one-way horizontal supports (desk tops, shelf boards, cable
 * trays); the world floor is a hard clamp. Devices are NOT obstacles. This
 * is a front view of the rack, cables hang in front of the panels.
 *
 * @typedef {Object} Surface
 * @property {number} x1 @property {number} x2 @property {number} y
 */

const COORD_LIMIT = 1e6; // finite clamp (Whitepaper §7.1)
const FRICTION = 0.55;   // horizontal velocity kept after landing on a surface
const SURFACE_BAND = 26; // catch depth below a surface line

/**
 * Solve segment distance constraints (ITER passes) with surface resolution
 * interleaved every pass, then clamp coordinates finite.
 * @param {import('../cable.js').Cable} cable
 * @param {Surface[]} surfaces
 * @param {{w:number, h:number, floorY:number}} world
 */
export function solveConstraints(cable, surfaces, world) {
  const P = cable.particles, L = cable.segLen;
  for (let k = 0; k < ITER; k++) {
    for (let i = 0; i < P.length - 1; i++) {
      const a = P[i], b = P[i + 1];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d = Math.hypot(dx, dy) || 1e-6;
      const diff = ((d - L) / d) * 0.5;
      const ox = dx * diff, oy = dy * diff;
      if (!a.pinned) { a.x += ox; a.y += oy; }
      if (!b.pinned) { b.x -= ox; b.y -= oy; }
    }
    resolveSurfaces(P, surfaces, world);
  }
  limitStretch(cable);
  clampFinite(P);
}

const STRETCH_CAP = 1.06; // wire: at most ~6% over rest length per segment

/**
 * Hard stretch cap for the "wire, not rubber band" rule. After the relaxation
 * passes, project segments outward from each pinned end so a fast drag makes
 * the chain FOLLOW instead of storing elastic energy and catapulting on
 * release. Skipped when the cable is pinned taut at both ends (unavoidable
 * stretch is left to the relaxation solver to distribute).
 * @param {import('../cable.js').Cable} cable
 */
export function limitStretch(cable) {
  const P = cable.particles;
  const maxL = cable.segLen * STRETCH_CAP;
  const head = P[0], tail = P[P.length - 1];
  if (head.pinned && tail.pinned) {
    const straight = Math.hypot(tail.x - head.x, tail.y - head.y);
    if (straight > cable.restLength * STRETCH_CAP) return; // taut
  }
  if (head.pinned) {
    for (let i = 0; i < P.length - 1; i++) {
      const a = P[i], b = P[i + 1];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      if (d > maxL && !b.pinned) {
        const k = maxL / d;
        b.x = a.x + dx * k;
        b.y = a.y + dy * k;
      }
    }
  }
  if (tail.pinned) {
    for (let i = P.length - 1; i > 0; i--) {
      const b = P[i], a = P[i - 1];
      const dx = a.x - b.x, dy = a.y - b.y;
      const d = Math.hypot(dx, dy);
      if (d > maxL && !a.pinned) {
        const k = maxL / d;
        a.x = b.x + dx * k;
        a.y = b.y + dy * k;
      }
    }
  }
}

/**
 * Floor clamp + one-way surface supports + world side walls.
 * @param {import('../cable.js').Particle[]} P
 * @param {Surface[]} surfaces
 * @param {{w:number, h:number, floorY:number}} world
 */
export function resolveSurfaces(P, surfaces, world) {
  const floorY = world.floorY;
  for (const p of P) {
    if (p.pinned) continue;
    if (p.y > floorY) {
      p.y = floorY;
      p.px = p.x - (p.x - p.px) * FRICTION;
    }
    for (let i = 0; i < surfaces.length; i++) {
      const s = surfaces[i];
      // one-way: only catches particles that were at/above the surface line
      if (p.x >= s.x1 && p.x <= s.x2 && p.y > s.y && p.y < s.y + SURFACE_BAND && p.py <= s.y + 2) {
        p.y = s.y;
        p.px = p.x - (p.x - p.px) * FRICTION;
      }
    }
    if (p.x < 6) p.x = 6;
    else if (p.x > world.w - 6) p.x = world.w - 6;
    if (p.y < 6) p.y = 6;
  }
}

/**
 * NaN/blow-up guard to keep a bad frame from poisoning the chain.
 * @param {import('../cable.js').Particle[]} P
 */
export function clampFinite(P) {
  for (const p of P) {
    if (!Number.isFinite(p.x) || Math.abs(p.x) > COORD_LIMIT) { p.x = Number.isFinite(p.px) ? p.px : 0; }
    if (!Number.isFinite(p.y) || Math.abs(p.y) > COORD_LIMIT) { p.y = Number.isFinite(p.py) ? p.py : 0; }
    if (!Number.isFinite(p.px) || Math.abs(p.px) > COORD_LIMIT) p.px = p.x;
    if (!Number.isFinite(p.py) || Math.abs(p.py) > COORD_LIMIT) p.py = p.y;
  }
}
