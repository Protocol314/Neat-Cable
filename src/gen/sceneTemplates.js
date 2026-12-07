import { CONNECTORS } from '../config/connectors.js';
import { createDevice, addPort, addLed } from '../engine/device.js';
import { shuffle } from './rng.js';

/**
 * Equipment layout rules for each scene family.
 *
 * Two families:
 *  - 'desk' (Easy): home desk setups.
 *  - 'lab'  (Middle+): a bottom-aligned lineup of racks / benches with small
 *    gadgets / free-standing floor machines, plus an optional wall-mounted
 *    row of network gear. Covers maker labs (Middle), Pi farms & robot cells
 *    (Hard), microscope/humanoid/amp labs (Insane) and the What The halls
 *    (EV chargers, quantum cryostats, supercomputers, server rooms).
 *
 * Every LevelSpec references exactly one unique template id.
 *
 * @typedef {Object} Scene
 * @property {{w:number, h:number, floorY:number}} world
 * @property {import('../engine/device.js').Device[]} devices
 * @property {import('../engine/port.js').Port[]} allPorts
 * @property {import('../engine/physics/constraints.js').Surface[]} surfaces
 * @property {Array<Object>} decor drawn by render/drawRoom.js
 * @property {{x:number, y:number, w:number}|null} staging plugging-mode scatter strip
 * @property {string} tier
 */

const U = 56; // 1U rack unit height in world px
const CODES = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

// ---------------------------------------------------------------------------
// Rack-unit presets: kind + height (in U) + port group counts.
// ---------------------------------------------------------------------------
const UNITS = {
  switch24:   { kind: 'switch', u: 1, ports: { rj45: 24, power: 1 }, label: 'ACCESS SWITCH 24P' },
  switch24f:  { kind: 'switch', u: 1, ports: { rj45: 24, fiber_lc: 4, power: 1 }, label: 'AGG SWITCH 24P+4F' },
  switch24s:  { kind: 'switch', u: 1, ports: { rj45: 24, sfp_dac: 8, power: 1 }, label: 'TOR SWITCH 24P+8S' },
  switchCore: { kind: 'switch', u: 2, ports: { rj45: 16, sfp_dac: 16, fiber_lc: 8, power: 2 }, label: 'CORE SWITCH' },
  patch24:    { kind: 'patch_panel', u: 1, ports: { rj45: 24 }, label: 'PATCH PANEL 24P' },
  server1:    { kind: 'server_1u', u: 1, ports: { power: 1, rj45: 2, usb_a: 2 }, label: '1U SERVER' },
  server1d:   { kind: 'server_1u', u: 1, ports: { power: 1, rj45: 2, usb_a: 2, displayport: 1 }, label: '1U SERVER' },
  server2:    { kind: 'server_2u', u: 2, ports: { power: 2, rj45: 2, fiber_lc: 2, usb_a: 2 }, label: '2U SERVER' },
  nasr:       { kind: 'nas', u: 2, ports: { power: 1, rj45: 2, usb_c: 2, hdmi: 1 }, label: 'RACK NAS' },
  pdu8:       { kind: 'pdu', u: 1, ports: { power: 8 }, label: 'PDU 8-WAY' },
  pdu12:      { kind: 'pdu', u: 1, ports: { power: 12 }, label: 'PDU 12-WAY' },
  courseSwitch: { kind: 'switch', u: 1, ports: { rj45: 6, power: 1 }, label: 'ACCESS SWITCH', portLayout: { rows: 1, minColumnWidth: 46 } },
  courseFiberSwitch: { kind: 'switch', u: 2, ports: { rj45: 6, fiber_lc: 6, power: 1 }, label: 'OPTICAL SWITCH', portLayout: { rows: 2, rowSpacing: 44, minColumnWidth: 44 } },
  coursePatch: { kind: 'patch_panel', u: 1, ports: { rj45: 6 }, label: 'PATCH PANEL', portLayout: { rows: 1, x0: 72, minColumnWidth: 52 } },
  courseServer: { kind: 'server_1u', u: 1, ports: { power: 1, rj45: 2, usb_a: 2, displayport: 1 }, label: '1U SERVER REAR' },
  courseNode: { kind: 'server_2u', u: 2, ports: { power: 2, rj45: 4, fiber_lc: 2, usb_a: 2 }, label: '2U SERVER REAR', portLayout: { rows: 2, x0: 208, rowSpacing: 35, minColumnWidth: 37 } },
  coursePdu: { kind: 'pdu', u: 1, ports: { power: 6 }, label: 'PDU 6-WAY', portLayout: { rows: 1, x0: 56, minColumnWidth: 52 } },
};

/**
 * Free-standing gadgets and machines (bench or floor).
 * w/h are world px; ports are group counts consumed by layoutPorts.
 */
