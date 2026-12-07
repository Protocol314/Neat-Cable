/**
 * Sleep and baking are central to performance (Technical Whitepaper §4.3 B, §7.2).
 *
 * Spec semantics: a correctly seated cable that stays quiet for SLEEP_AFTER
 * frames enters state 'sleeping', gets its path baked, and leaves the physics
 * loop (static render layer only).
 *
 * Extension for The F scale: wrong-seated (Cleaning start) and settled
 * unseated cables (Plugging start) also become `dormant`, skipping physics
 * and baking their geometry without changing their CableState. Cables
 * exert no forces on each other except the optional active-active repulsion,
 * which only ever runs between awake cables. Dormant cables wake on grab.
 */

export const SLEEP_VEL = 0.15;
export const SLEEP_AFTER = 30;

/**
 * Per-frame sleep bookkeeping for one cable. Call only on non-dormant cables.
 * @param {import('../cable.js').Cable} cable
 * @param {(cable: import('../cable.js').Cable) => Path2D} bakePath
 * @returns {boolean} true if the cable just fell asleep (static layer dirty)
 */
export function updateSleep(cable, bakePath) {
  const s = cable.state;
  if (s !== 'seatedCorrect' && s !== 'seatedWrong' && s !== 'unseated') {
    cable.sleepFrames = 0;
    return false;
  }
  let moved = 0;
  for (const p of cable.particles) {
    const m = Math.hypot(p.x - p.px, p.y - p.py);
    if (m > moved) moved = m;
  }
  if (moved < SLEEP_VEL) {
    // Free-hanging cables get a longer settle window so they never freeze mid-air.
    const after = s === 'seatedCorrect' ? SLEEP_AFTER : SLEEP_AFTER * 2;
    if (++cable.sleepFrames >= after && !cable.dormant) {
      if (s === 'seatedCorrect') cable.state = 'sleeping';
      cable.dormant = true;
      cable.bakedPath = bakePath(cable);
      return true;
    }
  } else {
    cable.sleepFrames = 0;
  }
  return false;
}

/**
 * Wake a sleeping/dormant cable (grab, pop-out, disturbance).
 * @param {import('../cable.js').Cable} cable
 * @returns {boolean} true if anything changed (static layer dirty)
 */
export function wakeCable(cable) {
  if (!cable.dormant && cable.state !== 'sleeping') return false;
  if (cable.state === 'sleeping') cable.state = 'seatedCorrect';
  cable.dormant = false;
  cable.bakedPath = null;
  cable.sleepFrames = 0;
  return true;
}

/**
 * Force-bake a cable immediately (used after the load-time pre-settle so
 * The F starts at full frame rate instead of simulating 220 cables).
 * @param {import('../cable.js').Cable} cable
 * @param {(cable: import('../cable.js').Cable) => Path2D} bakePath
 */
export function forceDormant(cable, bakePath) {
  if (cable.state === 'seatedCorrect') cable.state = 'sleeping';
  cable.dormant = true;
  cable.sleepFrames = 0;
  cable.bakedPath = bakePath(cable);
}
