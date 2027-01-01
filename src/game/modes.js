/**
 * Play mode metadata.
 * Modes share the same deterministic topology per LevelSpec:
 *   - Cleaning (timed): cables hang off the equipment with one end seated,
 *     the other misplugged or dangling. Race the clock.
 *   - Plugging (untimed): brand-new cables coiled on the floor; plug BOTH
 *     ends of every cable. This mode has no timer.
 *   - Practice: the introductory Cleaning layouts without a timer or records.
 *
 * @typedef {'cleaning'|'plugging'} PlayMode
 */

/** @type {Record<string, {id: string, label: string, hint: string, timed: boolean, playable: boolean}>} */
export const MODES = {
  patch: {
    id: 'patch',
    label: 'Patch',
    hint: 'Route each output to its input and bring the equipment online.',
    timed: true,
    playable: true,
  },
  routing: {
    id: 'routing',
    label: 'Routing',
    hint: 'Drag each cable tag to its tray, or select a tag and then a tray.',
    timed: false,
    playable: true,
  },
  cleaning: {
    id: 'cleaning',
    label: 'Cleaning',
    hint: 'Wires are misplugged or hanging loose. Restore every link against the clock.',
    timed: true,
    playable: true,
  },
  plugging: {
    id: 'plugging',
    label: 'Plugging',
    hint: 'Fresh cables on the floor. Plug both ends of every cable at your own pace.',
    timed: false,
    playable: true,
  },
  practice: {
    id: 'practice',
    label: 'Practice',
    hint: 'Learn the first three stages at your own pace.',
    timed: false,
    playable: true,
  },
  view: {
    id: 'view',
    label: 'View',
    hint: 'Look around any course stage. Cable controls are disabled.',
    timed: false,
    playable: false,
  },
};

/** @type {PlayMode[]} */
export const MODE_ORDER = ['cleaning', 'plugging'];

export const TRAY_CHALLENGE = { id: 'cable-tray', title: 'Cable Tray', cableCount: 4 };

/** Level-select mode choices (play modes + spectator). */
export const SELECT_MODES = ['cleaning', 'plugging', 'view'];

/**
 * @param {PlayMode} mode
 * @returns {PlayMode}
 */
export function otherMode(mode) {
  return mode === 'cleaning' ? 'plugging' : 'cleaning';
}
