import { mulberry32 } from '../gen/rng.js';

/**
 * Procedural texture helpers for brushed metal, grain, noise, vents, and screws.
 * (Design Whitepaper §5.3 "질감"). No external assets; everything is drawn.
 */

/** @type {Map<string, HTMLCanvasElement>} */
const noiseCache = new Map();

/**
 * Tileable gray noise canvas (deterministic per seed).
 * @param {number} seed
 * @param {number} [size]
 * @param {number} [alpha] max per-pixel alpha 0..255
 * @returns {HTMLCanvasElement}
 */
export function noiseCanvas(seed, size = 96, alpha = 20) {
  const key = `${seed}:${size}:${alpha}`;
  let c = noiseCache.get(key);
  if (c) return c;
  c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const img = g.createImageData(size, size);
  const rnd = mulberry32(seed);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = Math.floor(rnd() * 255);
    img.data[i] = v;
    img.data[i + 1] = v;
    img.data[i + 2] = v;
    img.data[i + 3] = Math.floor(rnd() * alpha);
  }
  g.putImageData(img, 0, 0);
  noiseCache.set(key, c);
  return c;
}

/**
 * Directional micro-stripes over a region → brushed metal.
 * @param {CanvasRenderingContext2D} ctx
 */
export function brushedStripes(ctx, x, y, w, h, seed, { horizontal = true, alpha = 0.06, count } = {}) {
  const rnd = mulberry32(seed);
  const n = count ?? Math.floor((horizontal ? h : w) / 2.2);
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.lineWidth = 1;
  for (let i = 0; i < n; i++) {
    const a = rnd() * alpha;
    ctx.strokeStyle = rnd() < 0.5 ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${a * 1.4})`;
    ctx.beginPath();
    if (horizontal) {
      const yy = y + rnd() * h;
      ctx.moveTo(x, yy);
      ctx.lineTo(x + w, yy);
    } else {
      const xx = x + rnd() * w;
      ctx.moveTo(xx, y);
      ctx.lineTo(xx, y + h);
    }
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Grain overlay: tile the noise canvas over a region at low alpha to kill
 * the "too digital" flatness.
 * @param {CanvasRenderingContext2D} ctx
 */
export function grainOverlay(ctx, x, y, w, h, seed, alpha = 0.5) {
  const tile = noiseCanvas(seed, 96, 22);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  const pat = ctx.createPattern(tile, 'repeat');
  if (pat) {
    ctx.fillStyle = pat;
    ctx.fillRect(x, y, w, h);
  }
  ctx.restore();
}

/**
 * Screw head: recessed circle + slot, lit from the top-left.
 * @param {CanvasRenderingContext2D} ctx
 */
export function screwHead(ctx, x, y, r = 3.2, angle = 0.6) {
  const g = ctx.createRadialGradient(x - r * 0.4, y - r * 0.4, r * 0.1, x, y, r);
  g.addColorStop(0, '#6b7280');
  g.addColorStop(0.7, '#3a3f47');
  g.addColorStop(1, '#191c21');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.5)';
  ctx.lineWidth = 0.8;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(10,12,14,0.9)';
  ctx.lineWidth = r * 0.34;
  ctx.beginPath();
  ctx.moveTo(x - Math.cos(angle) * r * 0.62, y - Math.sin(angle) * r * 0.62);
  ctx.lineTo(x + Math.cos(angle) * r * 0.62, y + Math.sin(angle) * r * 0.62);
  ctx.stroke();
}

/**
 * Ventilation slot grid (recessed dark slots).
 * @param {CanvasRenderingContext2D} ctx
 */
export function ventSlots(ctx, x, y, w, h, { cols = 8, rows = 2, slotW, slotH } = {}) {
  const sw = slotW ?? Math.max(4, (w / cols) * 0.55);
  const sh = slotH ?? Math.max(3, (h / rows) * 0.5);
  const dx = w / cols, dy = h / rows;
  ctx.save();
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const sx = x + c * dx + (dx - sw) / 2;
      const sy = y + r * dy + (dy - sh) / 2;
      ctx.fillStyle = '#0c0e11';
      ctx.fillRect(sx, sy, sw, sh);
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      ctx.fillRect(sx, sy + sh, sw, 1);
    }
  }
  ctx.restore();
}
