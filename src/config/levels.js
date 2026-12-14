/**
 * Deterministic archive and campaign LevelSpecs.
 * Every stage is generated deterministically from these rows by
 * gen/levelGen.js.
 *
 * Difficulty distribution (per design direction):
 *   EASY 1–10 cables · MIDDLE 11–20 · HARD 21–30 · INSANE 31–40 ·
 *   WHAT THE 41–100 (4× 41–50, 2× 51–60, 2× 61–70, 1× 88, 1× 100).
 *
 * IDs, seeds, templates, and titles are unique. Cable counts are unique
 * within the archive only, since campaign lessons may revisit a count.
 *
 * @typedef {Object} LevelSpec
 * @property {string} id               e.g. 'hard-07'
 * @property {import('./tiers.js').Tier} tier
 * @property {number} index            archive tier position or course order
 * @property {string} title            English display title
 * @property {number} seed             deterministic RNG seed
 * @property {string} sceneTemplateId  gen/sceneTemplates.js template key
 * @property {number} cableCount
 * @property {'connect'|'match-labels'|'free-port'} [intro] the skill taught by this stage
 * @property {number} [recordRevision] record bucket for a materially changed stage
 * @property {'desk'|'maker'|'rack'|'research'} [courseGroup] campaign section
 * @property {string} [courseHint] guidance for the mechanic introduced by this course
 * @property {0|2|3} [scrambleCycle] length of the authored swap, or zero for no closed cycle
 * @property {string[][]} [chains] open port chains in solution order (Cleaning)
 * @property {{closed:string, spares:[string,string]}} [outage] replacement sockets on the same device
 * @property {Record<string, number>} [looseEndOffsets] horizontal world offsets for loose Cleaning ends, by target port label
 */

