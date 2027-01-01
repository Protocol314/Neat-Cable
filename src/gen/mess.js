import { layParticlesCurve, layParticlesPolyline, setRestLength, deriveCableState } from '../engine/cable.js';
import { shuffle } from './rng.js';
import { seedChains } from './puzzlePatterns.js';

/**
 * Mode initial states.
 *
 * Cleaning (timed): every cable hangs off its equipment. End 0 starts
 * correctly seated in portA, while end 1 is either seated in a WRONG port of
 * its type (derangement inside the type group) or dangling loose.
 *
 * Plugging (untimed): both ends of each new cable are unplugged and folded in
 * coils along the staging strip on the floor. The player plugs BOTH ends.
 */

/**
 * @param {import('../engine/cable.js').Cable[]} cables
 * @param {import('./sceneTemplates.js').Scene} scene
 * @param {Map<string, import('../engine/port.js').Port>} portsById
 * @param {() => number} rnd
 * @param {{messiness: number}} tier
 * @param {import('../config/levels.js').LevelSpec} spec
 */
export function seedMessyState(cables, scene, portsById, rnd, tier, spec) {
  const { intro, scrambleCycle, looseEndOffsets, chains } = spec;
  // End 0 → its own portA: cables emerge from the equipment side.
  for (const c of cables) {
    seatInit(c, 0, portsById.get(c.portAId));
  }

  if (intro === 'free-port') {
    // One cable blocks the other, and its own target remains empty.
    const [blocker, blocked] = cables.filter((cable) => cable.type === 'hdmi');
    seatInit(blocker, 1, portsById.get(blocked.portBId));
  } else if (scrambleCycle > 0) {
    // Limit campaign boards to one closed cycle so adding ports or equipment
    // does not silently multiply the number of required unplugs.
    const types = [...new Set(cables.map((cable) => cable.type))];
    const peers = types.map((type) => cables.filter((cable) => cable.type === type))
      .find((group) => group.length >= scrambleCycle);
    if (!peers) throw new Error(`No connector group for campaign cycle of ${scrambleCycle}`);
    const cycle = peers.slice(0, scrambleCycle);
    cycle.forEach((cable, i) => {
      const next = cycle[(i + 1) % cycle.length];
      seatInit(cable, 1, portsById.get(next.portBId));
    });
  } else if (intro !== 'match-labels' && scrambleCycle !== 0) {
    rotateLooseEnds(cables, portsById, rnd, tier.messiness);
  }

  if (chains) seedChains(chains, cables, portsById, seatInit);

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
      const offset = looseEndOffsets?.[portsById.get(cable.portBId).label] ?? 0;
      layDangling(cable, a, scene, rnd, offset);
    }
    cable.state = deriveCableState(cable, portsById);
  }
}

function rotateLooseEnds(cables, portsById, rnd, messiness) {
  // End 1: split each type group into wrong-seated (derangement) + dangling.
  const byType = new Map();
  for (const c of cables) {
    if (!byType.has(c.type)) byType.set(c.type, []);
    byType.get(c.type).push(c);
  }
  const dangleFraction = 0.25 + messiness * 0.15;
  for (const group of byType.values()) {
    const order = shuffle(group.slice(), rnd);
    const seatedCount = order.length - Math.floor(order.length * dangleFraction);
    if (seatedCount < 2) continue; // a rotation needs at least two cables
    const seatedList = order.slice(0, seatedCount);
    const pool = seatedList.map((c) => portsById.get(c.portBId));
    for (let i = 0; i < seatedList.length; i++) {
      seatInit(seatedList[i], 1, pool[(i + 1) % pool.length]);
    }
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
  // On the first desks two widely separated coils used to force the camera
  // to fit the whole floor. Keep the spread near the sockets until it fills up.
  const xs = cables.flatMap(c => [portsById.get(c.portAId).x, portsById.get(c.portBId).x]);
  const span = Math.min(st.w, Math.max(Math.max(...xs) - Math.min(...xs), (n - 1) * 120));
  const center = st.x + st.w / 2;
  const pitch = n === 1 ? st.w : span / (n - 1);
  for (let i = 0; i < n; i++) {
    const cable = order[i];
    const cx = center + (i - (n - 1) / 2) * pitch + (rnd() - 0.5) * Math.min(40, pitch * 0.08);
    layCoiled(cable, cx, st.y, rnd, pitch);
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
 * Offsets stay moderate so high tiers read as crossing catenaries, not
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
function layDangling(cable, src, scene, rnd, offset) {
  const ex = src.x + (rnd() - 0.5) * 140 + offset;
  const ey = Math.min(src.y + cable.restLength * 0.85, scene.world.floorY);
  layParticlesCurve(cable, src.x, src.y, (src.x + ex) / 2, (src.y + ey) / 2 + 40, ex, ey);
}

/** Fresh cable folded into a flat coil lying on the floor (Plugging). */
function layCoiled(cable, cx, cy, rnd, pitch) {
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
  // Even folds otherwise put both plugs on the same side of the coil.
  const half = Math.min(96, rest / 4, pitch / 4);
  pts[0] = { x: cx - half, y: cy };
  pts[folds] = { x: cx + half, y: cy };
  layParticlesPolyline(cable, pts);
}
