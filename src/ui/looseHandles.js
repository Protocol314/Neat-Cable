import { CONNECTORS } from '../config/connectors.js';
import { connectorTagGeometry } from '../render/drawConnector.js';
import { layoutLooseHandles, looseHandleWidth, LOOSE_HANDLE_HEIGHT } from './looseHandleLayout.js';
import '../styles/loose-handles.css';

/** Place separate touch targets next to overlapping loose plugs without moving the wires. */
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
  let lastSelected;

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
    const ends = [];
    game.level.cables.forEach((cable, index) => {
      if (!cable.dormant) return;
      cable.ends.forEach((record, end) => {
        if (record.seatedPortId) return;
        const point = game.endPos(cable, end);
        const { x, y } = camera.worldToScreen(point.x, point.y);
        if (x < 0 || x > camera.vw || y < 0 || y > camera.vh) return;
        const targets = tags ? game.remainingTargets(cable).map((port) => port.label) : [];
        const item = { id: `${index}:${end}`, x, y, cable, end, record, number: index + 1, targets };
        if (targets.length && (readableTags || camera.zoom >= 0.45)) {
          const prev = cable.particles.at(end === 0 ? 1 : -2);
          const angle = Math.atan2(prev.y - point.y, prev.x - point.x);
          const tag = connectorTagGeometry({
            x: point.x, y: point.y, type: cable.type, angle, zoom: camera.zoom,
            tag: targets.join('·'), readableTag: readableTags,
          });
          const screen = camera.worldToScreen(tag.tx, tag.ty);
          Object.assign(item, { tagX: screen.x, tagY: screen.y, tagWidth: tag.w * camera.zoom, tagHeight: tag.h * camera.zoom });
        }
        ends.push(item);
      });
    });
    const origin = host.getBoundingClientRect();
    const blocked = controls.map((element) => element.getBoundingClientRect())
      .filter((rect) => rect.width && rect.height)
      .map((rect) => ({
        left: rect.left - origin.left,
        right: rect.right - origin.left,
        top: rect.top - origin.top,
        bottom: rect.bottom - origin.top,
      }));
    const layout = layoutLooseHandles(ends, camera.vw, camera.vh, blocked);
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
      const { targets } = item;
      const label = targets.length === 1 ? targets[0] : `C${number}·${end + 1}`;
      button.textContent = label;
      if (targets.length > 1) {
        const destinations = document.createElement('small');
        destinations.textContent = targets.join('·');
        button.appendChild(destinations);
      }
      button.setAttribute('aria-label', `Cable ${number}, ${CONNECTORS[cable.type].label}, end ${end + 1}${targets.length ? `, target ${targets.join(' or ')}` : ''}`);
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
      const selected = input.state.selected;
      if (moved || selected !== lastSelected) {
        for (const { cable, end, button } of markers.values()) {
          button.setAttribute('aria-pressed', String(selected?.cable === cable && selected.end === end));
        }
        lastSelected = selected;
      }
      return hiddenTags;
    },
  };
}
