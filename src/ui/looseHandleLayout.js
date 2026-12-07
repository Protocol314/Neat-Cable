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

function gridCenters(size, extent, offset = 0) {
  const stride = extent + HANDLE_GAP;
  const count = Math.floor((size + HANDLE_GAP) / stride);
  const first = offset + (size - (count - 1) * stride) / 2;
  return Array.from({ length: count }, (_, index) => first + index * stride);
}

/**
 * Place separate touch handles for crowded ends in viewport CSS pixels.
 * Nearby free cells keep each handle close to the connector it represents.
 * @param {{id: string, x: number, y: number, tagX?: number, tagY?: number, tagWidth?: number, tagHeight?: number}[]} ends
 * @param {number} width
 * @param {number} height
 * @param {{left: number, top: number, right: number, bottom: number}[]} [blockedRects]
 * @returns {Map<string, {x: number, y: number}>} centers of handles that fit
 */
export function layoutLooseHandles(ends, width, height, blockedRects = []) {
  const handles = new Map();
  const visible = ends.filter(({ x, y }) => x >= 0 && x <= width && y >= 0 && y <= height);
  const crowded = new Set();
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
  const coverPenalty = width ** 2 + height ** 2 + 1;
  for (const slot of slots) {
    for (const end of visible) {
      if (Math.abs(end.x - slot.x) < halfWidth + END_CLEARANCE
        && Math.abs(end.y - slot.y) < halfHeight + END_CLEARANCE) {
        slot.cost = Math.max(slot.cost, markedIds.has(end.id) ? coverPenalty : 2 * coverPenalty);
      }
    }
  }

  for (const end of placedEnds) {
    let bestIndex = 0;
    let bestScore = Infinity;
    for (const [index, slot] of slots.entries()) {
      const score = slot.cost + (slot.x - end.x) ** 2 + (slot.y - end.y) ** 2;
      if (score >= bestScore) continue;
      bestScore = score;
      bestIndex = index;
    }
    const [{ x, y }] = slots.splice(bestIndex, 1);
    handles.set(end.id, { x, y });
  }
  return handles;
}
