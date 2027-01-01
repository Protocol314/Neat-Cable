import { CONNECTORS } from '../config/connectors.js';
import { isEndCorrect } from '../game/winCheck.js';

const ARROWS = ['→', '↘', '↓', '↙', '←', '↖', '↑', '↗'];
const clamp = (n, min, max) => Math.max(min, Math.min(max, n));

/** Place destination buttons, including a spare, leaving sockets tappable. */
export function placeTargets(points, width, height, bottomInset) {
  const left = 40, right = width - 40, top = 136;
  const bottom = Math.max(top, height - bottomInset - 26);
  const placed = [];
  for (const point of points) {
    const { x, y } = point;
    const outside = x < 0 || x > width || y < 52 || y > height;
    const arrow = outside ? ARROWS[(Math.round(Math.atan2(y - height / 2, x - width / 2) * 4 / Math.PI) + 8) % 8] : '';
    const above = y > top + 52 ? -56 : 56;
    const offsets = [[0, above], [0, -above], [-68, 0], [68, 0], [-72, above], [72, above]];
    const candidates = offsets.map(([dx, dy]) => ({
      x: clamp(x + dx, left, right), y: clamp(y + dy, top, bottom),
    }));
    // A panned-out target can project onto the same edge as the other target.
    for (const px of [left, right]) {
      for (const py of [top, bottom]) candidates.push({ x: px, y: py });
    }
    const free = candidates.filter((p) => placed.every((q) => Math.abs(p.x - q.x) >= 70 || Math.abs(p.y - q.y) >= 50));
    const pos = free.find((p) => points.every((q) => Math.abs(p.x - q.x) >= 40 || Math.abs(p.y - q.y) >= 32));
    placed.push({ ...(pos ?? free[0]), arrow });
  }
  return placed;
}

/** Trace a single blocked destination back to the plug that can move now. */
export function firstBlocker(game, cable, end) {
  const seen = new Set();
  let current = cable;
  let blocker = null;
  while (!seen.has(current)) {
    seen.add(current);
    const targets = game.remainingTargets(current);
    if (targets.length !== 1 || targets[0].closed) return null;
    const [port] = targets;
    if (!port.occupiedBy) return blocker && { port: blocker, unplug: false };
    current = game.cablesById.get(port.occupiedBy);
    if (!current || current.ends[port.occupiedEnd]?.wrongAt) return null;
    if (current === cable && port.occupiedEnd === end) return { port, unplug: true };
    blocker = port;
  }
  return null;
}

