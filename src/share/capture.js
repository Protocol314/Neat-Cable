/** Dimensions of the scene window inside the 1200 × 900 result card. */
export const RESULT_SCENE_SIZE = Object.freeze({ w: 1084, h: 482 });

/**
 * Re-render a result view independently of the last gameplay pan or zoom.
 * @param {{renderFullTo: (ctx: CanvasRenderingContext2D, w: number, h: number, options: { focused: boolean, monochrome?: boolean }) => void}} renderer
 * @param {number} [w] @param {number} [h]
 * @param {{monochrome?: boolean}} [options]
 * @returns {HTMLCanvasElement}
 */
export function captureScene(renderer, w = RESULT_SCENE_SIZE.w, h = RESULT_SCENE_SIZE.h, { monochrome } = {}) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  renderer.renderFullTo(c.getContext('2d'), w, h, { focused: true, monochrome });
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
