/**
 * Port model.
 *
 * @typedef {Object} Port
 * @property {string} id
 * @property {string} deviceId
 * @property {import('../config/connectors.js').ConnectorType} type
 * @property {number} x world coords (socket center)
 * @property {number} y
 * @property {number} angle socket facing direction (rad); PI/2 = faces the viewer, cable exits downward
 * @property {string|null} correctCableId which cable belongs here (both of a cable's ports carry its id)
 * @property {string|null} occupiedBy currently seated cable id
 * @property {0|1|null} occupiedEnd which end of that cable is seated here
 * @property {'src'|'sink'|null} role signal direction for video/USB realism pairing
 * @property {string} label printed socket label, e.g. 'B07'
 * @property {number} flashUntil timestamp (ms) until which the wrong-insert red flash renders
 * @property {boolean} [closed] unavailable for the duration of this puzzle
 * @property {string} [partnerId] equivalent socket for the same cable end
 * @property {boolean} [secondary] counted together with the primary socket
 */

/**
 * @param {{id:string, deviceId:string, type:import('../config/connectors.js').ConnectorType,
 *          x:number, y:number, angle?:number, label?:string}} init
 * @returns {Port}
 */
export function createPort({ id, deviceId, type, x, y, angle = Math.PI / 2, label = '' }) {
  return {
    id,
    deviceId,
    type,
    x,
    y,
    angle,
    correctCableId: null,
    occupiedBy: null,
    occupiedEnd: null,
    role: null,
    label,
    flashUntil: 0,
  };
}

export function canSeat(cable, port, end) {
  if (!port || port.closed || port.type !== cable.type || port.occupiedBy) return false;
  return !port.partnerId || port.correctCableId !== cable.id
    || !cable.ends.some((record, i) => i !== end && record.seatedPortId === port.partnerId);
}

export function remainingPorts(cable, portsById) {
  const targets = [];
  const a = portsById.get(cable.portAId);
  const b = portsById.get(cable.portBId);
  const alternate = portsById.get(cable.alternatePortId);
  if (a && a.occupiedBy !== cable.id) targets.push(a);
  if (b && b.occupiedBy !== cable.id && alternate?.occupiedBy !== cable.id) {
    targets.push(b);
    if (alternate) targets.push(alternate);
  }
  return targets;
}