/** Selection controls live outside the canvas and never change the cable physics. */
export function createConnectionFocus(host, game, camera, input, compactView) {
  const picker = host.querySelector('.connection-picker');
  const bar = document.createElement('div');
  bar.className = 'selection-bar';
  const description = document.createElement('span');
  description.setAttribute('aria-live', 'polite');
  function action(label, onClick) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'btn btn--small';
    button.textContent = label;
    button.addEventListener('click', onClick);
    return button;
  }
  const other = action('Other end', () => {
    const selected = input.state.selected;
    if (selected) input.selectConnector(selected.cable, 1 - selected.end);
  });
  const cancel = action('Cancel', input.clearSelection);
  const unplug = action('Unplug', input.detachSelection);
  bar.append(description, other, unplug, cancel);
  const layer = document.createElement('div');
  layer.className = 'port-guides';
  const note = document.createElement('div');
  note.setAttribute('role', 'status');
  note.className = 'port-feedback';
  bar.hidden = note.hidden = true;
  host.append(bar, layer, note);

  let current = null;
  let targets = [];
  let revision = -1, dirty = true;
  let pickerOpen = false;
  let notice = null;
  const guides = [0, 1, 2].map((index) => {
    const line = document.createElement('span');
    const button = document.createElement('button');
    button.type = 'button';
    line.className = 'port-guide__line';
    button.className = 'port-guide';
    line.hidden = button.hidden = true;
    button.addEventListener('click', () => {
      const port = targets[index];
      if (!port || current !== input.state.selected) return;
      if (button.dataset.offscreen === 'true') camera.centerOn(port.x, port.y);
      else input.selectPort(port);
    });
    layer.append(line, button);
    return { line, button };
  });

  function arrange() {
    const points = targets.map((port) => camera.worldToScreen(port.x, port.y));
    const positions = placeTargets(points, camera.vw, camera.vh, bottomInset);
    guides.forEach(({ line, button }, i) => {
      const port = targets[i];
      const pos = positions[i];
      const visible = port && (compactView.matches || pos.arrow);
      button.hidden = !visible;
      line.hidden = !visible || !!pos?.arrow;
      if (!visible) return;
      button.dataset.offscreen = String(!!pos.arrow);
      button.dataset.occupied = String(!!port.occupiedBy);
      const verb = pos.arrow ? 'Show' : 'Connect to';
      button.setAttribute('aria-label', verb + ' ' + port.label + (port.occupiedBy ? ' · Occupied' : ''));
      button.textContent = (pos.arrow ? pos.arrow + ' ' : port.occupiedBy ? '● ' : '') + port.label;
      button.style.left = pos.x + 'px';
      button.style.top = pos.y + 'px';
      if (!line.hidden) {
        const { x, y } = points[i];
        line.style.left = x + 'px';
        line.style.top = y + 'px';
        line.style.width = Math.hypot(pos.x - x, pos.y - y) + 'px';
        line.style.transform = 'rotate(' + Math.atan2(pos.y - y, pos.x - x) + 'rad)';
      }
    });
  }

  let bottomInset = 0;
  function update(now) {
    const { selected, grabbed } = input.state;
    if (notice && (now >= notice.until || selected !== notice.selected || grabbed)) {
      note.hidden = true;
      notice = null;
      dirty = true;
    } else if (notice && !selected && (revision !== camera.rev || note.hidden)) {
      const { x, y } = camera.worldToScreen(notice.port.x, notice.port.y);
      note.style.left = clamp(x, 96, camera.vw - 96) + 'px';
      note.style.top = clamp(y + (y > camera.vh - 110 ? -42 : 42), 126, camera.vh - 72) + 'px';
      note.hidden = false;
    }
    const active = grabbed || selected;
    if (!dirty && current === active && revision === camera.rev && pickerOpen === picker.open) return;
    if (dirty || current !== active) {
      const mapHeight = host.querySelector('.minimap')?.offsetHeight || 0;
      bottomInset = (mapHeight ? mapHeight + 22 : 0) + (compactView.matches ? 64 : 14);
    }
    dirty = false;
    revision = camera.rev;
    current = active;
    pickerOpen = picker.open;
    host.classList.toggle('has-focus', !!active);
    host.classList.toggle('has-selection', !!selected && !pickerOpen);
    bar.hidden = layer.hidden = !selected || pickerOpen;
    if (!active) {
      targets = [];
      return;
    }
    const { cable, end } = active;
    const correct = isEndCorrect(cable, end, game.portsById);
    targets = correct ? [] : game.remainingTargets(cable);
    if (bar.hidden) return;
    const number = game.level.cables.indexOf(cable) + 1;
    const blocker = !correct && targets.length === 1 && targets[0].occupiedBy
      ? firstBlocker(game, cable, end) : null;
    unplug.classList.toggle('btn--primary', !!blocker?.unplug);
    // A rejected tap keeps the selection. Report it here so the player can
    // still see and use the destination buttons (including both spare ports).
    description.classList.toggle('selection-error', !!notice);
    if (notice) description.textContent = note.textContent;
    else if (blocker) description.textContent = (blocker.unplug ? 'Unplug ! ' : 'Move ! ') + blocker.port.label + ' first';
    else if (correct) description.textContent = game.portsById.get(cable.ends[end].seatedPortId).label + ' connected';
    else description.textContent = 'C' + number + ' · ' + CONNECTORS[cable.type].label + ' · End ' + (end + 1);
    const loosePair = game.level.mode === 'plugging' && !cable.ends[end].seatedPortId;
    other.hidden = !(correct || loosePair) || isEndCorrect(cable, 1 - end, game.portsById);
    unplug.hidden = correct || !cable.ends[end].seatedPortId;
    arrange();
  }

  return {
    get targets() { return targets; },
    update,
    invalidate() { dirty = true; },
    feedback(result, port, cable) {
      note.hidden = true;
      notice = null;
      if ((result !== 'wrong' && result !== 'reject') || picker.open) return;
      const why = result === 'wrong' ? '× Wrong port' : port.closed ? '× Offline'
        : port.occupiedBy ? '● Occupied' : port.partnerId && port.type === cable.type
          ? 'Spare in use' : '≠ Does not fit';
      note.textContent = port.label + '  ' + why;
      notice = { port, selected: input.state.selected, until: performance.now() + 1250 };
      dirty = true;
    },
  };
}