const GADGETS = {
  // control gear (bench)
  miniPc:     { kind: 'mac_mini', w: 240, h: 84, ports: { power: 1, usb_c: 4, usb_a: 2, hdmi: 2, displayport: 2 }, label: 'MINI PC', bench: true },
  consoleLcd: { kind: 'display', w: 330, h: 230, ports: { power: 1, hdmi: 2, displayport: 1, usb_c: 1 }, label: 'CONSOLE LCD', bench: true },
  courseConsole: { kind: 'display', w: 300, h: 218, ports: { power: 1, displayport: 2, usb_c: 1 }, label: 'OPERATOR CONSOLE' },
  coursePc:   { kind: 'mac_mini', w: 250, h: 90, ports: { power: 1, rj45: 1, usb_c: 2 }, label: 'MINI PC', portLayout: { rows: 1, x0: 14, x1: 236, y: 72, minColumnWidth: 54 } },
  courseSbc:  { kind: 'pi_cluster', w: 225, h: 215, ports: { power: 1, rj45: 3, usb_c: 1 }, label: 'SBC STACK', portLayout: { rows: 1, x0: 10, y: 183, minColumnWidth: 44 } },
  coursePower: { kind: 'pdu', w: 270, h: 44, ports: { power: 5 }, label: 'BENCH POWER', portLayout: { rows: 1, x0: 14, minColumnWidth: 43 } },
  courseSem:  { kind: 'microscope', w: 340, h: 420, ports: { power: 2, rj45: 2, usb_a: 2, displayport: 1 }, label: 'ELECTRON MICROSCOPE', portLayout: { x0: 153, y: 378, rowSpacing: 34, minColumnWidth: 41 } },
  courseCryo: { kind: 'quantum', w: 325, h: 470, ports: { power: 2, rj45: 2, fiber_lc: 4, sfp_dac: 2 }, label: 'QUANTUM CRYOSTAT', portLayout: { x0: 40, x1: 285, y: 52, angle: -Math.PI / 2, rowSpacing: 33, minColumnWidth: 42 } },
  // middle: small devices
  arduino:    { kind: 'arduino', w: 100, h: 66, ports: { usb_a: 1, rj45: 1 }, label: 'MCU BOARD', bench: true },
  linebot:    { kind: 'linebot', w: 150, h: 92, ports: { power: 1, usb_c: 1 }, label: 'LINE TRACER', bench: true },
  printer3d:  { kind: 'printer3d', w: 230, h: 260, ports: { power: 1, usb_a: 1, rj45: 1 }, label: '3D PRINTER' },
  // hard: mid devices
  pi_cluster: { kind: 'pi_cluster', w: 175, h: 215, ports: { power: 1, rj45: 4, usb_c: 2 }, label: 'PI CLUSTER', bench: true },
  robot_arm:  { kind: 'robot_arm', w: 225, h: 280, ports: { power: 1, rj45: 1, usb_a: 1 }, label: 'ROBOT ARM' },
  miner:      { kind: 'miner', w: 250, h: 150, ports: { power: 2, rj45: 1 }, label: 'ASIC MINER' },
  // insane: instruments
  microscope: { kind: 'microscope', w: 300, h: 420, ports: { power: 2, rj45: 2, usb_a: 2, displayport: 1 }, label: 'ELECTRON MICROSCOPE' },
  humanoid:   { kind: 'humanoid', w: 210, h: 400, ports: { power: 1, rj45: 1, usb_c: 2 }, label: 'HUMANOID UNIT' },
  amp:        { kind: 'amp', w: 260, h: 122, ports: { power: 1, usb_c: 1 }, label: 'TUBE AMP', bench: true },
  // what the: large devices
  ev_car:        { kind: 'ev_car', w: 1040, h: 400, ports: { power: 2, rj45: 1, usb_c: 2 }, label: 'ELECTRIC CAR' },
  quantum:       { kind: 'quantum', w: 300, h: 470, ports: { power: 2, rj45: 2, fiber_lc: 4, sfp_dac: 2 }, label: 'QUANTUM CRYOSTAT' },
  supercomputer: { kind: 'supercomputer', w: 420, h: 420, ports: { power: 4, rj45: 4, fiber_lc: 8, sfp_dac: 8 }, label: 'WEATHER SUPERCOMPUTER' },
};

/** Desk-scene per-device port sets (easy tier). */
const DESK_PORTS = {
  mac_mini: { power: 1, usb_c: 4, usb_a: 2, hdmi: 2, displayport: 2 },
  display: { power: 1, hdmi: 2, displayport: 1, usb_c: 1 },
  nas: { power: 1, usb_c: 2, hdmi: 1, rj45: 2 },
};

const DESK_LABELS = { mac_mini: 'MINI PC', display: 'DISPLAY', nas: 'HOME NAS' };
const DESK_SIZES = { mac_mini: [240, 84], display: [330, 230], nas: [140, 150] };

/**
 * Signal direction per device kind for directional connector types
 * (hdmi / displayport / usb_c / usb_a). The generator only pairs src ↔ sink:
 * displays never feed displays, gadgets never plug into each other.
 */
const ROLE_TABLE = {
  mac_mini: { hdmi: 'src', displayport: 'src', usb_c: 'src', usb_a: 'src' },
  nas: { hdmi: 'src', usb_c: 'sink' },
  display: { hdmi: 'sink', displayport: 'sink', usb_c: 'sink' },
  server_1u: { displayport: 'src', usb_a: 'src' },
  server_2u: { usb_a: 'src' },
  arduino: { usb_a: 'sink' },
  printer3d: { usb_a: 'sink' },
  linebot: { usb_c: 'sink' },
  pi_cluster: { usb_c: 'sink' },
  robot_arm: { usb_a: 'sink' },
  microscope: { usb_a: 'sink', displayport: 'src' },
  humanoid: { usb_c: 'sink' },
  amp: { usb_c: 'sink' },
  ev_car: { usb_c: 'sink' },
};

/** Datacenter rack compositions (What The server rooms). */
const WALL_RACKS = {
  WA: ['switch24s', 'switch24f', 'patch24', 'patch24', 'server1', 'server1', 'server2', 'pdu12'],
  WB: ['switchCore', 'patch24', 'patch24', 'server1', 'server1', 'server1', 'pdu12'],
  WC: ['switch24s', 'switch24s', 'patch24', 'patch24', 'server2', 'nasr', 'pdu12'],
  WD: ['switch24f', 'patch24', 'server1', 'server1', 'server1', 'server1', 'pdu8'],
  WE: ['switchCore', 'switch24s', 'patch24', 'patch24', 'patch24', 'pdu12'],
};

