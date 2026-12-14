import { CONNECTORS } from '../config/connectors.js';
import { handleEnds, layoutLooseHandles, looseHandleWidth, LOOSE_HANDLE_HEIGHT } from './looseHandleLayout.js';
import '../styles/loose-handles.css';

/** Give crowded, tiny or misplaced plugs their own touch targets without moving the wires. */
export function createLooseHandles(host, game, camera, input, { tags, readableTags }) {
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

  function addMarker({ cable, end, number }) {
    const line = document.createElement('span');
    line.className = 'loose-handles__line';
    line.setAttribute('aria-hidden', 'true');
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'loose-handle';
    button.addEventListener('click', () => input.selectConnector(cable, end));
    layer.append(line, button);
    return { cable, end, number, line, button };
  }

  function arrange(mono) {
    layer.style.setProperty('--loose-handle-width', `${looseHandleWidth(camera.vh)}px`);
    const ends = handleEnds(game, camera, { tags, readableTags });
    const origin = host.getBoundingClientRect();
    const blocked = controls.map((element) => element.getBoundingClientRect())
      .filter((rect) => rect.width && rect.height)
      .map((rect) => ({
        left: rect.left - origin.left,
        right: rect.right - origin.left,
        top: rect.top - origin.top,
        bottom: rect.bottom - origin.top,
      }));
    const sockets = game.level.ports.map((port) => camera.worldToScreen(port.x, port.y));
    const layout = layoutLooseHandles(ends, camera.vw, camera.vh, blocked, sockets);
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
      markers.set(item.id, marker);
      const { cable, end, number, button, line } = marker;
      const color = mono ? '#9ea7b3' : cable.color;
      const { targets, seated } = item;
      const label = targets.length === 1 ? targets[0] : `C${number}·${end + 1}`;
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
