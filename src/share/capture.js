/**
 * Scene capture (Technical Whitepaper §4.6): re-render the full tidy world
 * into an offscreen canvas — independent of the current pan/zoom — for the
 * result card.
 */

/**
 * @param {{renderFullTo: (ctx: CanvasRenderingContext2D, w: number, h: number) => void}} renderer
 * @param {number} [w] @param {number} [h]
 * @returns {HTMLCanvasElement}
 */
export function captureScene(renderer, w = 1040, h = 620) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  renderer.renderFullTo(c.getContext('2d'), w, h);
  return c;
}

/**
 * toBlob wrapped in a promise, Safari-tolerant.
 * @param {HTMLCanvasElement} canvas
 * @param {string} [type]
 * @returns {Promise<Blob>}
 */
export function canvasToBlob(canvas, type = 'image/png') {
  return new Promise((resolve, reject) => {
    try {
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob returned null'))), type);
    } catch (e) {
      reject(e);
    }
  });
}
