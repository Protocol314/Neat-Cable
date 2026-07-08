/**
 * Play mode metadata.
 * Both modes share the same deterministic topology per LevelSpec; only the
 * initial state differs (gen/mess.js):
 *   - Cleaning (timed): cables hang off the equipment — one end seated,
 *     the other misplugged or dangling. Race the clock.
 *   - Plugging (untimed): brand-new cables coiled on the floor; plug BOTH
 *     ends of every cable. No timer — a zen wiring session.
 *
 * @typedef {'cleaning'|'plugging'} PlayMode
 */

/** @type {Record<string, {id: string, label: string, hint: string, timed: boolean, playable: boolean}>} */
export const MODES = {
  cleaning: {
    id: 'cleaning',
    label: 'Cleaning',
    hint: 'Wires are misplugged or hanging loose. Restore every link — timed.',
    timed: true,
    playable: true,
  },
  plugging: {
    id: 'plugging',
    label: 'Plugging',
    hint: 'Fresh cables on the floor. Plug both ends of every cable — untimed.',
    timed: false,
    playable: true,
  },
  view: {
    id: 'view',
    label: 'View',
    hint: 'Spectate any stage of any tier — look around, don\'t touch.',
    timed: false,
    playable: false,
  },
};

/** @type {PlayMode[]} */
export const MODE_ORDER = ['cleaning', 'plugging'];

/** Level-select mode choices (play modes + spectator). */
export const SELECT_MODES = ['cleaning', 'plugging', 'view'];

/**
 * @param {PlayMode} mode
 * @returns {PlayMode}
 */
export function otherMode(mode) {
  return mode === 'cleaning' ? 'plugging' : 'cleaning';
}
