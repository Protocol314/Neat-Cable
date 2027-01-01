import { CONNECTORS } from '../config/connectors.js';
import { isEndCorrect } from '../game/winCheck.js';
import '../styles/connection-picker.css';

/** Native buttons use the same selection and seat rules as the canvas. */
export function createConnectionPicker(host, game, input) {
  const { cables, devices, ports } = game.level;
  const details = document.createElement('details');
  details.className = 'connection-picker';
  const summary = document.createElement('summary');
  summary.className = 'btn btn--small';
  summary.textContent = 'Choose connections';
  const panel = document.createElement('div');
  panel.className = 'connection-picker__panel';
  const prompt = document.createElement('p');
  const choices = document.createElement('div');
  choices.className = 'connection-picker__choices';
  const controls = document.createElement('div');
  controls.className = 'connection-picker__controls';
  const status = document.createElement('p');
  status.setAttribute('role', 'status');
  status.className = 'connection-picker__status';
  panel.append(prompt, choices, controls, status);
  details.append(summary, panel);
  host.append(details);

  let previous = null;
  let queued = false;
  let focusNext = false;

  function action(label, activate) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'btn btn--small';
    button.textContent = label;
    let pressedAt;
    button.addEventListener('pointerdown', event => {
      if (event.isPrimary && event.button === 0) pressedAt = performance.now();
    });
    button.addEventListener('pointercancel', () => { pressedAt = undefined; });
    button.addEventListener('click', event => {
      activate(event.detail ? pressedAt : undefined);
      pressedAt = undefined;
      // Also cover browsers that do not focus clicked buttons.
      if (queued) focusNext = true;
    });
    return button;
  }

  function renderEnds() {
    prompt.textContent = 'Choose a cable end.';
    const connected = document.createElement('details');
    connected.className = 'connection-picker__connected';
    const heading = document.createElement('summary');
    connected.append(heading);
    const pending = [];
    cables.forEach((cable, index) => {
      cable.ends.forEach((record, end) => {
        const port = game.portsById.get(record.seatedPortId);
        const correct = isEndCorrect(cable, end, game.portsById);
        const where = !port ? ' loose' : ' at ' + port.label + (correct ? '' : ' · Misplaced');
        const label = 'Cable ' + (index + 1) + ' · ' + CONNECTORS[cable.type].label
          + ' · End ' + (end + 1) + where;
        const button = action(label, at => input.selectConnector(cable, end, at));
        if (correct) connected.append(button);
        else pending.push({ cable, index, button });
      });
    });
    choices.append(...pending.map((item) => item.button));
    const count = connected.childElementCount - 1;
    if (count) {
      heading.textContent = 'Connected ends (' + count + ')';
      choices.append(connected);
    }
    // Finish a partially wired cable first. Otherwise continue in cable order.
    const current = pending.find(({ cable }) => cable === previous?.cable);
    const index = cables.indexOf(previous?.cable);
    const next = pending.find((item) => item.index > index);
    return (current || next || pending[0])?.button;
  }

  function renderPorts({ cable, end }) {
    const seated = game.portsById.get(cable.ends[end].seatedPortId);
    const targets = game.remainingTargets(cable);
    const correct = isEndCorrect(cable, end, game.portsById);
    if (correct) {
      prompt.textContent = seated.label + ' is connected. ' + (targets.length
        ? 'Use the other end for ' + targets.map((p) => p.label).join(' or ') + '.' : 'Both ends are connected.');
      if (targets.length) {
        choices.append(action('Select the other end', at => input.selectConnector(cable, 1 - end, at)));
      }
    } else {
      prompt.textContent = 'Choose a port. Look for ' + targets.map((port) => port.label).join(' or ') + '.';
    }
    for (const device of devices) {
      const matching = ports.filter((port) => port.deviceId === device.id && port.type === cable.type);
      if (!matching.length) continue;
      const group = document.createElement('div');
      group.className = 'connection-picker__ports';
      const name = device.label || device.code;
      group.setAttribute('role', 'group');
      group.setAttribute('aria-label', name);
      const title = document.createElement('span');
      title.textContent = name;
      group.append(title);
      for (const port of matching) {
        const button = action(port.label, () => input.selectPort(port));
        const state = port.closed ? 'Offline' : port.occupiedBy ? 'Occupied' : port.partnerId ? 'Spare' : '';
        button.setAttribute('aria-label', port.label + ' · ' + name + (state ? ' · ' + state : ''));
        button.disabled = !!port.closed;
        if (state) {
          const busy = document.createElement('small');
          busy.textContent = state === 'Occupied' ? 'In use' : state;
          button.append(busy);
        }
        group.append(button);
      }
      choices.append(group);
    }
    if (seated) controls.append(action('Unplug this end', input.detachSelection));
    controls.append(action('Cancel selection', input.clearSelection));
    return choices.querySelector('button:enabled');
  }

  // A single action can clear the selection, seat a plug and update progress.
  // Rebuild once, after all three, so the list and keyboard focus agree.
  function refresh() {
    if (!details.open || queued) return;
    queued = true;
    queueMicrotask(() => {
      queued = false;
      if (!details.open || game.won) return;
      const active = panel.contains(document.activeElement) ? document.activeElement : null;
      const oldLabel = active?.ariaLabel || active?.textContent;
      const oldScroll = choices.scrollTop;
      const wasOpen = choices.querySelector('details')?.open;
      choices.replaceChildren();
      controls.replaceChildren();
      const selected = input.state.selected;
      const target = selected ? renderPorts(selected) : renderEnds();
      choices.scrollTop = 0;
      if (!focusNext) {
        const connected = choices.querySelector('details');
        if (connected && wasOpen) connected.open = true;
        if (active) choices.scrollTop = oldScroll;
      }
      if (active || focusNext) {
        const same = !focusNext && [...panel.querySelectorAll('button, summary')]
          .find((button) => (button.ariaLabel || button.textContent) === oldLabel);
        const focus = same || target || summary;
        focus.focus({ preventScroll: true });
        focus.scrollIntoView({ block: 'nearest' });
      }
      focusNext = false;
    });
  }

  details.addEventListener('toggle', refresh);

  return {
    setSelection(selected) {
      if (selected) previous = selected;
      status.textContent = '';
      focusNext = details.open && panel.contains(document.activeElement);
      refresh();
    },
    announce(result, port) {
      if (result === 'drop') status.textContent = 'Cable end is loose.';
      else if (result === 'correct') status.textContent = 'Connected to ' + port.label + '.';
      else if (result === 'wrong') status.textContent = port.label + ' is the wrong port.';
      else if (result === 'reject' && port.closed) status.textContent = port.label + ' is offline.';
      else if (result === 'reject' && port.partnerId && !port.occupiedBy) status.textContent = 'Use only one spare for this link.';
      else if (result === 'reject') status.textContent = port.occupiedBy
        ? port.label + ' is occupied.'
        : 'This connector does not fit ' + port.label + '.';
    },
    refresh,
    hide() { details.hidden = true; },
  };
}