// ---------------------------------------------------------------------------
// Each LevelSpec references a distinct scene template.
// ---------------------------------------------------------------------------
/** @type {Record<string, Object>} */
export const TEMPLATES = {
  'course-split-display': { tier: 'easy', family: 'desk', macs: 1, displays: 2, nas: 0, strip: 3, compact: true, introPorts: { hdmi: 2, usb_c: 1 } },
  'course-desk-dock': { tier: 'easy', family: 'desk', macs: 1, displays: 1, nas: 1, strip: 4, introPorts: { power: 1, usb_c: 2 } },
  'course-desk-handoff': { tier: 'easy', family: 'desk', macs: 1, displays: 2, nas: 1, strip: 4, introPorts: { power: 1, hdmi: 2, usb_c: 1 } },
  'course-bench-power': { tier: 'middle', family: 'lab', compact: true, benchPower: true, line: [{ bench: ['coursePc', 'courseSbc'] }] },
  'course-board-links': { tier: 'middle', family: 'lab', compact: true, benchPower: true, wall: ['courseSwitch'], line: [{ bench: ['courseSbc', 'courseSbc'] }] },
  'course-bench-switch': { tier: 'middle', family: 'lab', compact: true, benchPower: true, wall: ['coursePatch'], line: [{ bench: ['coursePc', 'courseSbc'] }] },
  'course-swap-pair': { tier: 'middle', family: 'lab', compact: true, benchPower: true, wall: ['courseSwitch'], line: [{ bench: ['coursePc', 'courseSbc'] }] },
  'course-bench-console': { tier: 'middle', family: 'lab', compact: true, benchPower: true, wall: ['courseSwitch'], line: [{ bench: ['courseConsole', 'courseSbc', 'coursePc'] }] },
  'course-maker-handoff': { tier: 'middle', family: 'lab', compact: true, benchPower: true, wall: ['courseSwitch'], line: [{ bench: ['coursePc', 'courseSbc', 'courseSbc'] }] },
  'course-rack-intake': { tier: 'hard', family: 'lab', compact: true, line: [{ rack: ['courseSwitch', 'coursePatch', 'courseServer', 'coursePdu'] }, { bench: ['courseConsole'] }] },
  'course-rack-service': { tier: 'hard', family: 'lab', compact: true, line: [{ rack: ['courseSwitch', 'coursePatch', 'courseServer', 'coursePdu'] }] },
  'course-patch-power': { tier: 'hard', family: 'lab', compact: true, line: [{ rack: ['courseSwitch', 'coursePatch', 'courseServer', 'courseServer', 'coursePdu'] }] },
  'course-optical-patch': { tier: 'hard', family: 'lab', compact: true, closeEquipment: true, line: [{ rack: ['courseFiberSwitch', 'coursePatch', 'courseNode', 'coursePdu'] }, { bench: ['courseSbc'] }] },
  'course-cross-rack': { tier: 'hard', family: 'lab', compact: true, line: [{ rack: ['courseSwitch', 'coursePatch', 'coursePdu'] }, { rack: ['courseFiberSwitch', 'courseNode', 'coursePdu'] }] },
  'course-rack-uplink': { tier: 'hard', family: 'lab', compact: true, line: [{ rack: ['courseSwitch', 'coursePatch', 'courseServer', 'courseNode', 'coursePdu'] }, { bench: ['courseSbc'] }] },
  'course-beam-alignment': { tier: 'insane', family: 'lab', compact: true, line: [{ rack: ['courseSwitch', 'courseServer', 'coursePdu'] }, 'courseSem', { bench: ['courseConsole'] }] },
  'course-service-console': { tier: 'insane', family: 'lab', compact: true, closeEquipment: true, line: [{ rack: ['courseSwitch', 'coursePatch', 'courseServer', 'coursePdu'] }, 'courseSem', { bench: ['courseConsole', 'courseSbc'] }] },
  'course-fiber-bench': { tier: 'insane', family: 'lab', compact: true, line: [{ rack: ['courseFiberSwitch', 'coursePatch', 'courseNode', 'coursePdu'] }, 'courseSem', { bench: ['coursePc', 'courseConsole'] }] },
  'course-cryostat-control': { tier: 'insane', family: 'lab', compact: true, line: [{ rack: ['courseFiberSwitch', 'coursePatch', 'courseNode', 'coursePdu'] }, 'courseCryo', { bench: ['coursePc'] }] },
  'course-twin-instruments': { tier: 'insane', family: 'lab', compact: true, line: ['courseCryo', { rack: ['courseFiberSwitch', 'coursePatch', 'courseNode', 'coursePdu'] }, 'courseSem'] },
  'course-cold-start-audit': { tier: 'insane', family: 'lab', compact: true, line: [{ rack: ['courseFiberSwitch', 'coursePatch', 'courseServer', 'courseNode', 'coursePdu'] }, 'courseCryo', { bench: ['courseConsole', 'courseSbc'] }] },
  // ---- easy: desk scenes --------------------------------------------------
  'desk-solo':           { tier: 'easy', family: 'desk', macs: 1, displays: 1, nas: 0, strip: 4 },
  'desk-basic':          { tier: 'easy', family: 'desk', macs: 1, displays: 1, nas: 0, strip: 4, introPorts: { hdmi: 2 } },
  'desk-single-display': { tier: 'easy', family: 'desk', macs: 1, displays: 1, nas: 0, strip: 4, introPorts: { hdmi: 2, displayport: 1 } },
  'desk-office':         { tier: 'easy', family: 'desk', macs: 1, displays: 2, nas: 0, strip: 6 },
  'desk-dual-display':   { tier: 'easy', family: 'desk', macs: 1, displays: 2, nas: 1, strip: 6 },
  'desk-nas':            { tier: 'easy', family: 'desk', macs: 1, displays: 1, nas: 2, strip: 8 },
  'desk-creator':        { tier: 'easy', family: 'desk', macs: 1, displays: 2, nas: 1, strip: 8 },
  'desk-streamer':       { tier: 'easy', family: 'desk', macs: 2, displays: 2, nas: 1, strip: 8 },
  'desk-family':         { tier: 'easy', family: 'desk', macs: 2, displays: 2, nas: 2, strip: 8 },
  'desk-overload':       { tier: 'easy', family: 'desk', macs: 2, displays: 3, nas: 2, strip: 8 },

  // ---- middle: maker labs (arduino / 3D printer / line tracer) -------------
  'lab-maker-bench': {
    tier: 'middle', family: 'lab',
    wall: ['switch24', 'patch24', 'pdu8'],
    line: [{ bench: ['miniPc', 'arduino'] }, 'printer3d'],
  },
  'lab-robotics-101': {
    tier: 'middle', family: 'lab',
    wall: ['switch24', 'patch24', 'pdu8'],
    line: [{ bench: ['miniPc', 'linebot', 'linebot'] }, 'printer3d'],
  },
  'lab-arduino-row': {
    tier: 'middle', family: 'lab',
    wall: ['switch24', 'patch24', 'pdu8'],
    line: [{ bench: ['miniPc', 'arduino', 'arduino', 'arduino'] }, 'printer3d'],
  },
  'lab-print-farm': {
    tier: 'middle', family: 'lab',
    wall: ['switch24', 'patch24', 'pdu12'],
    line: [{ bench: ['miniPc'] }, 'printer3d', 'printer3d', 'printer3d'],
  },
  'lab-line-derby': {
    tier: 'middle', family: 'lab',
    wall: ['switch24', 'patch24', 'pdu12'],
    line: [{ bench: ['miniPc', 'linebot', 'linebot', 'linebot'] }, 'printer3d'],
  },
  'lab-classroom': {
    tier: 'middle', family: 'lab',
    wall: ['switch24', 'patch24', 'pdu12'],
    line: [{ bench: ['miniPc', 'consoleLcd', 'arduino', 'arduino'] }, 'printer3d', 'linebot'],
  },
  'lab-club-room': {
    tier: 'middle', family: 'lab',
    wall: ['switch24', 'patch24', 'patch24', 'pdu12'],
    line: [{ bench: ['miniPc', 'arduino', 'linebot'] }, 'printer3d', 'printer3d'],
  },
  'lab-hackathon': {
    tier: 'middle', family: 'lab',
    wall: ['switch24', 'patch24', 'patch24', 'pdu12'],
    line: [{ bench: ['miniPc', 'miniPc', 'arduino', 'arduino'] }, 'printer3d', 'linebot'],
  },
  'lab-open-day': {
    tier: 'middle', family: 'lab',
    wall: ['switch24', 'patch24', 'patch24', 'pdu12'],
    line: [{ bench: ['miniPc', 'consoleLcd', 'linebot', 'arduino'] }, 'printer3d', 'printer3d'],
  },
  'lab-deadline': {
    tier: 'middle', family: 'lab',
    wall: ['switch24', 'switch24', 'patch24', 'patch24', 'pdu12'],
    line: [{ bench: ['miniPc', 'miniPc', 'arduino', 'arduino', 'linebot'] }, 'printer3d', 'printer3d'],
  },

  // ---- hard: pi farms / robot cells / miners --------------------------------
  'lab-pi-farm': {
    tier: 'hard', family: 'lab',
    wall: ['switch24', 'switch24', 'pdu12'],
    line: [{ bench: ['pi_cluster', 'pi_cluster', 'pi_cluster'] }],
  },
  'lab-pi-closet': {
    tier: 'hard', family: 'lab',
    line: [{ rack: ['switch24', 'patch24', 'pdu12'] }, { bench: ['pi_cluster', 'pi_cluster', 'pi_cluster', 'pi_cluster'] }],
  },
  'lab-mining-corner': {
    tier: 'hard', family: 'lab',
    line: [{ rack: ['switch24', 'patch24', 'pdu12'] }, 'miner', 'miner', 'miner'],
  },
  'lab-robot-cell': {
    tier: 'hard', family: 'lab',
    line: [{ rack: ['switch24f', 'patch24', 'server1', 'pdu12'] }, 'robot_arm', 'robot_arm', { bench: ['miniPc', 'consoleLcd'] }],
  },
  'lab-assembly': {
    tier: 'hard', family: 'lab',
    wall: ['switch24', 'patch24', 'pdu12'],
    line: ['robot_arm', 'robot_arm', 'robot_arm', { bench: ['miniPc', 'consoleLcd'] }],
  },
  'lab-hash-basement': {
    tier: 'hard', family: 'lab',
    line: [{ rack: ['switch24', 'patch24', 'pdu12', 'pdu12'] }, 'miner', 'miner', 'miner', 'miner'],
  },
  'lab-pi-wall': {
    tier: 'hard', family: 'lab',
    wall: ['switch24', 'switch24', 'patch24', 'pdu12'],
    line: [{ bench: ['pi_cluster', 'pi_cluster', 'pi_cluster'] }, { bench: ['pi_cluster', 'pi_cluster'] }],
  },
  'lab-automation-bay': {
    tier: 'hard', family: 'lab',
    line: [{ rack: ['switch24f', 'patch24', 'server1', 'server1', 'pdu12'] }, 'robot_arm', 'miner', 'printer3d', { bench: ['miniPc', 'consoleLcd'] }],
  },
  'lab-night-farm': {
    tier: 'hard', family: 'lab',
    line: [{ rack: ['switch24', 'patch24', 'patch24', 'pdu12'] }, 'miner', 'miner', 'miner', { bench: ['pi_cluster', 'pi_cluster'] }],
  },
  'lab-everything-rig': {
    tier: 'hard', family: 'lab',
    line: [{ rack: ['switch24f', 'patch24', 'patch24', 'server2', 'pdu12'] }, 'robot_arm', 'miner', 'printer3d', { bench: ['pi_cluster', 'miniPc'] }],
  },

  // ---- insane: microscopes / humanoids / amps --------------------------------
  'lab-beam-time': {
    tier: 'insane', family: 'lab',
    line: [{ rack: ['switch24s', 'switch24s', 'patch24', 'pdu12'] }, 'microscope', { bench: ['miniPc', 'consoleLcd', 'amp'] }],
  },
  'lab-cleanroom': {
    tier: 'insane', family: 'lab',
    line: [{ rack: ['switch24s', 'switch24s', 'patch24', 'server2', 'pdu12'] }, 'microscope', 'microscope', { bench: ['consoleLcd', 'miniPc'] }],
  },
  'lab-android-ward': {
    tier: 'insane', family: 'lab',
    line: [{ rack: ['switchCore', 'patch24', 'patch24', 'pdu12'] }, 'humanoid', 'humanoid', 'humanoid', { bench: ['miniPc', 'amp'] }],
  },
  'lab-tube-warmth': {
    tier: 'insane', family: 'lab',
    line: [{ rack: ['switch24s', 'switch24s', 'patch24', 'pdu12'] }, 'humanoid', { bench: ['amp', 'amp', 'amp', 'miniPc', 'consoleLcd'] }],
  },
  'lab-voltage-vacuum': {
    tier: 'insane', family: 'lab',
    line: [{ rack: ['switch24s', 'switch24s', 'patch24', 'patch24', 'pdu12'] }, 'microscope', 'humanoid', { bench: ['amp', 'miniPc'] }],
  },
  'lab-analysis-wing': {
    tier: 'insane', family: 'lab',
    line: [{ rack: ['switchCore', 'switch24s', 'patch24', 'patch24', 'pdu12'] }, 'microscope', 'microscope', { bench: ['miniPc', 'consoleLcd', 'amp'] }],
  },
  'lab-robot-choir': {
    tier: 'insane', family: 'lab',
    line: [{ rack: ['switchCore', 'switch24s', 'patch24', 'patch24', 'pdu12'] }, 'humanoid', 'humanoid', 'humanoid', { bench: ['amp', 'amp', 'miniPc'] }],
  },
  'lab-electron-alley': {
    tier: 'insane', family: 'lab',
    line: [{ rack: ['switch24s', 'switch24s', 'patch24', 'patch24', 'server2', 'pdu12'] }, 'microscope', 'microscope', 'humanoid', { bench: ['miniPc', 'consoleLcd'] }],
  },
  'lab-full-audit': {
    tier: 'insane', family: 'lab',
    line: [{ rack: ['switchCore', 'switch24s', 'patch24', 'patch24', 'server2', 'pdu12'] }, 'microscope', 'humanoid', 'humanoid', { bench: ['amp', 'miniPc', 'consoleLcd'] }],
  },
  'lab-symposium': {
    tier: 'insane', family: 'lab',
    line: [{ rack: ['switchCore', 'switch24s', 'switch24s', 'patch24', 'patch24', 'pdu12'] }, 'microscope', 'microscope', 'humanoid', { bench: ['amp', 'amp', 'miniPc', 'consoleLcd'] }],
  },

  // ---- what the: EV / quantum / supercomputer / server rooms ------------------
  'wt-charging-bay': {
    tier: 'the_f', family: 'lab',
    line: [{ rack: ['switch24f', 'patch24', 'patch24', 'server1', 'server1', 'pdu12'] }, 'ev_car', 'ev_car', { bench: ['miniPc'] }],
  },
  'wt-twin-garage': {
    tier: 'the_f', family: 'lab',
    line: [{ rack: ['switch24f', 'patch24', 'patch24', 'server1', 'server1', 'pdu12', 'pdu8'] }, 'ev_car', 'ev_car', { bench: ['miniPc', 'consoleLcd'] }],
  },
  'wt-cryo-lab': {
    tier: 'the_f', family: 'lab',
    line: [{ rack: ['switchCore', 'switch24s', 'patch24', 'patch24', 'pdu12'] }, 'quantum', 'quantum', { bench: ['miniPc', 'consoleLcd'] }],
  },
  'wt-server-alpha': {
    tier: 'the_f', family: 'lab', tray: true,
    line: [{ rack: WALL_RACKS.WA }, { rack: WALL_RACKS.WB }, { bench: ['miniPc'] }],
  },
  'wt-forecast-wing': {
    tier: 'the_f', family: 'lab',
    line: [{ rack: WALL_RACKS.WE }, 'supercomputer', { bench: ['miniPc', 'consoleLcd'] }],
  },
  'wt-qubit-farm': {
    tier: 'the_f', family: 'lab',
    line: [{ rack: WALL_RACKS.WB }, 'quantum', 'quantum', 'supercomputer', { bench: ['miniPc', 'consoleLcd'] }],
  },
  'wt-petaflop-alley': {
    tier: 'the_f', family: 'lab', tray: true,
    line: [{ rack: WALL_RACKS.WE }, 'supercomputer', 'supercomputer', { rack: WALL_RACKS.WD }, { bench: ['miniPc'] }],
  },
  'wt-grid-control': {
    tier: 'the_f', family: 'lab', tray: true,
    line: [{ rack: WALL_RACKS.WA }, 'ev_car', 'supercomputer', { rack: WALL_RACKS.WB }, { bench: ['miniPc', 'consoleLcd'] }],
  },
  'wt-machine-room': {
    tier: 'the_f', family: 'lab', tray: true,
    line: [{ rack: WALL_RACKS.WA }, { rack: WALL_RACKS.WE }, 'supercomputer', 'quantum', { rack: WALL_RACKS.WC }, { bench: ['miniPc', 'consoleLcd'] }],
  },
  'wt-actual': {
    tier: 'the_f', family: 'lab', tray: true,
    line: [{ rack: WALL_RACKS.WA }, { rack: WALL_RACKS.WB }, 'supercomputer', 'quantum', { rack: WALL_RACKS.WC }, 'ev_car', { rack: WALL_RACKS.WE }],
  },
};

