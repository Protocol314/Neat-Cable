// Each course board has at most one closed swap. Open chains can be routed
// directly, but a closed swap requires one extra move to free a socket.
export function measurePrecision(spec, mode, { moves, mistakes, clips }, mono, cleanChain) {
  const target = mode === 'plugging' ? 2 * spec.cableCount
    : spec.cableCount + Number(mode === 'cleaning' && spec.scrambleCycle > 0);
  const checks = [
    { label: 'NO MISTAKES', ok: mistakes === 0, detail: mistakes ? '(' + mistakes + ')' : '' },
    { label: 'MINIMAL MOVES', ok: moves === target, detail: moves + '/' + target },
  ];
  if (mode === 'routing') checks.push({ label: 'PERFECT ROUTING', ok: clips === target, detail: clips + '/' + target });
  if (mode === 'cleaning' && spec.chains) {
    checks.push({ label: 'CLEAN CHAIN', ok: cleanChain, hint: 'Move each chain plug directly to its socket.' });
  }
  checks.push({ label: 'MONO CLEAR', ok: mono });
  return { checks, perfect: checks.every(check => check.ok) };
}

// A lab can be wired in any order. The status line suggests a free port
// in the first unfinished group, even if another group is already online.
export function labSteps(game) {
  const groups = { POWER: [], CONTROL: [], DATA: [] };
  const { cables } = game.level;
  const optical = cables.some((c) => c.type === 'fiber_lc');
  for (const c of cables) {
    if (c.type === 'power') groups.POWER.push(c);
    // Optical benches use Ethernet for management and fiber for data.
    else if (c.type.startsWith('usb_') || (c.type === 'rj45' && optical)) groups.CONTROL.push(c);
    else groups.DATA.push(c);
  }
  return Object.entries(groups).map(([name, links]) => {
    const pending = links.filter((c) => !game.equipment.linked.has(c.id));
    const targets = pending.flatMap(game.remainingTargets);
    return {
      name, total: links.length, linked: links.length - pending.length,
      next: targets.find((p) => !p.occupiedBy) ?? targets[0],
    };
  });
}

export function puzzleHint(game) {
  const { spec, mode, cables } = game.level;
  const { linked } = game.equipment;
  const chain = mode === 'cleaning' && spec.chains;
  if (chain && !linked.size && game.cleanChain) return spec.courseHint;
  if (spec.courseGroup === 'research') {
    const steps = labSteps(game);
    const next = steps.find((step) => step.next)?.next;
    const readout = steps.map(({ name, total, linked }) => (
      name + (total === linked ? ' ✓' : ' ' + linked + '/' + total)
    )).join(' › ');
    return readout + (next ? ' · ' + (next.occupiedBy ? 'Free ' : '') + next.label : ' · READY');
  }
  if (chain) {
    const links = cables.filter((c) => c.chain);
    const done = links.filter((c) => linked.has(c.id)).length;
    const label = game.cleanChain ? 'CLEAN CHAIN' : 'CHAIN';
    const open = links.flatMap(game.remainingTargets).find((p) => !p.occupiedBy);
    return label + ' ' + done + '/' + links.length + (open ? ' · ' + open.label + ' open' : '');
  }
  return spec.courseHint + (spec.courseGroup === 'maker' || spec.outage ? '' : ' Pinch or scroll to zoom.');
}
