import { mulberry32, shuffle } from './rng.js';
import { buildScene } from './sceneTemplates.js';
import { seedMessyState, stageUnplugged } from './mess.js';
import { applyOutage } from './puzzlePatterns.js';
import { createCable, setRestLength } from '../engine/cable.js';
import { CABLE_PALETTE, hexToHue } from '../config/palette.js';
import { TIER_PARAMS } from '../config/tiers.js';

/**
 * Deterministic level builder. Same LevelSpec (seed + template + count) →
 * identical scene, cable topology, initial state, and colors.
 *
 * Realism rules for pairing (no self-connected devices, ever):
 *   - a cable's two ports ALWAYS live on different devices
 *   - power pairs strictly PDU outlet ↔ device inlet
 *   - directional types (hdmi / displayport / usb_c) pair source ↔ sink
 *   - everything else pairs freely across devices (rj45, fiber, sfp, usb_a)
 *
 * Reachability is guaranteed: restLength covers dist(portA, portB) × 1.35.
 *
 * @typedef {Object} Level
 * @property {import('../config/levels.js').LevelSpec} spec
 * @property {'cleaning'|'plugging'} mode
 * @property {boolean} monochrome
 * @property {{w:number, h:number, floorY:number}} world
 * @property {import('../engine/device.js').Device[]} devices
 * @property {import('../engine/port.js').Port[]} ports
 * @property {Map<string, import('../engine/port.js').Port>} portsById
 * @property {import('../engine/cable.js').Cable[]} cables
 * @property {import('../engine/physics/constraints.js').Surface[]} surfaces
 * @property {Array<Object>} decor
 * @property {{x:number, y:number, w:number}} staging
 */

// Slack is proportional (24%) but capped in absolute terms: a 2000px
// cross-room cable with 480px of slack piles into loops on the floor. At
// 260px, the cable sags just as naturally and stays readable.
const SLACK_RATIO = 0.24;
const SLACK_MIN = 60;
const SLACK_MAX = 260;
// usb_a is directional too: hosts (PCs/servers) are 'src', and gadgets are 'sink'.
// An Arduino can never plug into another Arduino.
const DIRECTIONAL = new Set(['hdmi', 'displayport', 'usb_c', 'usb_a']);

/** @param {import('../engine/cable.js').Cable} c */
function minLenFor(c) {
  return 150 + c.gauge * 6;
}

/**
 * @param {import('../config/levels.js').LevelSpec} spec
 * @param {'cleaning'|'plugging'} mode
 * @param {boolean} monochrome
 * @returns {Level}
 */
export function levelGen(spec, mode, monochrome) {
  const rnd = mulberry32(spec.seed);
  const tier = TIER_PARAMS[spec.tier];
  const scene = buildScene(spec.sceneTemplateId, rnd);
  const portsById = new Map(scene.allPorts.map((p) => [p.id, p]));

  const cables = assignCables(scene, spec.cableCount, rnd, tier);
  if (mode === 'cleaning' && spec.outage) applyOutage(spec.outage, cables, scene.allPorts);

  // Reachability guarantee: restLength >= dist(portA, portB) + bounded slack
  for (const c of cables) {
    const a = portsById.get(c.portAId);
    const b = portsById.get(c.portBId);
    const alternate = portsById.get(c.alternatePortId);
    const need = Math.max(Math.hypot(b.x - a.x, b.y - a.y),
      alternate ? Math.hypot(alternate.x - a.x, alternate.y - a.y) : 0);
    const slack = Math.min(SLACK_MAX, Math.max(SLACK_MIN, need * SLACK_RATIO));
    setRestLength(c, Math.max(minLenFor(c), need + slack));
  }

  if (mode === 'cleaning') {
    seedMessyState(cables, scene, portsById, rnd, tier, spec);
  } else {
    stageUnplugged(cables, scene, portsById, rnd, tier);
  }

  assignColors(cables, portsById, rnd);

  return {
    spec, mode, monochrome,
    world: scene.world,
    devices: scene.devices,
    ports: scene.allPorts,
    portsById,
    cables,
    surfaces: scene.surfaces,
    decor: scene.decor,
    staging: scene.staging,
  };
}

/**
 * Pair same-type ports into cables under the realism rules above.
 * Round-robin across types so every level mixes connector families.
 * Port A = equipment/sink side (starts seated in Cleaning); port B = the
 * denser source side, where the search happens.
 *
 * @param {import('./sceneTemplates.js').Scene} scene
 * @param {number} count
 * @param {() => number} rnd
 * @param {{connectorSet: string[], particleMax: number}} tier
 * @returns {import('../engine/cable.js').Cable[]}
 */