// ---------------------------------------------------------------------------
// Shared helpers
// ---------------------------------------------------------------------------

/** @returns {import('../engine/device.js').Device} */
function nextDevice(scene, kind, x, y, w, h, rnd, label = '') {
  const i = scene.devices.length;
  const code = CODES[i % 26] + (i >= 26 ? String(Math.floor(i / 26)) : '');
  const d = createDevice({
    id: `d${i + 1}`, kind,
    x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h),
    seed: Math.floor(rnd() * 1e9),
    code, label,
  });
  scene.devices.push(d);
  return d;
}

/**
 * Generic port field packer: lays out port groups left→right in `rows` rows
 * around a vertical center `y` (defaults to device middle). Column-major fill
 * mirrors real switch numbering. `angle` sets the cable exit direction
 * (default PI/2 = downward; -PI/2 for top-mounted flanges).
 * @param {import('../engine/device.js').Device} d
 * @param {Array<{type: string, count: number}>} groups
 * @param {{rows?: number, x0?: number, x1?: number, y?: number, angle?: number, minColumnWidth?: number, rowSpacing?: number}} [opts]
 */
function packPorts(d, groups, { rows = 2, x0 = 96, x1 = d.w - 16, y, angle, minColumnWidth = 26, rowSpacing = 24 } = {}) {
  const metas = [];
  let needed = 0;
  for (const g of groups) {
    if (!g.count) continue;
    const cw = Math.max(CONNECTORS[g.type].port.w + 13, minColumnWidth);
    const cols = Math.ceil(g.count / rows);
    metas.push({ ...g, cols, cw });
    needed += cols * cw + 16;
  }
  if (!metas.length) return;
  needed -= 16;
  const avail = Math.max(40, x1 - x0);
  const s = needed > avail ? avail / needed : 1;
  const rowGap = Math.min(rowSpacing, (d.h - 14) / rows);
  const cy = y ?? d.h / 2;
  let cx = x0 + Math.max(0, (avail - needed * s) / 2);
  for (const m of metas) {
    for (let i = 0; i < m.count; i++) {
      const col = Math.floor(i / rows), row = i % rows;
      const px = cx + (col * m.cw + m.cw / 2) * s;
      const py = cy + (row - (rows - 1) / 2) * rowGap;
      addPort(d, m.type, px, py, angle != null ? { angle } : undefined);
    }
    cx += (m.cols * m.cw + 16) * s;
  }
}