/** @type {LevelSpec[]} */
export const LEVELS = [
  // ---- EASY: desk scenes (1–10 cables) -------------------------------------
  { id: 'easy-01', tier: 'easy', index: 1, title: 'First Boot', seed: 11213, sceneTemplateId: 'desk-solo', cableCount: 1, intro: 'connect' },
  { id: 'easy-02', tier: 'easy', index: 2, title: 'Match the Labels', seed: 11987, sceneTemplateId: 'desk-basic', cableCount: 2, intro: 'match-labels', recordRevision: 2 },
  { id: 'easy-03', tier: 'easy', index: 3, title: 'Free the Port', seed: 12721, sceneTemplateId: 'desk-single-display', cableCount: 3, intro: 'free-port', recordRevision: 2 },
  { id: 'easy-04', tier: 'easy', index: 4, title: 'Home Office', seed: 13457, sceneTemplateId: 'desk-office', cableCount: 4 },
  { id: 'easy-05', tier: 'easy', index: 5, title: 'Dual Display', seed: 14197, sceneTemplateId: 'desk-dual-display', cableCount: 5 },
  { id: 'easy-06', tier: 'easy', index: 6, title: 'NAS Corner', seed: 14929, sceneTemplateId: 'desk-nas', cableCount: 6 },
  { id: 'easy-07', tier: 'easy', index: 7, title: 'Creator Desk', seed: 15683, sceneTemplateId: 'desk-creator', cableCount: 7 },
  { id: 'easy-08', tier: 'easy', index: 8, title: 'Streamer Rig', seed: 16411, sceneTemplateId: 'desk-streamer', cableCount: 8 },
  { id: 'easy-09', tier: 'easy', index: 9, title: 'Family Workstation', seed: 17167, sceneTemplateId: 'desk-family', cableCount: 9 },
  { id: 'easy-10', tier: 'easy', index: 10, title: 'Desk Overload', seed: 17903, sceneTemplateId: 'desk-overload', cableCount: 10 },

  // ---- MIDDLE: maker labs (11–20) --------------------------------------------
  { id: 'middle-01', tier: 'middle', index: 1, title: 'Maker Bench', seed: 21601, sceneTemplateId: 'lab-maker-bench', cableCount: 11 },
  { id: 'middle-02', tier: 'middle', index: 2, title: 'Robotics 101', seed: 21851, sceneTemplateId: 'lab-robotics-101', cableCount: 12 },
  { id: 'middle-03', tier: 'middle', index: 3, title: 'Arduino Row', seed: 22679, sceneTemplateId: 'lab-arduino-row', cableCount: 13 },
  { id: 'middle-04', tier: 'middle', index: 4, title: 'Print Farm', seed: 23531, sceneTemplateId: 'lab-print-farm', cableCount: 14 },
  { id: 'middle-05', tier: 'middle', index: 5, title: 'Line Trace Derby', seed: 24371, sceneTemplateId: 'lab-line-derby', cableCount: 15 },
  { id: 'middle-06', tier: 'middle', index: 6, title: 'Classroom Lab', seed: 25219, sceneTemplateId: 'lab-classroom', cableCount: 16 },
  { id: 'middle-07', tier: 'middle', index: 7, title: 'After-School Club', seed: 26041, sceneTemplateId: 'lab-club-room', cableCount: 17 },
  { id: 'middle-08', tier: 'middle', index: 8, title: 'Hackathon Night', seed: 26881, sceneTemplateId: 'lab-hackathon', cableCount: 18 },
  { id: 'middle-09', tier: 'middle', index: 9, title: 'Open Lab Day', seed: 27733, sceneTemplateId: 'lab-open-day', cableCount: 19 },
  { id: 'middle-10', tier: 'middle', index: 10, title: 'Semester Deadline', seed: 28571, sceneTemplateId: 'lab-deadline', cableCount: 20 },

  // ---- HARD: pi farms, robot cells, miners (21–30) -----------------------------
  { id: 'hard-01', tier: 'hard', index: 1, title: 'Pi Farm', seed: 31601, sceneTemplateId: 'lab-pi-farm', cableCount: 21 },
  { id: 'hard-02', tier: 'hard', index: 2, title: 'Pi Stack Closet', seed: 32009, sceneTemplateId: 'lab-pi-closet', cableCount: 22 },
  { id: 'hard-03', tier: 'hard', index: 3, title: 'Mining Corner', seed: 32869, sceneTemplateId: 'lab-mining-corner', cableCount: 23 },
  { id: 'hard-04', tier: 'hard', index: 4, title: 'Robot Cell', seed: 33721, sceneTemplateId: 'lab-robot-cell', cableCount: 24 },
  { id: 'hard-05', tier: 'hard', index: 5, title: 'Assembly Line', seed: 34583, sceneTemplateId: 'lab-assembly', cableCount: 25 },
  { id: 'hard-06', tier: 'hard', index: 6, title: 'Hash Basement', seed: 35437, sceneTemplateId: 'lab-hash-basement', cableCount: 26 },
  { id: 'hard-07', tier: 'hard', index: 7, title: 'Pi Cluster Wall', seed: 36293, sceneTemplateId: 'lab-pi-wall', cableCount: 27 },
  { id: 'hard-08', tier: 'hard', index: 8, title: 'Automation Bay', seed: 37139, sceneTemplateId: 'lab-automation-bay', cableCount: 28 },
  { id: 'hard-09', tier: 'hard', index: 9, title: 'Night Shift Farm', seed: 38011, sceneTemplateId: 'lab-night-farm', cableCount: 29 },
  { id: 'hard-10', tier: 'hard', index: 10, title: 'The Everything Rig', seed: 38873, sceneTemplateId: 'lab-everything-rig', cableCount: 30 },

  // ---- INSANE: microscopes, humanoids, tube amps (31–40) -------------------------
  { id: 'insane-01', tier: 'insane', index: 1, title: 'Beam Time', seed: 41601, sceneTemplateId: 'lab-beam-time', cableCount: 31 },
  { id: 'insane-02', tier: 'insane', index: 2, title: 'Cleanroom Duo', seed: 41903, sceneTemplateId: 'lab-cleanroom', cableCount: 32 },
  { id: 'insane-03', tier: 'insane', index: 3, title: 'Android Ward', seed: 42743, sceneTemplateId: 'lab-android-ward', cableCount: 33 },
  { id: 'insane-04', tier: 'insane', index: 4, title: 'Tube Warmth', seed: 43591, sceneTemplateId: 'lab-tube-warmth', cableCount: 34 },
  { id: 'insane-05', tier: 'insane', index: 5, title: 'Voltage & Vacuum', seed: 44449, sceneTemplateId: 'lab-voltage-vacuum', cableCount: 35 },
  { id: 'insane-06', tier: 'insane', index: 6, title: 'Analysis Wing', seed: 45307, sceneTemplateId: 'lab-analysis-wing', cableCount: 36 },
  { id: 'insane-07', tier: 'insane', index: 7, title: 'Robot Choir', seed: 46153, sceneTemplateId: 'lab-robot-choir', cableCount: 37 },
  { id: 'insane-08', tier: 'insane', index: 8, title: 'Electron Alley', seed: 47017, sceneTemplateId: 'lab-electron-alley', cableCount: 38 },
  { id: 'insane-09', tier: 'insane', index: 9, title: 'Full Lab Audit', seed: 47869, sceneTemplateId: 'lab-full-audit', cableCount: 39 },
  { id: 'insane-10', tier: 'insane', index: 10, title: 'Insane Symposium', seed: 48731, sceneTemplateId: 'lab-symposium', cableCount: 40 },

  // ---- WHAT THE: EVs, quantum, supercomputers, server rooms ---------------------
  // Distribution: 4× 41–50, 2× 51–60, 2× 61–70, 88, 100.
  { id: 'the_f-01', tier: 'the_f', index: 1, title: 'Charging Bay', seed: 51601, sceneTemplateId: 'wt-charging-bay', cableCount: 41 },
  { id: 'the_f-02', tier: 'the_f', index: 2, title: 'Twin Garage', seed: 51929, sceneTemplateId: 'wt-twin-garage', cableCount: 44 },
  { id: 'the_f-03', tier: 'the_f', index: 3, title: 'Cryo Lab', seed: 52783, sceneTemplateId: 'wt-cryo-lab', cableCount: 47 },
  { id: 'the_f-04', tier: 'the_f', index: 4, title: 'Server Room Alpha', seed: 53639, sceneTemplateId: 'wt-server-alpha', cableCount: 50 },
  { id: 'the_f-05', tier: 'the_f', index: 5, title: 'Forecast Wing', seed: 54499, sceneTemplateId: 'wt-forecast-wing', cableCount: 53 },
  { id: 'the_f-06', tier: 'the_f', index: 6, title: 'Qubit Farm', seed: 55351, sceneTemplateId: 'wt-qubit-farm', cableCount: 58 },
  { id: 'the_f-07', tier: 'the_f', index: 7, title: 'Petaflop Alley', seed: 56209, sceneTemplateId: 'wt-petaflop-alley', cableCount: 63 },
  { id: 'the_f-08', tier: 'the_f', index: 8, title: 'Grid Control', seed: 57073, sceneTemplateId: 'wt-grid-control', cableCount: 68 },
  { id: 'the_f-09', tier: 'the_f', index: 9, title: 'The Machine Room', seed: 57923, sceneTemplateId: 'wt-machine-room', cableCount: 88 },
  { id: 'the_f-10', tier: 'the_f', index: 10, title: 'What The Actual', seed: 58789, sceneTemplateId: 'wt-actual', cableCount: 100 },
];

