/**
 * Cable color palette (Design Whitepaper §5.1 B/C).
 * High-contrast cycling palette: adjacent cables get maximally distinct hues
 * because assignment walks this list in source-position order.
 */

/** @type {string[]} */
export const CABLE_PALETTE = [
  '#e5484d', // red
  '#e6a13c', // amber
  '#f2d24b', // yellow
  '#3ecf8e', // green
  '#39b6e6', // cyan
  '#4d6ef2', // blue
  '#a15cf2', // violet
  '#f26fb3', // pink
  '#c7ccd2', // gray-metal
];

/** Monochrome mode: every cable renders in this single neutral PVC tone. */
export const MONO_CABLE_COLOR = '#2b2f36';

/**
 * @param {string} hex '#rrggbb'
 * @returns {{r:number,g:number,b:number}}
 */
export function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

/**
 * Hue in degrees (0..360) — fills the Cable.colorHue field of the data model.
 * @param {string} hex
 * @returns {number}
 */
export function hexToHue(hex) {
  const { r, g, b } = hexToRgb(hex);
  const rn = r / 255, gn = g / 255, bn = b / 255;
  const max = Math.max(rn, gn, bn), min = Math.min(rn, gn, bn);
  const d = max - min;
  if (d === 0) return 0;
  let h;
  if (max === rn) h = ((gn - bn) / d) % 6;
  else if (max === gn) h = (bn - rn) / d + 2;
  else h = (rn - gn) / d + 4;
  h *= 60;
  return h < 0 ? h + 360 : h;
}