/** @param {Record<string, number>} spec */
function groupsOf(spec) {
  return Object.entries(spec).map(([type, count]) => ({ type, count }));
}

/** Kind-aware port layout for one device. */
function layoutPorts(d, portSpec, minColumnWidth, portLayout) {
  const groups = groupsOf(portSpec);
  if (portLayout) packPorts(d, groups, portLayout);
  else switch (d.kind) {
    case 'mac_mini':
      packPorts(d, groups, { rows: 1, x0: 12, x1: d.w - 12, y: d.h - 18, minColumnWidth });
      addLed(d, 14, 14, '#e6a13c', 'solid');
      break;
    case 'display':
      packPorts(d, groups, { rows: 1, x0: 30, x1: d.w - 30, y: d.h - 62, minColumnWidth });
      addLed(d, d.w - 20, d.h - 62, '#3ecf8e', 'solid');
      break;
    case 'nas':
      if (d.h > d.w) {
        packPorts(d, groups, { rows: 1, x0: 10, x1: d.w - 10, y: d.h - 16 });
        addLed(d, d.w - 16, 14, '#3ecf8e', 'blink');
        addLed(d, d.w - 26, 14, '#e6a13c', 'flicker');
      } else {
        packPorts(d, groups, { rows: 2, x0: d.w * 0.55, x1: d.w - 16 });
        addLed(d, 100, 14, '#3ecf8e', 'blink');
      }
      break;
    case 'switch':
      packPorts(d, groups, { rows: d.h >= 100 ? 4 : 2, x0: 96, x1: d.w - 16 });
      addLed(d, 16, 14, '#3ecf8e', 'solid');
      addLed(d, 26, 14, '#e6a13c', 'flicker');
      break;
    case 'patch_panel':
      packPorts(d, groups, { rows: 2, x0: 64, x1: d.w - 16 });
      break;
    case 'server_1u':
      packPorts(d, groups, { rows: 1, x0: d.w * 0.48, x1: d.w - 16 });
      addLed(d, 16, d.h / 2, '#3ecf8e', 'solid');
      addLed(d, 28, d.h / 2, '#e6a13c', 'flicker');
      break;
    case 'server_2u':
      packPorts(d, groups, { rows: 2, x0: d.w * 0.5, x1: d.w - 16 });
      addLed(d, 16, 16, '#3ecf8e', 'solid');
      addLed(d, 28, 16, '#e6a13c', 'flicker');
      addLed(d, 40, 16, '#e5484d', 'blink');
      break;
    case 'pdu':
      packPorts(d, groups, { rows: 1, x0: d.w > 400 ? 80 : 16, x1: d.w - 16 });
      addLed(d, d.w > 400 ? 16 : 8, d.h / 2, '#e5484d', 'solid');
      break;
    // ---- gadgets & machines -------------------------------------------------
    // Every machine has an explicit I/O panel painted by drawDevice; port rows
    // sit INSIDE it so sockets + their printed labels never bleed off the body.
    case 'arduino':
      packPorts(d, groups, { rows: 1, x0: 8, x1: d.w - 8, y: d.h - 14 });
      addLed(d, d.w - 12, 10, '#3ecf8e', 'blink');
      break;
    case 'linebot':
      packPorts(d, groups, { rows: 1, x0: d.w * 0.35, x1: d.w - 10, y: d.h - 40 });
      addLed(d, 22, d.h - 52, '#e5484d', 'flicker');
      break;
    case 'printer3d':
      // control box: (6, h-40 .. h)
      packPorts(d, groups, { rows: 1, x0: 12, x1: d.w * 0.58, y: d.h - 20 });
      addLed(d, d.w * 0.68, d.h - 30, '#3ecf8e', 'solid');
      break;
    case 'pi_cluster':
      // base I/O plate: (4, h-56 .. h)
      packPorts(d, groups, { rows: 2, x0: 10, x1: d.w - 10, y: d.h - 32 });
      addLed(d, d.w - 18, 26, '#3ecf8e', 'blink');
      addLed(d, d.w - 18, 66, '#3ecf8e', 'flicker');
      addLed(d, d.w - 18, 106, '#e6a13c', 'blink');
      break;
    case 'robot_arm':
      // pedestal: (w*0.2, h-40 .. h)
      packPorts(d, groups, { rows: 1, x0: d.w * 0.24, x1: d.w * 0.76, y: d.h - 20 });
      addLed(d, d.w * 0.78, d.h - 30, '#e6a13c', 'blink');
      break;
    case 'miner':
      packPorts(d, groups, { rows: 1, x0: d.w * 0.36, x1: d.w - 12, y: d.h - 20 });
      addLed(d, d.w - 18, 14, '#3ecf8e', 'flicker');
      addLed(d, d.w - 30, 14, '#e5484d', 'blink');
      break;
    case 'microscope':
      // chamber I/O recess: (w*0.42, h-66 .. h-16)
      packPorts(d, groups, { rows: 2, x0: d.w * 0.45, x1: d.w - 16, y: d.h - 42 });
      addLed(d, d.w * 0.24, d.h - 40, '#39b6e6', 'solid');
      break;
    case 'humanoid':
      // charging dock: (8, h-34 .. h)
      packPorts(d, groups, { rows: 1, x0: 32, x1: d.w - 32, y: d.h - 19 });
      addLed(d, d.w / 2, 36, '#39b6e6', 'blink');
      break;
    case 'amp':
      packPorts(d, groups, { rows: 1, x0: d.w * 0.52, x1: d.w - 14, y: d.h - 20 });
      addLed(d, 20, d.h - 20, '#e5484d', 'solid');
      break;
    case 'ev_car':
      // Cables plug into the underbody skid plate between the wheels.
      packPorts(d, groups, { rows: 1, x0: d.w * 0.34, x1: d.w * 0.66, y: d.h - 30 });
      addLed(d, d.w * 0.69, d.h - 30, '#3ecf8e', 'blink');
      break;
    case 'quantum':
      // Cryostat lines feed into the top service flange from above.
      packPorts(d, groups, { rows: 2, x0: 40, x1: d.w - 40, y: 52, angle: -Math.PI / 2 });
      addLed(d, d.w / 2, 24, '#39b6e6', 'blink');
      break;
    case 'supercomputer':
      packPorts(d, groups, { rows: 2, x0: 30, x1: d.w - 30, y: d.h - 30 });
      addLed(d, 24, 22, '#3ecf8e', 'flicker');
      addLed(d, 38, 22, '#e6a13c', 'blink');
      break;
  }
  const roles = ROLE_TABLE[d.kind];
  if (roles) {
    for (const p of d.ports) p.role = roles[p.type] ?? null;
  }
}