/** @type {LevelSpec[]} */
const COURSE_ADDITIONS = [
  { id: 'course-13', tier: 'easy', index: 4, title: 'Split Display', seed: 66103, sceneTemplateId: 'course-split-display', cableCount: 3, recordRevision: 2, courseGroup: 'desk', scrambleCycle: 0, courseHint: 'Both displays lead to the mini PC. Match each tag to its port number.' },
  { id: 'course-14', tier: 'easy', index: 5, title: 'Desk Dock', seed: 66221, sceneTemplateId: 'course-desk-dock', cableCount: 4, courseGroup: 'desk', scrambleCycle: 0, courseHint: 'Use the socket shape to tell data and power apart.' },
  { id: 'course-15', tier: 'easy', index: 6, title: 'Desk Handoff', seed: 66301, sceneTemplateId: 'course-desk-handoff', cableCount: 4, courseGroup: 'desk', scrambleCycle: 0, courseHint: 'Trace each cable to the right device before comparing socket labels.' },

  { id: 'course-04', tier: 'middle', index: 7, title: 'Bench Power', seed: 65111, sceneTemplateId: 'course-bench-power', cableCount: 4, courseGroup: 'maker', scrambleCycle: 0, courseHint: 'Power and data plugs have different shapes. Match each end to its port ID.' },
  { id: 'course-05', tier: 'middle', index: 8, title: 'Board Links', seed: 65233, sceneTemplateId: 'course-board-links', cableCount: 5, recordRevision: 2, courseGroup: 'maker', scrambleCycle: 0,
    chains: [['D03', 'D04', 'D05']],
    courseHint: 'Move each plug straight to its free socket for a Clean Chain.' },
  { id: 'course-16', tier: 'middle', index: 9, title: 'Bench Switch', seed: 66403, sceneTemplateId: 'course-bench-switch', cableCount: 6, recordRevision: 2, courseGroup: 'maker', scrambleCycle: 0, looseEndOffsets: { A01: -240, B03: 40 }, courseHint: 'Check the row above the bench for network sockets.' },
  { id: 'course-06', tier: 'middle', index: 10, title: 'Swap the Pair', seed: 65309, sceneTemplateId: 'course-swap-pair', cableCount: 6, courseGroup: 'maker', scrambleCycle: 2, courseHint: 'Two plugs trade places. Unplug one before moving the other.' },
  { id: 'course-17', tier: 'middle', index: 11, title: 'Bench Console', seed: 66509, sceneTemplateId: 'course-bench-console', cableCount: 7, courseGroup: 'maker', scrambleCycle: 2, courseHint: 'Work through the console and bench one device at a time.' },
  { id: 'course-07', tier: 'middle', index: 12, title: 'Maker Handoff', seed: 65413, sceneTemplateId: 'course-maker-handoff', cableCount: 8, recordRevision: 2, courseGroup: 'maker', scrambleCycle: 0,
    chains: [['A01', 'A04', 'A06']],
    courseHint: 'Follow the empty network socket. Move each plug directly for a Clean Chain.' },

  { id: 'course-18', tier: 'hard', index: 13, title: 'Rack Intake', seed: 66601, sceneTemplateId: 'course-rack-intake', cableCount: 8, courseGroup: 'rack', scrambleCycle: 0, courseHint: 'Find the right rack module before reading its individual socket labels.' },
  { id: 'course-08', tier: 'hard', index: 14, title: 'Rack Service', seed: 65521, sceneTemplateId: 'course-rack-service', cableCount: 8, courseGroup: 'rack', scrambleCycle: 2, courseHint: 'Follow the port IDs across the numbered rack modules.' },
  { id: 'course-09', tier: 'hard', index: 15, title: 'Patch and Power', seed: 65617, sceneTemplateId: 'course-patch-power', cableCount: 10, recordRevision: 2, courseGroup: 'rack', scrambleCycle: 0,
    chains: [['B02', 'B03', 'B04', 'B06']],
    courseHint: 'Clear four network sockets in sequence. Start with the empty one.' },
  { id: 'course-19', tier: 'hard', index: 16, title: 'Optical Patch', seed: 66703, sceneTemplateId: 'course-optical-patch', cableCount: 11, recordRevision: 2, courseGroup: 'rack', scrambleCycle: 2, courseHint: 'The optical switch uses both network and fiber sockets. Check the connector shape first.' },
  { id: 'course-20', tier: 'hard', index: 17, title: 'Cross Rack', seed: 66809, sceneTemplateId: 'course-cross-rack', cableCount: 12, recordRevision: 2, courseGroup: 'rack', scrambleCycle: 2,
    outage: { closed: 'C01', spares: ['C02', 'C06'] },
    courseHint: 'C01 is offline. Route its link through C02 or C06.' },
  { id: 'course-10', tier: 'hard', index: 18, title: 'Rack Uplink', seed: 65701, sceneTemplateId: 'course-rack-uplink', cableCount: 14, courseGroup: 'rack', scrambleCycle: 3, courseHint: 'One loose end is enough to free a three-port cycle.' },

  { id: 'course-11', tier: 'insane', index: 19, title: 'Beam Alignment', seed: 65809, sceneTemplateId: 'course-beam-alignment', cableCount: 12, courseGroup: 'research', scrambleCycle: 3, courseHint: 'Trace links between the microscope and its service equipment.' },
  { id: 'course-21', tier: 'insane', index: 20, title: 'Service Console', seed: 66923, sceneTemplateId: 'course-service-console', cableCount: 13, recordRevision: 3, courseGroup: 'research', scrambleCycle: 0,
    chains: [['B05', 'C03', 'C04', 'H03']],
    courseHint: 'Follow the empty network socket across the lab.' },
  { id: 'course-22', tier: 'insane', index: 21, title: 'Fiber Bench', seed: 67003, sceneTemplateId: 'course-fiber-bench', cableCount: 15, courseGroup: 'research', scrambleCycle: 3, courseHint: 'The rack has two kinds of optical equipment. Read the port IDs to confirm the endpoint.' },
  { id: 'course-12', tier: 'insane', index: 22, title: 'Cryostat Control', seed: 65921, sceneTemplateId: 'course-cryostat-control', cableCount: 17, recordRevision: 2, courseGroup: 'research', scrambleCycle: 3, courseHint: 'Follow the cryostat service ports across equipment groups.' },
  { id: 'course-23', tier: 'insane', index: 23, title: 'Twin Instruments', seed: 67111, sceneTemplateId: 'course-twin-instruments', cableCount: 19, recordRevision: 2, courseGroup: 'research', scrambleCycle: 0,
    chains: [['F01', 'F02', 'F04'], ['C07', 'C09', 'C11', 'C12']],
    courseHint: 'Power and fiber each have a chain. Start at either open socket.' },
  { id: 'course-24', tier: 'insane', index: 24, title: 'Cold Start Audit', seed: 67211, sceneTemplateId: 'course-cold-start-audit', cableCount: 20, recordRevision: 2, courseGroup: 'research', scrambleCycle: 3,
    chains: [['B04', 'C02', 'C03', 'C05']],
    courseHint: 'Free one power plug. Move the network plugs directly for a Clean Chain.' },
];

