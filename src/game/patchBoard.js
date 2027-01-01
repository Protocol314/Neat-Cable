// A fixed lead has one designated input. Routes contain input IDs (lead
// indices), not screen columns. On a closed cycle one plug must be lifted
// first. An open chain can be moved directly into the free input.
export function minimumActions(spec) {
  const next = new Map(spec.crossed);
  let cycles = 0;
  for (const start of next.keys()) {
    const visit = new Set();
    let i = start;
    while (next.has(i)) {
      visit.add(i);
      const to = next.get(i);
      next.delete(i);
      i = to;
    }
    if (visit.has(i)) cycles++;
  }
  return spec.cableCount + cycles + (spec.trays ? spec.cableCount : 0) + Number(spec.take != null);
}

export const trayFor = lead => lead.type === 'LC' ? 'FIBER' : 'COPPER';

export function createPatchBoard(spec) {
  const { leads, cableCount } = spec;
  const routes = leads.map(() => null);
  for (const [lead, input] of spec.crossed || []) routes[lead] = input;
  const clipped = new Set();
  const stats = { moves: 0, mistakes: 0 };
  let selected = null, phase = 'patch';
  const valid = i => Number.isInteger(i) && i >= 0 && i < cableCount;
  const correct = i => valid(i) && routes[i] === i;
  const owner = input => routes.indexOf(input);
  const eligible = i => valid(i) && (phase === 'patch' || (phase === 'tray' && !clipped.has(i)));
  // Follow the plugs occupying successive destinations. In an open chain
  // the last one can move directly. Only a closed swap needs an unplug.
  function blockedStep() {
    if (phase !== 'patch' || selected == null || correct(selected)) return null;
    let i = selected;
    for (let n = 0; n < cableCount; n++) {
      const blocker = owner(i);
      if (blocker < 0) return i === selected ? null : { action: 'move', lead: i };
      if (blocker === selected) return { action: 'unplug', lead: selected };
      i = blocker;
    }
    return null;
  }
  function signals() {
    const live = [];
    for (const [i, lead] of leads.entries()) {
      live.push(correct(i) && lead.needs.every(source => live[source]));
    }
    return live;
  }
  function select(i) {
    if (!eligible(i)) return false;
    selected = selected === i ? null : i;
    return true;
  }
  function fault() {
    stats.mistakes++;
    return 'wrong';
  }
  function connect(input) {
    if (phase !== 'patch' || selected == null || !valid(input)) return 'idle';
    if (owner(input) >= 0) return 'occupied';
    if (selected !== input) return fault();
    routes[selected] = input;
    stats.moves++;
    selected = null;
    if (routes.every((value, i) => value === i)) {
      phase = spec.trays ? 'tray' : spec.take != null ? 'take' : 'done';
    }
    return 'linked';
  }
  function unplug() {
    if (phase !== 'patch' || selected == null || routes[selected] == null) return false;
    routes[selected] = null;
    selected = null;
    stats.moves++;
    return true;
  }
  function clip(tray) {
    if (phase !== 'tray' || selected == null || !['FIBER', 'COPPER'].includes(tray)) return 'idle';
    if (tray !== trayFor(leads[selected])) return fault();
    stats.moves++;
    clipped.add(selected);
    selected = null;
    if (clipped.size === cableCount) phase = 'done';
    return 'clipped';
  }
  function take(input) {
    // Pick a switcher input, not an output such as program or record.
    if (phase !== 'take' || !valid(input) || leads[input].needs.length) return 'idle';
    if (owner(input) !== spec.take) return fault();
    stats.moves++;
    phase = 'done';
    return 'live';
  }
  function precision(mono) {
    const target = minimumActions(spec);
    const checks = [
      { label: 'NO MISTAKES', ok: stats.mistakes === 0, detail: stats.mistakes ? '(' + stats.mistakes + ')' : '' },
      { label: 'MINIMAL MOVES', ok: stats.moves === target, detail: stats.moves + '/' + target },
      { label: 'MONO CLEAR', ok: mono },
    ];
    return { checks, perfect: phase === 'done' && checks.every(check => check.ok) };
  }
  return {
    spec, routes, clipped, stats, eligible, correct, owner, blockedStep, signals, select, connect, unplug, clip, take, precision,
    cancel() { selected = null; },
    get linked() { return routes.filter((route, i) => route === i).length; },
    get selected() { return selected; },
    get phase() { return phase; },
    get complete() { return phase === 'done'; },
  };
}