function assignCables(scene, count, rnd, tier) {
  const deviceById = new Map(scene.devices.map((d) => [d.id, d]));

  // ports grouped by connector type (tier set only)
  const byType = new Map();
  for (const p of scene.allPorts) {
    if (!tier.connectorSet.includes(p.type)) continue;
    if (!byType.has(p.type)) byType.set(p.type, []);
    byType.get(p.type).push(p);
  }

  // per-device per-type port counts (density for B-side selection)
  const density = new Map();
  for (const p of scene.allPorts) {
    const k = p.deviceId + ':' + p.type;
    density.set(k, (density.get(k) || 0) + 1);
  }

  /**
   * Which side of a partitioned pairing a port belongs to, or null when the
   * type pairs freely. Partitioned pairs are cross-device by construction;
   * free pairs enforce it explicitly.
   */
  function sideOf(port) {
    if (port.type === 'power') {
      return deviceById.get(port.deviceId).kind === 'pdu' ? 'src' : 'sink';
    }
    if (DIRECTIONAL.has(port.type)) return port.role; // 'src' | 'sink' | null(excluded)
    return null;
  }

  /** Pop a partner for `a` from `list`: different device, 50% nearest-biased. */
  function popPartner(a, list) {
    let bi = -1;
    if (rnd() < 0.5) {
      let bd = Infinity;
      for (let i = 0; i < list.length; i++) {
        if (list[i].deviceId === a.deviceId) continue;
        const dx = list[i].x - a.x, dy = list[i].y - a.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < bd) { bd = d2; bi = i; }
      }
    } else {
      for (let i = list.length - 1; i >= 0; i--) {
        if (list[i].deviceId !== a.deviceId) { bi = i; break; }
      }
    }
    return bi === -1 ? null : list.splice(bi, 1)[0];
  }

  // Build candidate pairs per type in [sinkSide, srcSide] order.
  const pairsByType = new Map();
  for (const [type, ports] of byType) {
    const pairs = [];
    if (type === 'power' || DIRECTIONAL.has(type)) {
      const sinks = shuffle(ports.filter((p) => sideOf(p) === 'sink'), rnd);
      const srcs = shuffle(ports.filter((p) => sideOf(p) === 'src'), rnd);
      while (sinks.length && srcs.length) {
        const a = sinks.pop();
        const b = popPartner(a, srcs);
        if (!b) break; // remaining sources all sit on a's device
        pairs.push([a, b]);
      }
    } else {
      const list = shuffle(ports.slice(), rnd);
      while (list.length >= 2) {
        const a = list.pop();
        const b = popPartner(a, list);
        if (!b) continue; // no cross-device partner → a becomes a decoy
        pairs.push([a, b]);
      }
    }
    if (pairs.length) pairsByType.set(type, pairs);
  }

  // round-robin selection across types
  const typeOrder = shuffle([...pairsByType.keys()], rnd);
  const chosen = [];
  while (chosen.length < count) {
    let took = false;
    for (const type of typeOrder) {
      const pairs = pairsByType.get(type);
      if (!pairs || !pairs.length) continue;
      chosen.push({ type, pair: pairs.pop() });
      took = true;
      if (chosen.length >= count) break;
    }
    if (!took) break; // capacity exhausted (templates are sized so this doesn't happen)
  }
  if (chosen.length < count) {
    console.warn(`levelGen: template capacity ${chosen.length} < requested ${count}`);
  }

  const cables = [];
  for (let i = 0; i < chosen.length; i++) {
    const { type, pair } = chosen[i];
    let [a, b] = pair; // partitioned types arrive as [sink, src]
    if (!(type === 'power' || DIRECTIONAL.has(type))) {
      // free types: A = sparse device side, B = dense side (search difficulty)
      const da = density.get(a.deviceId + ':' + type) || 0;
      const db = density.get(b.deviceId + ':' + type) || 0;
      if (da > db || (da === db && rnd() < 0.5)) { const t = a; a = b; b = t; }
    }
    const cable = createCable({
      id: `c${i + 1}`,
      type,
      portAId: a.id,
      portBId: b.id,
      restLength: 200, // provisional; finalized by the reachability pass
      particleMax: tier.particleMax,
      tagA: a.label,
      tagB: b.label,
    });
    a.correctCableId = cable.id;
    b.correctCableId = cable.id;
    cables.push(cable);
  }
  return cables;
}

/**
 * Color assignment: walk cables in portA-position order and cycle the
 * palette so horizontally adjacent cables always differ. Monochrome is a
 * render-time decision. Colors are always assigned.
 */
function assignColors(cables, portsById, rnd) {
  const order = cables.slice().sort((a, b) => {
    const pa = portsById.get(a.portAId), pb = portsById.get(b.portAId);
    return (pa.x - pb.x) || (pa.y - pb.y) || (a.id < b.id ? -1 : 1);
  });
  const offset = Math.floor(rnd() * CABLE_PALETTE.length);
  for (let i = 0; i < order.length; i++) {
    const hex = CABLE_PALETTE[(i + offset) % CABLE_PALETTE.length];
    order[i].color = hex;
    order[i].colorHue = hexToHue(hex);
  }
}