/** The campaign revisits the same three introduction entries as the archive. */
export const COURSE_LEVELS = [...LEVELS.filter((level) => level.intro), ...COURSE_ADDITIONS];

/** Counts remain unique in the archive. Campaign boards can repeat a count. */
function validateManifest() {
  const seen = { id: new Set(), seed: new Set(), tpl: new Set(), count: new Set(), title: new Set() };
  for (const l of [...LEVELS, ...COURSE_ADDITIONS]) {
    if (seen.id.has(l.id)) throw new Error(`levels.js: duplicate id ${l.id}`);
    if (seen.seed.has(l.seed)) throw new Error(`levels.js: duplicate seed ${l.seed}`);
    if (seen.tpl.has(l.sceneTemplateId)) throw new Error(`levels.js: duplicate template ${l.sceneTemplateId}`);
    if (!l.courseGroup && seen.count.has(l.cableCount)) throw new Error(`levels.js: duplicate archive cableCount ${l.cableCount}`);
    if (seen.title.has(l.title)) throw new Error(`levels.js: duplicate title ${l.title}`);
    seen.id.add(l.id); seen.seed.add(l.seed); seen.tpl.add(l.sceneTemplateId);
    seen.count.add(l.cableCount); seen.title.add(l.title);
  }
}
validateManifest();

/**
 * @param {string} id
 * @returns {LevelSpec|undefined}
 */
export function getLevel(id) {
  return LEVELS.find((l) => l.id === id) ?? COURSE_LEVELS.find((l) => l.id === id);
}

/**
 * @param {import('./tiers.js').Tier} tier
 * @returns {LevelSpec[]}
 */
export function levelsForTier(tier) {
  return LEVELS.filter((l) => l.tier === tier);
}

/**
 * The level that follows `id` in manifest order (across tier boundaries).
 * @param {string} id
 * @returns {LevelSpec|null}
 */
export function nextLevel(id) {
  const i = LEVELS.findIndex((l) => l.id === id);
  return i >= 0 && i + 1 < LEVELS.length ? LEVELS[i + 1] : null;
}
