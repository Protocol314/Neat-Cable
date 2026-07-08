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
