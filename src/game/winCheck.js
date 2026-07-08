/**
 * Win condition: every cable has BOTH ends seated in its two designated
 * ports (orientation free — either end may take either port).
 */

/**
 * @param {import('../engine/cable.js').Cable} cable
 * @param {Map<string, import('../engine/port.js').Port>} portsById
 * @returns {boolean}
 */
export function isCableSolved(cable, portsById) {
  let correct = 0;
  for (const rec of cable.ends) {
    if (!rec.seatedPortId) continue;
    const port = portsById.get(rec.seatedPortId);
    if (port && port.correctCableId === cable.id) correct++;
  }
  return correct === 2;
}

/**
 * @param {import('../engine/cable.js').Cable[]} cables
 * @param {Map<string, import('../engine/port.js').Port>} portsById
 * @returns {{seated: number, total: number, won: boolean}}
 */
export function winStatus(cables, portsById) {
  let seated = 0;
  for (const c of cables) {
    if (isCableSolved(c, portsById)) seated++;
  }
  return { seated, total: cables.length, won: cables.length > 0 && seated === cables.length };
}
