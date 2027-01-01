import { trayFor } from '../game/patchBoard.js';

export function waitingFor(board, id) {
  const { leads } = board.spec;
  const live = board.signals();
  const missing = leads[id].needs.find(i => !live[i]);
  return missing == null ? '' : leads[id].input + ' linked. Waiting for ' + leads[missing].out + '.';
}

export function trayPrompt(board, tray) {
  const remaining = board.spec.leads.filter((_, i) => !board.clipped.has(i));
  const match = remaining.find(lead => trayFor(lead) === tray);
  return match ? 'Pick an ' + match.type + ' plug, then tap ' + tray + '.'
    : tray + ' is full. Pick an ' + remaining[0].type + ' plug.';
}

export function instruction(board) {
  const { spec, selected, phase } = board;
  const lead = spec.leads[selected];
  if (phase === 'done') return 'All systems online.';
  if (phase === 'take') return 'Which input carries ' + spec.leads[spec.take].out + '? Press TAKE on that input.';
  if (phase === 'tray') {
    return lead ? lead.out + ' · ' + lead.type + ' → ' + trayFor(lead) + ' tray'
      : 'Tap a plug, then tap its tray. You can also drag.';
  }
  if (lead) {
    const step = board.blockedStep();
    if (step) {
      const action = step.action === 'unplug' ? 'Unplug ' : 'Move ';
      return lead.input + ' blocked. ' + action + spec.leads[step.lead].out + ' first.';
    }
    if (board.correct(selected)) return waitingFor(board, selected) || lead.out + ' → ' + lead.input + ' · Linked';
    return lead.out + ' → ' + lead.input + ' · ' + lead.type;
  }
  if (board.routes.some((port, i) => port != null && port !== i)) {
    const open = spec.leads.some((_, i) => board.routes[i] != null && board.owner(i) < 0);
    return open ? 'Move a plug marked ! to its free input.' : 'Select a plug marked ! and press Unplug to free its input.';
  }
  return 'Drag a plug to its input, or tap a plug and then an input.';
}
