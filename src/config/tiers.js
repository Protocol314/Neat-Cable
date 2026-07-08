/**
 * Tier parameters (Technical Whitepaper §4.4) — the content scale knobs the
 * deterministic generator reads. Connector sets are cumulative per tier.
 *
 * @typedef {'easy'|'middle'|'hard'|'insane'|'the_f'} Tier
 *
 * @typedef {Object} TierParams
 * @property {string} label            English display label
 * @property {import('./connectors.js').ConnectorType[]} connectorSet
 * @property {number} particleMax      per-cable particle clamp (perf guard)
 * @property {number} messiness        0..1 tangle intensity for Cleaning mode
 * @property {boolean} minimap         always show the minimap on this tier
 */

/** @type {Tier[]} */
export const TIER_ORDER = ['easy', 'middle', 'hard', 'insane', 'the_f'];

/** A tier unlocks after this many cleared levels in the previous tier. */
export const UNLOCK_THRESHOLD = 6;

/** @type {Record<Tier, TierParams>} */
export const TIER_PARAMS = {
  easy: {
    label: 'Easy',
    connectorSet: ['power', 'hdmi', 'usb_c', 'displayport'],
    particleMax: 24,
    messiness: 0.35,
    minimap: false,
  },
  middle: {
    label: 'Middle',
    connectorSet: ['power', 'hdmi', 'usb_c', 'displayport', 'rj45', 'usb_a'],
    particleMax: 22,
    messiness: 0.55,
    minimap: false,
  },
  hard: {
    label: 'Hard',
    connectorSet: ['power', 'hdmi', 'usb_c', 'displayport', 'rj45', 'usb_a', 'fiber_lc'],
    particleMax: 20,
    messiness: 0.75,
    minimap: true,
  },
  insane: {
    label: 'Insane',
    connectorSet: ['power', 'hdmi', 'usb_c', 'displayport', 'rj45', 'usb_a', 'fiber_lc', 'sfp_dac'],
    particleMax: 16,
    messiness: 0.72,
    minimap: true,
  },
  the_f: {
    label: 'What The',
    connectorSet: ['power', 'hdmi', 'usb_c', 'displayport', 'rj45', 'usb_a', 'fiber_lc', 'sfp_dac'],
    particleMax: 12,
    messiness: 0.8,
    minimap: true,
  },
};

/**
 * @param {Tier} tier
 * @returns {Tier|null} the tier that gates this one (null for the first)
 */
export function previousTier(tier) {
  const i = TIER_ORDER.indexOf(tier);
  return i > 0 ? TIER_ORDER[i - 1] : null;
}
