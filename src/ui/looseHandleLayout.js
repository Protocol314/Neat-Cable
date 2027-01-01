import { connectorTagGeometry } from '../render/drawConnector.js';

export const LOOSE_HANDLE_WIDTH = 52;
export const LOOSE_HANDLE_HEIGHT = 44;

export function looseHandleWidth(viewportHeight) {
  return viewportHeight < 360 ? LOOSE_HANDLE_HEIGHT : LOOSE_HANDLE_WIDTH;
}

const HANDLE_GAP = 1;
const CROWDED_DISTANCE = 36;
const END_CLEARANCE = 12;
const TAG_WIDTH = 42;
const TAG_HEIGHT = 19;

/** Project interactive ends using the very same flag geometry as the canvas. */
export function handleEnds(game, camera, { tags, readableTags, alwaysShow = false }) {
  const ends = [];
  game.level.cables.forEach((cable, index) => {
    cable.ends.forEach((record, end) => {
      const seated = game.portsById.get(record.seatedPortId);
      if (seated && (seated.correctCableId === cable.id || record.wrongAt)) return;
      const needsHandle = alwaysShow || camera.zoom < 0.45 || !!seated;
      if (!needsHandle && !cable.dormant) return;
      const point = game.endPos(cable, end);
      const { x, y } = camera.worldToScreen(point.x, point.y);
      if (x < 0 || x > camera.vw || y < 0 || y > camera.vh) return;
      const targets = tags && !seated ? game.remainingTargets(cable).map((port) => port.label) : [];
      const item = { id: `${index}:${end}`, x, y, cable, end, record, number: index + 1, targets, seated, needsHandle };
      if (!alwaysShow && targets.length && (readableTags || camera.zoom >= 0.45)) {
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
  return ends;
}

function gridCenters(size, extent, offset = 0) {
  const stride = extent + HANDLE_GAP;
  const count = Math.floor((size + HANDLE_GAP) / stride);
  const first = offset + (size - (count - 1) * stride) / 2;
  return Array.from({ length: count }, (_, index) => first + index * stride);
}

/**
 * Place separate touch handles for crowded ends in viewport CSS pixels.
 * Nearby free cells keep each handle close to the connector it represents.
 * @param {{id: string, x: number, y: number, needsHandle?: boolean, tagX?: number, tagY?: number, tagWidth?: number, tagHeight?: number}[]} ends
 * @param {number} width
 * @param {number} height
 * @param {{left: number, top: number, right: number, bottom: number}[]} [blockedRects]
 * @param {{x: number, y: number}[]} [sockets] Avoid covering ports when there is room.
 * @param {Map<string, {x: number, y: number}>} [previous] Slots for stationary ends in this view.
 * @returns {Map<string, {x: number, y: number}>} centers of handles that fit
 */
export function layoutLooseHandles(ends, width, height, blockedRects = [], sockets = [], previous = new Map()) {
  const handles = new Map();
  const visible = ends.filter(({ x, y }) => x >= 0 && x <= width && y >= 0 && y <= height);
  const crowded = new Set(visible.filter((end) => end.needsHandle));
  for (const [index, end] of visible.entries()) {
    for (let otherIndex = index + 1; otherIndex < visible.length; otherIndex++) {
      const other = visible[otherIndex];
      const distance = (end.x - other.x) ** 2 + (end.y - other.y) ** 2;
      const tagsOverlap = end.tagX !== undefined && other.tagX !== undefined
        && end.tagY !== undefined && other.tagY !== undefined
        && Math.abs(end.tagX - other.tagX) < ((end.tagWidth ?? TAG_WIDTH) + (other.tagWidth ?? TAG_WIDTH)) / 2
        && Math.abs(end.tagY - other.tagY) < ((end.tagHeight ?? TAG_HEIGHT) + (other.tagHeight ?? TAG_HEIGHT)) / 2;
      if (distance >= CROWDED_DISTANCE ** 2 && !tagsOverlap) continue;
      crowded.add(end);
      crowded.add(other);
    }
  }
  if (!crowded.size) return handles;

  const handleWidth = looseHandleWidth(height);
  const halfWidth = handleWidth / 2;
  const halfHeight = LOOSE_HANDLE_HEIGHT / 2;
  // Start the grid below the HUD so its first available row is usable on short screens.
  const topInset = Math.min(height, Math.max(0, ...blockedRects
    .filter(({ left, top, right }) => top < 2 * LOOSE_HANDLE_HEIGHT && left <= halfWidth && right >= width - halfWidth)
    .map(({ bottom }) => bottom)));
  const rows = gridCenters(height - topInset, LOOSE_HANDLE_HEIGHT, topInset);
  const slots = [];
  const blocks = blockedRects.slice().sort((a, b) => a.left - b.left);
  for (const y of rows) {
    let left = 0;
    for (const block of blocks) {
      if (y + halfHeight <= block.top || y - halfHeight >= block.bottom) continue;
      for (const x of gridCenters(Math.min(width, block.left) - left, handleWidth, left)) {
        slots.push({ x, y, cost: 0 });
      }
      left = Math.max(left, block.right);
    }
    for (const x of gridCenters(width - left, handleWidth, left)) {
      slots.push({ x, y, cost: 0 });
    }
  }

  const placedEnds = [...crowded].slice(0, slots.length);
  const markedIds = new Set(placedEnds.map(({ id }) => id));
  // Prefer a short leader over moving a tag across the board. All handles
  // disappear on selection or drag, exposing the sockets underneath. A plug
  // with no handle must always remain directly accessible.
  const coverPenalty = width ** 2 + height ** 2 + 1;
  const socketCost = (3 * LOOSE_HANDLE_HEIGHT) ** 2;
  const otherEndCost = (2 * LOOSE_HANDLE_WIDTH) ** 2;
  for (const slot of slots) {
    if (sockets.some((p) => Math.abs(p.x - slot.x) < halfWidth + 7 && Math.abs(p.y - slot.y) < halfHeight + 7)) {
      slot.cost = socketCost;
    }
    for (const end of visible) {
      if (!markedIds.has(end.id)
        && Math.abs(end.tagX - slot.x) < halfWidth + (end.tagWidth ?? TAG_WIDTH) / 2
        && Math.abs(end.tagY - slot.y) < halfHeight + (end.tagHeight ?? TAG_HEIGHT) / 2) {
        slot.cost = Math.max(slot.cost, 2 * coverPenalty);
      }
      if (Math.abs(end.x - slot.x) < halfWidth + END_CLEARANCE
        && Math.abs(end.y - slot.y) < halfHeight + END_CLEARANCE) {
        if (!markedIds.has(end.id)) slot.cost = 2 * coverPenalty;
        else slot.owner = slot.owner === undefined ? end.id : null;
      }
    }
  }

  // Reserve existing cells first. Otherwise freeing a single slot can move
  // every later handle across the board. Changed controls still take priority.
  for (const { id } of placedEnds) {
    const point = previous.get(id);
    if (!point) continue;
    const index = slots.findIndex(({ x, y }) => x === point.x && y === point.y);
    if (index < 0 || slots[index].cost >= coverPenalty) continue;
    slots.splice(index, 1);
    handles.set(id, point);
  }

  function score(end, slot) {
    const cover = slot.owner === undefined ? 0 : slot.owner === end.id ? LOOSE_HANDLE_WIDTH ** 2 : otherEndCost;
    return slot.cost + cover + (slot.x - end.x) ** 2 + (slot.y - end.y) ** 2;
  }

  const fresh = placedEnds.filter((end) => !handles.has(end.id));
  const chosen = fresh.map((end) => {
    let bestIndex = 0;
    let bestScore = Infinity;
    for (const [index, slot] of slots.entries()) {
      const cost = score(end, slot);
      if (cost >= bestScore) continue;
      bestScore = cost;
      bestIndex = index;
    }
    return slots.splice(bestIndex, 1)[0];
  });

  // Uncross new leaders when trading slots shortens their combined reach.
  for (const [i, a] of fresh.entries()) {
    for (let j = i + 1; j < fresh.length; j++) {
      const b = fresh[j], p = chosen[i], q = chosen[j];
      if (score(a, q) + score(b, p) < score(a, p) + score(b, q)) {
        chosen[i] = q;
        chosen[j] = p;
      }
    }
    const { x, y } = chosen[i];
    handles.set(a.id, { x, y });
  }
  return handles;
}
