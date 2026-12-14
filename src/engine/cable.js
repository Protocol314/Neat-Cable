import { CONNECTORS } from '../config/connectors.js';

/**
 * Cable model + particle helpers.
 *
 * A cable connects TWO designated ports (portA / portB) and is orientation
 * free: either physical end may seat in either designated port. End 0 lives
 * at particles[0], end 1 at particles[N-1]. Both ends are grabbable. The mode
 * initialization decides which start seated (Cleaning) or loose (Plugging).
 *
 * @typedef {'unseated'|'grabbed'|'seatedCorrect'|'seatedWrong'|'sleeping'} CableState
 *
 * @typedef {Object} Particle
 * @property {number} x @property {number} y
 * @property {number} px previous position (Verlet)
 * @property {number} py
 * @property {boolean} pinned
 *
 * @typedef {Object} CableEnd
 * @property {string|null} seatedPortId where this end currently sits (may be wrong)
 * @property {number} wrongAt timestamp of the last wrong seat (drives the shake)
 *
 * @typedef {Object} Cable
 * @property {string} id
 * @property {import('../config/connectors.js').ConnectorType} type
 * @property {number} colorHue color mode hue (0..360)
 * @property {string} color resolved palette hex
 * @property {string} portAId designated port (equipment/sink side)
 * @property {string} portBId designated port (dense/source side)
 * @property {string} [alternatePortId] second valid choice for the B endpoint
 * @property {boolean} [chain] part of an open socket chain
 * @property {[CableEnd, CableEnd]} ends end 0 = particles[0], end 1 = last
 * @property {0|1|null} grabbedEnd
 * @property {CableState} state derived summary (deriveCableState)
 * @property {Particle[]} particles
 * @property {number} segLen rest length per segment
 * @property {number} restLength total rest length
 * @property {number} gauge core stroke width
 * @property {number} sleepFrames consecutive low-velocity frames
 * @property {boolean} dormant physics-skipped + rendered from bakedPath
 * @property {Path2D|null} bakedPath cached path when sleeping/dormant
 * @property {{x:number,y:number,w:number,h:number}|null} bbox for view culling
 * @property {string} tagA portA label @property {string} tagB portB label
 * @property {number} particleMax tier particle clamp
 */

const SEG_TARGET = 32; // World px per segment. Fewer particles smooth curves and lower physics costs.

/**
 * @param {{id:string, type:import('../config/connectors.js').ConnectorType,
 *          portAId:string, portBId:string, restLength:number,
 *          particleMax?:number, tagA?:string, tagB?:string}} init
 * @returns {Cable}
 */
export function createCable({ id, type, portAId, portBId, restLength, particleMax = 24, tagA = '', tagB = '' }) {
  const cable = {
    id,
    type,
    colorHue: 0,
    color: '#c7ccd2',
    portAId,
    portBId,
    ends: [
      { seatedPortId: null, wrongAt: 0 },
      { seatedPortId: null, wrongAt: 0 },
    ],
    grabbedEnd: null,
    state: /** @type {CableState} */ ('unseated'),
    particles: [],
    segLen: 0,
    restLength: 0,
    gauge: CONNECTORS[type].gauge,
    sleepFrames: 0,
    dormant: false,
    bakedPath: null,
    bbox: null,
    tagA,
    tagB,
    particleMax,
  };
  setRestLength(cable, restLength);
  return cable;
}

/**
 * Set total rest length and derive particle count + per-segment length.
 * N scales with length but is clamped by the tier for The F performance.
 * @param {Cable} cable
 * @param {number} restLength
 */
export function setRestLength(cable, restLength) {
  cable.restLength = restLength;
  const n = Math.max(8, Math.min(cable.particleMax, Math.round(restLength / SEG_TARGET) + 1));
  cable._n = n;
  cable.segLen = restLength / (n - 1);
}

/**
 * @param {Cable} cable
 * @param {0|1} end
 * @returns {Particle}
 */
export function endParticle(cable, end) {
  const P = cable.particles;
  return end === 0 ? P[0] : P[P.length - 1];
}

/**
 * Derive the cable-level state summary from its two ends.
 * 'sleeping' is preserved for dormant fully-correct cables (sleep.js owns it).
 * @param {Cable} cable
 * @param {Map<string, import('./port.js').Port>} portsById
 * @returns {CableState}
 */
export function deriveCableState(cable, portsById) {
  if (cable.grabbedEnd != null) return 'grabbed';
  let correct = 0, wrong = false;
  for (const rec of cable.ends) {
    if (!rec.seatedPortId) continue;
    const port = portsById.get(rec.seatedPortId);
    if (port && port.correctCableId === cable.id) correct++;
    else wrong = true;
  }
  if (correct === 2) return cable.state === 'sleeping' ? 'sleeping' : 'seatedCorrect';
  if (wrong) return 'seatedWrong';
  return 'unseated';
}

/**
 * Lay the particle chain along a quadratic bezier (a → control c → b).
 * Pinning is decided per physics step (game/level.js pinEnds), not here.
 * @param {Cable} cable
 */
export function layParticlesCurve(cable, ax, ay, cx, cy, bx, by) {
  const n = cable._n || 12;
  const pts = new Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const u = 1 - t;
    const x = u * u * ax + 2 * u * t * cx + t * t * bx;
    const y = u * u * ay + 2 * u * t * cy + t * t * by;
    pts[i] = { x, y, px: x, py: y, pinned: false };
  }
  cable.particles = pts;
}

/**
 * Lay the particle chain along a polyline, resampled evenly by arc length
 * (used for the coiled/folded cables Plugging starts with).
 * @param {Cable} cable
 * @param {Array<{x:number, y:number}>} pts polyline waypoints (>= 2)
 */
export function layParticlesPolyline(cable, pts) {
  const n = cable._n || 12;
  const segLens = [];
  let total = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const l = Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y);
    segLens.push(l);
    total += l;
  }
  const out = new Array(n);
  let seg = 0, acc = 0;
  for (let i = 0; i < n; i++) {
    const target = (i / (n - 1)) * total;
    while (seg < segLens.length - 1 && acc + segLens[seg] < target) {
      acc += segLens[seg];
      seg++;
    }
    const t = segLens[seg] > 0 ? (target - acc) / segLens[seg] : 0;
    const a = pts[seg], b = pts[seg + 1];
    const x = a.x + (b.x - a.x) * Math.min(1, Math.max(0, t));
    const y = a.y + (b.y - a.y) * Math.min(1, Math.max(0, t));
    out[i] = { x, y, px: x, py: y, pinned: false };
  }
  cable.particles = out;
}

/**
 * Recompute and store the cable's padded bounding box (world coords).
 * @param {Cable} cable
 * @returns {{x:number,y:number,w:number,h:number}}
 */
export function computeBBox(cable) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of cable.particles) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  const pad = cable.gauge * 3 + 26;
  cable.bbox = { x: minX - pad, y: minY - pad, w: maxX - minX + pad * 2, h: maxY - minY + pad * 2 };
  return cable.bbox;
}
