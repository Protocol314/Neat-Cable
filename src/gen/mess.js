import { layParticlesCurve, layParticlesPolyline, setRestLength, deriveCableState } from '../engine/cable.js';
import { shuffle } from './rng.js';

/**
 * Mode initial states.
 *
 * Cleaning (timed): every cable hangs off its equipment — end 0 starts
 * correctly seated in portA, while end 1 is either seated in a WRONG port of
 * its type (derangement inside the type group) or dangling loose.
 *
 * Plugging (untimed): cables are brand new — both ends unplugged, folded in
 * coils along the staging strip on the floor. The player plugs BOTH ends.
 */

/**
 * @param {import('../engine/cable.js').Cable[]} cables
 * @param {import('./sceneTemplates.js').Scene} scene
 * @param {Map<string, import('../engine/port.js').Port>} portsById
 * @param {() => number} rnd
 * @param {{messiness: number}} tier
 */
export function seedMessyState(cables, scene, portsById, rnd, tier) {
  // End 0 → its own portA: cables emerge from the equipment side.
  for (const c of cables) {
    seatInit(c, 0, portsById.get(c.portAId));
  }

  // End 1: split each type group into wrong-seated (derangement) + dangling.
  const byType = new Map();
  for (const c of cables) {
    if (!byType.has(c.type)) byType.set(c.type, []);
    byType.get(c.type).push(c);
  }
  const dangleFraction = 0.25 + tier.messiness * 0.15;
  for (const group of byType.values()) {
    const order = shuffle(group.slice(), rnd);
    let seatedCount = order.length - Math.floor(order.length * dangleFraction);
    if (seatedCount === 1) seatedCount = 0; // rotation derangement needs n >= 2
    const seatedList = order.slice(0, seatedCount);
    const pool = seatedList.map((c) => portsById.get(c.portBId));
    for (let i = 0; i < seatedList.length; i++) {
      // rotation over a shuffled order has no fixed point for n >= 2
      seatInit(seatedList[i], 1, pool[(i + 1) % pool.length]);
    }
    // the rest of `order` stays unplugged at end 1 (dangling)
  }

  // Geometry: tangled routes for seated ends, sagging drops for loose ones.
  for (const cable of cables) {
    const a = portsById.get(cable.portAId);
    const bRec = cable.ends[1];
    if (bRec.seatedPortId) {
      const b = portsById.get(bRec.seatedPortId);
      const d = Math.hypot(b.x - a.x, b.y - a.y);
      if (cable.restLength < d * 1.08) setRestLength(cable, d * 1.08 + 30);
      layTangled(cable, a, b, rnd, tier.messiness);
    } else {
      layDangling(cable, a, scene, rnd);
    }
    cable.state = deriveCableState(cable, portsById);
  }
}

/**
 * @param {import('../engine/cable.js').Cable[]} cables
 * @param {import('./sceneTemplates.js').Scene} scene
 * @param {Map<string, import('../engine/port.js').Port>} portsById
 * @param {() => number} rnd
 * @param {{messiness: number}} tier
 */
export function stageUnplugged(cables, scene, portsById, rnd, tier) {
  const order = shuffle(cables.slice(), rnd);
  const st = scene.staging;
  const n = order.length;
  for (let i = 0; i < n; i++) {
    const cable = order[i];
    const cx = st.x + (n === 1 ? 0.5 : i / (n - 1)) * st.w + (rnd() - 0.5) * 40;
    layCoiled(cable, cx, st.y - 6, rnd);
    cable.state = 'unseated';
  }
}

function seatInit(cable, end, port) {
  cable.ends[end].seatedPortId = port.id;
  port.occupiedBy = cable.id;
  port.occupiedEnd = end;
}

/**
 * Tangled route: control point nudged sideways + a sag scaled by messiness.
 * Offsets stay moderate — high tiers should read as crossing catenaries, not
 * spaghetti loops (excess curl was the #1 readability complaint).
 */
function layTangled(cable, src, dst, rnd, mess) {
  const mx = (src.x + dst.x) / 2, my = (src.y + dst.y) / 2;
  const d = Math.hypot(dst.x - src.x, dst.y - src.y) || 1;
  const slack = Math.max(24, (cable.restLength - d) * 0.5);
  const cx = mx + (rnd() - 0.5) * d * mess * 0.6;
  const cy = my + slack * 0.8 + rnd() * slack * mess * 0.7;
  layParticlesCurve(cable, src.x, src.y, cx, cy, dst.x, dst.y);
}

/** Free-hanging cable from its seated equipment end. */
function layDangling(cable, src, scene, rnd) {
  const ex = src.x + (rnd() - 0.5) * 140;
  const ey = Math.min(src.y + cable.restLength * 0.85, scene.world.floorY);
  layParticlesCurve(cable, src.x, src.y, (src.x + ex) / 2, (src.y + ey) / 2 + 40, ex, ey);
}

/** Fresh cable folded into a flat coil lying on the floor (Plugging). */
function layCoiled(cable, cx, cy, rnd) {
  const rest = cable.restLength;
  const folds = Math.min(5, Math.max(2, Math.ceil(rest / 240)));
  const width = (rest / folds) * 0.92;
  const pts = [];
  for (let f = 0; f <= folds; f++) {
    const dir = f % 2 === 0 ? -1 : 1;
    pts.push({
      x: cx + (dir * width) / 2 + (rnd() - 0.5) * 18,
      y: cy - f * 3 - rnd() * 3,
    });
  }
  layParticlesPolyline(cable, pts);
}
