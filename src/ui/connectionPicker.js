import { CONNECTORS } from '../config/connectors.js';
import '../styles/connection-picker.css';

/** Native buttons offer the same connection actions without using the canvas. */
export function createConnectionPicker(host, game, input) {
  const { cables, devices, ports } = game.level;
  const deviceNames = new Map(devices.map((device) => [device.id, device.label || device.code]));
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
  const status = document.createElement('p');
  status.setAttribute('role', 'status');
  status.className = 'connection-picker__status';
  panel.append(prompt, choices, status);
  details.append(summary, panel);
  host.append(details);
  const updateLabels = [];

  function action(label, activate) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'btn btn--small';
    button.textContent = label;
    button.addEventListener('click', () => {
      activate();
      if (!game.won && !choices.contains(button)) {
        (choices.firstElementChild || summary).focus();
      }
    });
    return button;
  }

  function option(labelFor, activate) {
    const button = action(labelFor(), activate);
    updateLabels.push(() => {
      const label = labelFor();
      if (button.textContent !== label) button.textContent = label;
    });
    return button;
  }

  function render(selected) {
    if (!details.open) return;
    choices.replaceChildren();
    updateLabels.length = 0;
    if (!selected) {
      prompt.textContent = 'Choose a cable end.';
      cables.forEach((cable, index) => {
        cable.ends.forEach((record, end) => {
          const labelFor = () => {
            const port = game.portsById.get(record.seatedPortId);
            const where = port ? ' at ' + port.label : ' loose';
            return 'Cable ' + (index + 1) + ' · ' + CONNECTORS[cable.type].label
              + ' · End ' + (end + 1) + where;
          };
          choices.append(option(labelFor, () => input.selectConnector(cable, end)));
        });
      });
      return;
    }

    const { cable, end } = selected;
    const targets = game.remainingTargets(cable).map((port) => port.label);
    prompt.textContent = targets.length
      ? 'Choose a port. Look for ' + targets.join(' or ') + '.'
      : 'Choose a port or unplug this end.';
    for (const port of ports) {
      if (port.type !== cable.type) continue;
      const name = deviceNames.get(port.deviceId);
      const labelFor = () => port.label + (name ? ' · ' + name : '') + (port.occupiedBy ? ' · Occupied' : '');
      choices.append(option(labelFor, () => input.selectPort(port)));
    }
    const unplug = action('Unplug this end', input.detachSelection);
    const showUnplug = () => { unplug.hidden = !cable.ends[end].seatedPortId; };
    showUnplug();
    updateLabels.push(showUnplug);
    choices.append(unplug);
    choices.append(action('Cancel selection', input.clearSelection));
    choices.scrollTop = 0;
  }

  details.addEventListener('toggle', () => {
    if (details.open) render(input.state.selected);
  });

  return {
    setSelection(selected) {
      status.textContent = '';
      render(selected);
    },
    announce(result, port) {
      if (result === 'drop') status.textContent = 'Cable end is loose.';
      else if (result === 'correct') status.textContent = 'Connected to ' + port.label + '.';
      else if (result === 'wrong') status.textContent = port.label + ' is the wrong port.';
      else if (result === 'reject') status.textContent = port.occupiedBy
        ? port.label + ' is occupied.'
        : 'This connector does not fit ' + port.label + '.';
    },
    refresh() { if (details.open) updateLabels.forEach((update) => update()); },
    hide() { details.hidden = true; },
  };
}
