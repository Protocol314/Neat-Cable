/**
 * Verlet integration. Velocity is implicit in (x - px); gravity pulls +y.
 * Tuned for WIRE, not rubber band: heavier damping plus a per-step speed cap
 * so a yanked-and-released cable settles instead of catapulting.
 */

export const GRAV = 1400;
export const DAMP = 0.96;
export const ITER = 8;
export const MAX_SPEED = 26; // px per 1/60s step

/**
 * @param {import('../cable.js').Particle} p
 * @param {number} dt seconds (fixed 1/60)
 */
export function integrate(p, dt) {
  if (p.pinned) return;
  let vx = (p.x - p.px) * DAMP, vy = (p.y - p.py) * DAMP;
  const sp = Math.hypot(vx, vy);
  if (sp > MAX_SPEED) {
    const k = MAX_SPEED / sp;
    vx *= k;
    vy *= k;
  }
  p.px = p.x; p.py = p.y;
  p.x += vx; p.y += vy + GRAV * dt * dt;
}
