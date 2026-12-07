/**
 * Manifest and generator smoke test. The generator works in Node without a DOM.
 *   node scripts/validate-levels.mjs
 *
 * Verifies the archived levels and the release course in both modes:
 *   - template capacity: generated cable count === spec.cableCount
 *   - realism: a cable's two ports NEVER share a device; power pairs are
 *     strictly PDU ↔ device; directional types pair src ↔ sink
 *   - reachability: restLength covers dist(portA, portB)
 *   - Cleaning: end 0 seated in portA; end 1 never starts in portB
 *     (nothing pre-solved); Plugging: both ends start loose
 *   - determinism: two generations produce identical topology fingerprints
 *   - ports/particles stay inside world bounds
 */
import { COURSE_LEVELS, LEVELS } from '../src/config/levels.js';
import { levelGen } from '../src/gen/levelGen.js';

const DIRECTIONAL = new Set(['hdmi', 'displayport', 'usb_c', 'usb_a']);

let failures = 0;
const fail = (msg) => {
  failures++;
  console.error('  FAIL', msg);
};

function fingerprint(level) {
  return level.cables
    .map((c) => `${c.id}:${c.type}:${c.portAId}>${c.portBId}@${c.ends[0].seatedPortId ?? '-'}/${c.ends[1].seatedPortId ?? '-'}#${c.color}`)
    .join('|');
}

const stages = new Map([...LEVELS, ...COURSE_LEVELS].map((spec) => [spec.id, spec]));
for (const spec of stages.values()) {
  for (const mode of ['cleaning', 'plugging']) {
    const a = levelGen(spec, mode, false);
    const b = levelGen(spec, mode, false);
    const deviceById = new Map(a.devices.map((d) => [d.id, d]));

    if (fingerprint(a) !== fingerprint(b)) fail(`${spec.id}/${mode}: non-deterministic generation`);
    if (a.cables.length !== spec.cableCount) {
      fail(`${spec.id}/${mode}: cables ${a.cables.length} !== manifest ${spec.cableCount}`);
    }

    const claimed = new Set();
    for (const c of a.cables) {
      const pa = a.portsById.get(c.portAId);
      const pb = a.portsById.get(c.portBId);
      if (!pa || !pb) { fail(`${spec.id}/${mode}: ${c.id} dangling port ref`); continue; }
      if (pa.type !== c.type || pb.type !== c.type) fail(`${spec.id}/${mode}: ${c.id} type mismatch`);
      if (claimed.has(c.portAId) || claimed.has(c.portBId)) fail(`${spec.id}/${mode}: designated port reused by ${c.id}`);
      claimed.add(c.portAId);
      claimed.add(c.portBId);

      // ---- realism rules ----
      if (pa.deviceId === pb.deviceId) {
        fail(`${spec.id}/${mode}: ${c.id} connects a device to itself (${pa.deviceId})`);
      }
      if (c.type === 'power') {
        const kinds = [deviceById.get(pa.deviceId).kind, deviceById.get(pb.deviceId).kind];
        if (kinds.filter((k) => k === 'pdu').length !== 1) {
          fail(`${spec.id}/${mode}: ${c.id} power pair is ${kinds.join('↔')} (want pdu↔device)`);
        }
      }
      if (DIRECTIONAL.has(c.type)) {
        const roles = [pa.role, pb.role].sort();
        if (!(roles[0] === 'sink' && roles[1] === 'src')) {
          fail(`${spec.id}/${mode}: ${c.id} ${c.type} pair roles ${pa.role}↔${pb.role} (want src↔sink)`);
        }
      }

      const dist = Math.hypot(pb.x - pa.x, pb.y - pa.y);
      if (c.restLength < dist + 40) fail(`${spec.id}/${mode}: ${c.id} unreachable (${c.restLength.toFixed(0)} < ${(dist + 40).toFixed(0)})`);

      // ---- mode initial-state contracts ----
      if (mode === 'cleaning') {
        if (c.ends[0].seatedPortId !== c.portAId) fail(`${spec.id}: ${c.id} end0 must start in portA`);
        if (c.ends[1].seatedPortId === c.portBId) fail(`${spec.id}: ${c.id} starts pre-solved`);
        if (c.ends[1].seatedPortId) {
          const seat = a.portsById.get(c.ends[1].seatedPortId);
          if (!seat || seat.type !== c.type) fail(`${spec.id}: ${c.id} end1 mess-seated in wrong type`);
        }
      } else {
        if (c.ends[0].seatedPortId || c.ends[1].seatedPortId) fail(`${spec.id}: ${c.id} plugging must start fully loose`);
      }

      if (c.particles.length < 2) fail(`${spec.id}/${mode}: ${c.id} has no particle chain`);
      for (const p of c.particles) {
        if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) fail(`${spec.id}/${mode}: ${c.id} NaN particle`);
      }
    }
    for (const p of a.ports) {
      if (p.x < 0 || p.x > a.world.w || p.y < 0 || p.y > a.world.h) {
        fail(`${spec.id}/${mode}: port ${p.id} outside world`);
      }
    }
    console.log(`ok  ${spec.id.padEnd(10)} ${mode.padEnd(8)} cables=${a.cables.length} ports=${a.ports.length} world=${a.world.w}x${a.world.h}`);
  }
}

if (failures) {
  console.error(`\n${failures} failure(s)`);
  process.exit(1);
}
console.log(`\nAll ${stages.size} distinct levels × 2 modes validated.`);
