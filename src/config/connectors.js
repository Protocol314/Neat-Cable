/**
 * Connector catalogue.
 * All sizes are world-space pixels; colors are procedural bases consumed by
 * render/drawPort.js and render/drawConnector.js (Design Whitepaper §5.3).
 *
 * @typedef {'power'|'usb_c'|'usb_a'|'hdmi'|'displayport'|'rj45'|'fiber_lc'|'sfp_dac'} ConnectorType
 *
 * @typedef {Object} ConnectorSpec
 * @property {string} label        short English label shown on sockets
 * @property {number} gauge        cable core stroke width (world px)
 * @property {{w:number,h:number}} port     socket opening size
 * @property {{w:number,h:number}} housing  plug housing size (nose points into socket)
 * @property {'brass'|'silver'} contact     metal contact tint inside the recess
 * @property {string} shell        housing base color; 'boot' = tinted like the cable
 * @property {number} inset        press-in offset when seated (world px)
 */

/** @type {Record<ConnectorType, ConnectorSpec>} */
export const CONNECTORS = {
  power: {
    label: 'PWR', gauge: 7,
    port: { w: 20, h: 14 }, housing: { w: 22, h: 20 },
    contact: 'silver', shell: '#23262c', inset: 2.5,
  },
  usb_c: {
    label: 'USB-C', gauge: 4,
    port: { w: 14, h: 6 }, housing: { w: 13, h: 15 },
    contact: 'silver', shell: '#aeb4bd', inset: 2,
  },
  usb_a: {
    label: 'USB-A', gauge: 4,
    port: { w: 15, h: 8 }, housing: { w: 14, h: 16 },
    contact: 'silver', shell: '#aeb4bd', inset: 2,
  },
  hdmi: {
    label: 'HDMI', gauge: 5.5,
    port: { w: 17, h: 8 }, housing: { w: 16, h: 17 },
    contact: 'brass', shell: '#3a3f47', inset: 2,
  },
  displayport: {
    label: 'DP', gauge: 5.5,
    port: { w: 17, h: 8 }, housing: { w: 16, h: 17 },
    contact: 'brass', shell: '#3a3f47', inset: 2,
  },
  rj45: {
    label: 'RJ45', gauge: 4.5,
    port: { w: 13, h: 12 }, housing: { w: 12, h: 16 },
    contact: 'brass', shell: 'boot', inset: 3,
  },
  fiber_lc: {
    label: 'LC', gauge: 3,
    port: { w: 14, h: 10 }, housing: { w: 13, h: 15 },
    contact: 'silver', shell: '#39b6e6', inset: 2.5,
  },
  sfp_dac: {
    label: 'SFP', gauge: 6,
    port: { w: 18, h: 9 }, housing: { w: 17, h: 16 },
    contact: 'silver', shell: '#9aa0a8', inset: 2.5,
  },
};

/** @type {ConnectorType[]} */
export const CONNECTOR_TYPES = /** @type {any} */ (Object.keys(CONNECTORS));
