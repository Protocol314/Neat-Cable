import { CONNECTORS } from '../config/connectors.js';
import { handleEnds, layoutLooseHandles, looseHandleWidth, LOOSE_HANDLE_HEIGHT } from './looseHandleLayout.js';
import '../styles/loose-handles.css';

export function connectorButton(input, cable, end) {
  const button = document.createElement('button');
  button.type = 'button';
  button.addEventListener('pointerdown', (event) => input.beginConnectorPress(event, cable, end));
  button.addEventListener('click', (event) => {
    // Keyboard and assistive technology activation has no pointerdown.
    if (event.detail === 0) input.selectConnector(cable, end);
  });
  return button;
}

/** Give crowded, tiny or misplaced plugs their own touch targets without moving the wires. */
export function createLooseHandles(host, game, camera, input, options) {
  const layer = document.createElement('div');
  layer.className = 'loose-handles';
  layer.style.setProperty('--loose-handle-height', `${LOOSE_HANDLE_HEIGHT}px`);
  host.appendChild(layer);
  const controls = [...host.querySelectorAll('.hud, .hint-bar, .minimap, .play-zoom, .connection-picker > summary')];
  const picker = host.querySelector('.connection-picker');
  const markers = new Map();
  let hiddenTags = null;
  let dirty = true;
  let revision = -1;
  let lastMono;
  let hintBottom = 0;

  function addMarker({ cable, end, number }) {
    const line = document.createElement('span');
    line.className = 'loose-handles__line';
    line.setAttribute('aria-hidden', 'true');
    const button = connectorButton(input, cable, end);
    button.className = 'loose-handle';
    layer.append(line, button);
    return { cable, end, number, line, button };
  }

  function arrange(mono) {
    layer.style.setProperty('--loose-handle-width', `${looseHandleWidth(camera.vh)}px`);
    const ends = handleEnds(game, camera, options);
    const previous = new Map();
    if (revision === camera.rev) {
      for (const { id, x, y } of ends) {
        const marker = markers.get(id);
        if (marker && Math.hypot(x - marker.x, y - marker.y) < 12) previous.set(id, marker.point);
      }
    }
    const origin = host.getBoundingClientRect();
    const blocked = [];
    for (const element of controls) {
      const rect = element.getBoundingClientRect();
      if (!rect.width || !rect.height) continue;
      const bottom = rect.bottom - origin.top;
      // Don't collapse the grid when a brief ONLINE message replaces the hint.
      if (options.alwaysShow && element.classList.contains('hint-bar')) {
        if (revision !== camera.rev) hintBottom = 0;
        hintBottom = Math.max(hintBottom, 104, Math.ceil(bottom));
        blocked.push({ left: 0, top: 0, right: camera.vw, bottom: hintBottom });
      } else {
        blocked.push({
          left: rect.left - origin.left, right: rect.right - origin.left,
          top: rect.top - origin.top, bottom,
        });
      }
    }
    const sockets = game.level.ports.map((port) => camera.worldToScreen(port.x, port.y));
    // The first lessons also print the socket IDs above or below the jacks.
    if (game.level.spec.intro) {
      for (const cable of game.level.cables) {
        const port = game.portsById.get(cable.portBId);
        const { x, y } = camera.worldToScreen(port.x, port.y);
        sockets.push({ x, y: y - 20 }, { x, y: y + 20 });
      }
    }
    const layout = layoutLooseHandles(ends, camera.vw, camera.vh, blocked, sockets, previous);
    for (const [id, marker] of markers) {
      if (layout.has(id)) continue;
      marker.button.remove();
      marker.line.remove();
      markers.delete(id);
    }

    const masked = new Set();
    for (const item of ends) {
      const point = layout.get(item.id);
      if (!point) continue;
      const marker = markers.get(item.id) ?? addMarker(item);
      marker.x = item.x;
      marker.y = item.y;
      marker.point = point;
      markers.set(item.id, marker);
      const { cable, end, number, button, line } = marker;
      const color = mono ? '#9ea7b3' : cable.color;
      const { targets, seated } = item;
      const label = targets.length === 1 ? targets[0] : `C${number}·${end + 1}`;
      button.toggleAttribute('data-misplaced', !!seated);
      button.textContent = seated ? '! ' + seated.label : label;
      if (targets.length > 1) {
        const destinations = document.createElement('small');
        destinations.textContent = targets.join('·');
        button.appendChild(destinations);
      }
      const detail = seated ? ', misplaced at ' + seated.label : targets.length ? ', target ' + targets.join(' or ') : '';
      button.setAttribute('aria-label', `Cable ${number}, ${CONNECTORS[cable.type].label}, end ${end + 1}${detail}`);
      button.style.setProperty('--loose-handle-color', color);
      button.style.left = `${point.x}px`;
      button.style.top = `${point.y}px`;
      const dx = point.x - item.x;
      const dy = point.y - item.y;
      line.style.left = `${item.x}px`;
      line.style.top = `${item.y}px`;
      line.style.width = `${Math.hypot(dx, dy)}px`;
      line.style.transform = `rotate(${Math.atan2(dy, dx)}rad)`;
      line.style.backgroundColor = color;
      masked.add(item.record);
    }
    hiddenTags = masked.size ? masked : null;
  }

  return {
    invalidate() { dirty = true; },
    update(visible, mono) {
      layer.hidden = !visible || picker?.open;
      if (layer.hidden) return null;
      const moved = dirty || revision !== camera.rev || mono !== lastMono;
      if (moved) {
        arrange(mono);
        dirty = false;
        revision = camera.rev;
        lastMono = mono;
      }
      return hiddenTags;
    },
  };
}
