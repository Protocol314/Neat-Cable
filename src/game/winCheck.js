/**
 * Win condition: every cable has BOTH ends seated in its two designated
 * ports (either end may take either port). Equivalent spares fill one slot.
 */

export function isEndCorrect(cable, end, portsById) {
  return portsById.get(cable.ends[end].seatedPortId)?.correctCableId === cable.id;
}

function correctEndCount(cable, portsById) {
  if (cable.alternatePortId && !cable.ends.some((e) => e.seatedPortId === cable.portAId)) {
    return Number(isEndCorrect(cable, 0, portsById) || isEndCorrect(cable, 1, portsById));
  }
  return Number(isEndCorrect(cable, 0, portsById)) + Number(isEndCorrect(cable, 1, portsById));
}

export function isCableSolved(cable, portsById) {
  return correctEndCount(cable, portsById) === 2;
}

/**
 * @param {import('../engine/cable.js').Cable[]} cables
 * @param {Map<string, import('../engine/port.js').Port>} portsById
 * @returns {{seated: number, plugs: number, total: number, won: boolean}}
 */
export function winStatus(cables, portsById) {
  let seated = 0, plugs = 0;
  for (const c of cables) {
    const count = correctEndCount(c, portsById);
    plugs += count;
    if (count === 2) seated++;
  }
  return { seated, plugs, total: cables.length, won: cables.length > 0 && seated === cables.length };
}
