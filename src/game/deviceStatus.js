import { isCableSolved } from './winCheck.js';

function insideRack(part, rack) {
  return part.x >= rack.x && part.x + part.w <= rack.x + rack.w
    && part.y >= rack.y && part.y + part.h <= rack.y + rack.h;
}

/**
 * A link powers both endpoints only after the entire cable is correct.
 * The generated topology is fixed, so index it once and update on seat changes.
 * Equipment without a required link is scenery, never an automatic success.
 */
export function createDeviceStatus({ devices, cables, portsById }) {
  const linked = new Set();
  const units = devices.filter((d) => d.ports.some((port) => port.correctCableId)).map((device) => {
    const required = device.ports.filter((port) => port.correctCableId && !port.secondary);
    return { device, required, count: 0, online: false, startedAt: null };
  });
  const racks = devices.filter((d) => d.kind === 'rack_frame').map((device) => ({
    device, modules: units.filter((unit) => insideRack(unit.device, device)),
  })).filter(({ modules }) => modules.length);
  const subjects = [...units, ...racks].map(({ device }) => device);
  let revision = 0;

  // Initial layout and canceled grabs restore power without replaying startup.
  function sync(seatedAt = null) {
    let changed = false;
    for (const cable of cables) {
      const ready = isCableSolved(cable, portsById);
      if (linked.has(cable.id) === ready) continue;
      if (ready) linked.add(cable.id);
      else linked.delete(cable.id);
      changed = true;
    }
    // Moving a solved plug between spare sockets changes the lit port even
    // though the logical link and its equipment startup time stay the same.
    revision++;
    if (!changed) return [];
    const activated = [];
    for (const unit of units) {
      unit.count = 0;
      for (const port of unit.required) {
        if (linked.has(port.correctCableId)) unit.count++;
      }
      const online = unit.count === unit.required.length;
      if (online === unit.online) continue;
      unit.online = online;
      unit.startedAt = online ? seatedAt : null;
      if (unit.startedAt !== null) activated.push(unit.device);
    }
    return activated;
  }

  sync();
  return { units, racks, subjects, linked, sync, get revision() { return revision; } };
}
