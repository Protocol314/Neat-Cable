/**
 * Spatial hash (Technical Whitepaper §6) using roughly O(1) circle queries to
 * hit-test ports and find snap candidates.
 */

/**
 * @template T
 * @param {number} [cellSize]
 */
export function createGrid(cellSize = 140) {
  /** @type {Map<string, Array<{x:number, y:number, item:T}>>} */
  const map = new Map();
  const key = (cx, cy) => cx + ',' + cy;

  return {
    clear() { map.clear(); },

    /**
     * @param {number} x @param {number} y @param {T} item
     */
    insert(x, y, item) {
      const k = key(Math.floor(x / cellSize), Math.floor(y / cellSize));
      let arr = map.get(k);
      if (!arr) { arr = []; map.set(k, arr); }
      arr.push({ x, y, item });
    },

    /**
     * All items within radius r of (x, y).
     * @param {number} x @param {number} y @param {number} r
     * @returns {T[]}
     */
    queryCircle(x, y, r) {
      const out = [];
      const cx0 = Math.floor((x - r) / cellSize), cx1 = Math.floor((x + r) / cellSize);
      const cy0 = Math.floor((y - r) / cellSize), cy1 = Math.floor((y + r) / cellSize);
      const r2 = r * r;
      for (let cy = cy0; cy <= cy1; cy++) {
        for (let cx = cx0; cx <= cx1; cx++) {
          const arr = map.get(key(cx, cy));
          if (!arr) continue;
          for (const e of arr) {
            const dx = e.x - x, dy = e.y - y;
            if (dx * dx + dy * dy <= r2) out.push(e.item);
          }
        }
      }
      return out;
    },
  };
}