/** Height of a rack frame containing `specs`. */
function rackHeight(specs) {
  let h = 46 + 30;
  for (const s of specs) h += s.u * U + 8;
  return h;
}

/**
 * Build one rack: frame device + stacked unit devices.
 * @returns {import('../engine/device.js').Device} the frame
 */
function stackRack(scene, rnd, x, topY, unitW, unitKeys, label) {
  const specs = unitKeys.map((k) => UNITS[k]);
  const frame = nextDevice(scene, 'rack_frame', x, topY, unitW + 76, rackHeight(specs), rnd, label);
  let y = topY + 46;
  for (const spec of specs) {
    const h = spec.u * U;
    const d = nextDevice(scene, spec.kind, x + 38, y, unitW, h, rnd, spec.label);
    layoutPorts(d, spec.ports, undefined, spec.portLayout);
    y += h + 8;
  }
  return frame;
}

// ---------------------------------------------------------------------------
// Family builders
// ---------------------------------------------------------------------------

function buildDesk(t, rnd, scene) {
  const items = [];
  for (let i = 0; i < t.macs; i++) items.push('mac_mini');
  for (let i = 0; i < t.displays; i++) items.push('display');
  for (let i = 0; i < t.nas; i++) items.push('nas');
  shuffle(items, rnd);

  const sizes = t.compact ? { ...DESK_SIZES, display: [260, 182] } : DESK_SIZES;
  const gap = t.compact ? 24 : 60;
  const totalW = items.reduce((s, k) => s + sizes[k][0], 0) + (items.length - 1) * gap;
  const w = Math.max(1500, totalW + 720);
  const h = 1060;
  scene.world = { w, h, floorY: h - 60 };

  const deskY = Math.round(h * 0.62);
  const deskX1 = 170, deskX2 = w - 170;
  scene.decor.push({ kind: 'desk', x: deskX1, y: deskY, w: deskX2 - deskX1, legH: scene.world.floorY - deskY });
  scene.surfaces.push({ x1: deskX1, x2: deskX2, y: deskY });

  let x = (w - totalW) / 2;
  for (const kind of items) {
    const [dw, dh] = sizes[kind];
    const d = nextDevice(scene, kind, x, deskY - dh, dw, dh, rnd, DESK_LABELS[kind]);
    layoutPorts(d, t.introPorts ?? DESK_PORTS[kind], t.introPorts ? 82 : undefined);
    x += dw + gap + Math.floor(rnd() * 16);
  }

  const spW = 70 + t.strip * 34;
  const sp = nextDevice(
    scene, 'pdu',
    w / 2 - spW / 2 + (rnd() - 0.5) * 220,
    scene.world.floorY - 40, spW, 36, rnd, 'POWER STRIP',
  );
  layoutPorts(sp, { power: t.strip });
}

