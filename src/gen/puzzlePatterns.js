/**
 * A capped socket has two interchangeable replacements on its own module.
 * They represent a single logical endpoint, including for equipment startup.
 */
export function applyOutage({ closed, spares }, cables, ports) {
  const byLabel = (label) => ports.find((p) => p.label === label);
  const failed = byLabel(closed);
  const cable = cables.find((c) => c.portBId === failed?.id);
  const [first, second] = spares.map(byLabel);
  if (!cable || first === second || [first, second].some((p) => !p || p.correctCableId
    || p.type !== failed.type || p.deviceId !== failed.deviceId)) {
    throw new Error('Invalid spare sockets for ' + closed);
  }
  failed.closed = true;
  failed.correctCableId = null;
  cable.portBId = first.id;
  cable.tagB = first.label;
  cable.alternatePortId = second.id;
  first.correctCableId = second.correctCableId = cable.id;
  first.partnerId = second.id;
  second.partnerId = first.id;
  second.secondary = true;
}

/** Leave the first destination empty and the final plug loose in each chain. */
export function seedChains(chains, cables, portsById, seat) {
  const byTarget = new Map(cables.map((c) => [portsById.get(c.portBId).label, c]));
  for (const labels of chains) {
    const chain = labels.map((label) => byTarget.get(label));
    if (chain.length < 3) throw new Error('A chain needs at least three plugs');
    for (const [i, cable] of chain.entries()) {
      if (!cable || cable.chain || cable.ends[1].seatedPortId || cable.type !== chain[0].type) {
        throw new Error('Invalid chain at ' + labels[i]);
      }
      cable.chain = true;
      const next = chain[i + 1];
      if (next) seat(cable, 1, portsById.get(next.portBId));
    }
  }
}
