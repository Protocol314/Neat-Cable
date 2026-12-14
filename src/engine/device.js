import { createPort } from './port.js';

/**
 * Device model (Technical Whitepaper §2.3).
 *
 * @typedef {'mac_mini'|'display'|'nas'|'server_1u'|'server_2u'|'switch'|'patch_panel'|'rack_frame'|'pdu'|'pi_cluster'|'microscope'|'quantum'} DeviceKind
 *
 * @typedef {Object} DeviceLed
 * @property {number} x device-relative
 * @property {number} y
 * @property {string} color
 * @property {'blink'|'solid'|'flicker'} mode
 * @property {number} phase deterministic blink phase 0..1
 * @property {number} period blink period in ms
 *
 * @typedef {Object} Device
 * @property {string} id
 * @property {DeviceKind} kind
 * @property {number} x @property {number} y @property {number} w @property {number} h
 * @property {import('./port.js').Port[]} ports
 * @property {number} seed texture variation seed
 * @property {string} code short letter code used in port labels ('A', 'B', ...)
 * @property {string} label English faceplate label
 * @property {DeviceLed[]} leds
 */

/**
 * @param {{id:string, kind:DeviceKind, x:number, y:number, w:number, h:number,
 *          seed:number, code?:string, label?:string}} init
 * @returns {Device}
 */
export function createDevice({ id, kind, x, y, w, h, seed, code = '', label = '' }) {
  return { id, kind, x, y, w, h, seed, code, label, ports: [], leds: [] };
}

/**
 * Add a port at device-relative coords. Labels are auto-numbered per device:
 * 'B01', 'B02', ... using the device letter code.
 * @param {Device} device
 * @param {import('../config/connectors.js').ConnectorType} type
 * @param {number} relX
 * @param {number} relY
 * @param {{angle?: number}} [opts]
 * @returns {import('./port.js').Port}
 */
export function addPort(device, type, relX, relY, opts = {}) {
  const n = device.ports.length + 1;
  const port = createPort({
    id: `${device.id}:p${n}`,
    deviceId: device.id,
    type,
    x: device.x + relX,
    y: device.y + relY,
    angle: opts.angle ?? Math.PI / 2,
    label: `${device.code}${String(n).padStart(2, '0')}`,
  });
  device.ports.push(port);
  return port;
}

/**
 * Add a status LED at device-relative coords. Phase/period derive from the
 * device seed so the blink pattern is deterministic per level.
 * @param {Device} device
 * @param {number} relX
 * @param {number} relY
 * @param {string} color
 * @param {'blink'|'solid'|'flicker'} [mode]
 */
export function addLed(device, relX, relY, color, mode = 'blink') {
  const i = device.leds.length;
  const h = (device.seed * 2654435761 + i * 40503) >>> 0;
  device.leds.push({
    x: relX,
    y: relY,
    color,
    mode,
    phase: (h % 1000) / 1000,
    period: 600 + (h % 1400),
  });
}
