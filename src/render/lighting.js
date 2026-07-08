/**
 * Unified lighting utilities (Design Whitepaper §5.3).
 * EVERY draw function shares the same top-left light: highlights offset
 * up-left, shadows offset down-right. Centralizing the constants here keeps
 * the whole scene reading as one physical space.
 */

/** Normalized light direction (top-left). */
export const LIGHT = { x: -0.6, y: -0.8 };

/** Canvas font stacks (max two families; no webfont downloads — self-contained). */
export const MONO_FONT = "ui-monospace, 'JetBrains Mono', 'Cascadia Mono', Consolas, monospace";
export const SANS_FONT = "'Inter', system-ui, 'Segoe UI', sans-serif";

/**
 * Rounded-rect path (manual — uniform support, and usable on any ctx).
 * @param {CanvasRenderingContext2D} ctx
 */
export function roundRectPath(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.arcTo(x + w, y, x + w, y + rr, rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.arcTo(x + w, y + h, x + w - rr, y + h, rr);
  ctx.lineTo(x + rr, y + h);
  ctx.arcTo(x, y + h, x, y + h - rr, rr);
  ctx.lineTo(x, y + rr);
  ctx.arcTo(x, y, x + rr, y, rr);
  ctx.closePath();
}

/**
 * Panel gradient: top-left highlight → base → bottom shadow.
 * @param {CanvasRenderingContext2D} ctx
 * @returns {CanvasGradient}
 */
export function panelGrad(ctx, x, y, w, h, base, hi, lo) {
  const g = ctx.createLinearGradient(x, y, x + w * 0.12, y + h);
  g.addColorStop(0, hi);
  g.addColorStop(0.28, base);
  g.addColorStop(1, lo);
  return g;
}

/** @returns {{r:number,g:number,b:number}} */
export function parseHex(hex) {
  const n = parseInt(hex.slice(1), 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

/**
 * Multiply a hex color's brightness. f > 1 lightens, f < 1 darkens.
 * @param {string} hex @param {number} f
 * @returns {string}
 */
export function shade(hex, f) {
  const { r, g, b } = parseHex(hex);
  const c = (v) => Math.max(0, Math.min(255, Math.round(v * f)));
  return `rgb(${c(r)},${c(g)},${c(b)})`;
}

/**
 * @param {string} hex @param {number} a 0..1
 * @returns {string}
 */
export function withAlpha(hex, a) {
  const { r, g, b } = parseHex(hex);
  return `rgba(${r},${g},${b},${a})`;
}

/**
 * Beveled inset: dark top-left inner edge + light bottom-right inner edge —
 * reads as a recess under the shared light.
 * @param {CanvasRenderingContext2D} ctx
 */
export function insetBevel(ctx, x, y, w, h, r = 2, strength = 0.5) {
  ctx.save();
  ctx.lineWidth = 1;
  roundRectPath(ctx, x + 0.5, y + 0.5, w - 1, h - 1, r);
  ctx.strokeStyle = `rgba(0,0,0,${0.55 * strength})`;
  ctx.stroke();
  roundRectPath(ctx, x + 1, y + 1, w - 1, h - 1, r);
  ctx.strokeStyle = `rgba(255,255,255,${0.10 * strength})`;
  ctx.stroke();
  ctx.restore();
}

/**
 * Soft radial glow (LED / snap ring). Backed by a per-color sprite cache —
 * creating radial gradients per glow per frame was the top frame-time cost
 * on Insane/What The (hundreds of lit ports).
 */
/** @type {Map<string, HTMLCanvasElement>} */
const glowSprites = new Map();

function glowSprite(color) {
  let c = glowSprites.get(color);
  if (!c) {
    c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, withAlpha(color, 1));
    grad.addColorStop(0.4, withAlpha(color, 0.45));
    grad.addColorStop(1, withAlpha(color, 0));
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
    glowSprites.set(color, c);
  }
  return c;
}

/**
 * @param {CanvasRenderingContext2D} ctx
 */
export function glowDot(ctx, x, y, r, color, alpha = 0.8) {
  const s = glowSprite(color);
  const prev = ctx.globalAlpha;
  ctx.globalAlpha = prev * alpha;
  ctx.drawImage(s, x - r, y - r, r * 2, r * 2);
  ctx.globalAlpha = prev;
}