const LAB_GAP = 96;
const BENCH_H = 280;   // bench surface height above the floor
const WALL_UNIT_W = 460;
const WALL_Y = 170;

/**
 * Bottom-aligned lineup of racks / benches / floor machines with an optional
 * wall-mounted row of network gear.
 */
function buildLab(t, rnd, scene) {
  const unitW = t.compact ? 424 : 520;
  const frameW = unitW + 76;
  const gap = t.closeEquipment ? 14 : t.compact ? 42 : LAB_GAP;
  const benchH = t.compact ? 234 : BENCH_H;
  const benchGap = t.closeEquipment ? 16 : t.compact ? 22 : 46;
  const benchInset = t.closeEquipment ? 16 : 32;

  // resolve elements
  const elems = (t.line || []).map((e) => {
    if (typeof e === 'string') {
      const g = GADGETS[e];
      return { type: 'floor', key: e, w: g.w, h: g.h };
    }
    if (e.rack) {
      const specs = e.rack.map((k) => UNITS[k]);
      return { type: 'rack', units: e.rack, w: frameW, h: rackHeight(specs) };
    }
    const items = e.bench.map((k) => GADGETS[k]);
    const w = items.reduce((s, g) => s + g.w, 0) + (items.length - 1) * benchGap + 2 * benchInset;
    const h = benchH + Math.max(...items.map((g) => g.h));
    return { type: 'bench', items: e.bench, w, h };
  });

  const lineW = elems.reduce((s, e) => s + e.w, 0) + (elems.length - 1) * gap;
  const wall = t.wall || [];
  const wallW = wall.length ? wall.length * (WALL_UNIT_W + 40) - 40 : 0;
  const w = Math.max(lineW, wallW) + 680;
  const contentTop = WALL_Y + (wall.length ? 64 + 130 : 60);
  const maxElemH = Math.max(...elems.map((e) => e.h), 400);
  const h = Math.max(1080, contentTop + maxElemH + 130);
  scene.world = { w, h, floorY: h - 60 };
  const floorY = scene.world.floorY;

  if (t.tray) {
    scene.decor.push({ kind: 'tray', x1: 120, x2: w - 120, y: WALL_Y - 44 });
    scene.surfaces.push({ x1: 120, x2: w - 120, y: WALL_Y - 44 });
  }

  // wall-mounted gear row, centered
  if (wall.length) {
    let wx = (w - wallW) / 2;
    const wallY = t.compact ? floorY - maxElemH - 100 : WALL_Y;
    for (const key of wall) {
      const spec = UNITS[key];
      const wh = spec.u * U;
      const d = nextDevice(scene, spec.kind, wx, wallY, WALL_UNIT_W, wh, rnd, spec.label);
      layoutPorts(d, spec.ports, undefined, spec.portLayout);
      wx += WALL_UNIT_W + 40;
    }
  }

  // floor lineup
  let x = (w - lineW) / 2;
  let rackNo = 0;
  for (const e of elems) {
    if (e.type === 'rack') {
      rackNo++;
      stackRack(scene, rnd, x, floorY - e.h, unitW, e.units, `RACK ${String(rackNo).padStart(2, '0')}`);
    } else if (e.type === 'floor') {
      const g = GADGETS[e.key];
      const d = nextDevice(scene, g.kind, x, floorY - g.h, g.w, g.h, rnd, g.label);
      layoutPorts(d, g.ports, undefined, g.portLayout);
    } else {
      // bench: table decor + surface + gadgets on top
      const benchY = floorY - benchH;
      scene.decor.push({ kind: 'desk', x, y: benchY, w: e.w, legH: benchH });
      scene.surfaces.push({ x1: x, x2: x + e.w, y: benchY });
      let ix = x + benchInset;
      for (const key of e.items) {
        const g = GADGETS[key];
        const d = nextDevice(scene, g.kind, ix, benchY - g.h, g.w, g.h, rnd, g.label);
        layoutPorts(d, g.ports, undefined, g.portLayout);
        ix += g.w + benchGap;
      }
    }
    x += e.w + gap;
  }
  if (t.benchPower) {
    const g = GADGETS.coursePower;
    const strip = nextDevice(scene, g.kind, (w - g.w) / 2, floorY - g.h, g.w, g.h, rnd, g.label);
    layoutPorts(strip, g.ports, undefined, g.portLayout);
  }
}

const BUILDERS = {
  desk: buildDesk,
  lab: buildLab,
};

/**
 * Deterministically build a scene from a template id.
 * @param {string} templateId
 * @param {() => number} rnd seeded mulberry32
 * @returns {Scene}
 */
export function buildScene(templateId, rnd) {
  const t = TEMPLATES[templateId];
  if (!t) throw new Error(`Unknown scene template: ${templateId}`);
  /** @type {Scene} */
  const scene = {
    world: { w: 1, h: 1, floorY: 1 },
    devices: [], allPorts: [], surfaces: [], decor: [],
    staging: null,
    tier: t.tier,
  };
  BUILDERS[t.family](t, rnd, scene);
  for (const d of scene.devices) scene.allPorts.push(...d.ports);
  if (!scene.staging) {
    scene.staging = { x: 100, y: scene.world.floorY, w: scene.world.w - 200 };
  }
  return scene;
}
