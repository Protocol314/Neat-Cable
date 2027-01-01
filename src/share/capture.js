import { boardBounds } from '../engine/camera.js';
import { loadLevel } from '../game/level.js';
import { drawRoom, drawVignette } from '../render/drawRoom.js';
import { drawDevices } from '../render/drawDevice.js';
import { drawDeviceEffects } from '../render/deviceEffects.js';
import { drawCable } from '../render/drawCable.js';

export const RESULT_SCENE_SIZE = Object.freeze({ w: 532, h: 408 });

/** Both panes use the union of the settled cable curves and device outlines.
 * The player's camera, hover, selection and startup animation never enter the PNG. */
export function sceneView(games, aspect) {
  const regions = games.map(game => boardBounds(game, { includeCurves: true }));
  const left = Math.min(...regions.map(r => r.x));
  const top = Math.min(...regions.map(r => r.y));
  const right = Math.max(...regions.map(r => r.x + r.w));
  const bottom = Math.max(...regions.map(r => r.y + r.h));
  const h = Math.max(bottom - top + 64, (right - left + 64) / aspect);
  const w = h * aspect;
  return { x: (left + right - w) / 2, y: (top + bottom - h) / 2, w, h };
}

export function captureScene(game, { monochrome, labels = true, size = RESULT_SCENE_SIZE, view } = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = size.w;
  canvas.height = size.h;
  const g = canvas.getContext('2d');
  view ??= sceneView([game], size.w / size.h);
  const k = size.w / view.w;
  g.fillStyle = '#0b0d10';
  g.fillRect(0, 0, size.w, size.h);
  g.save();
  g.setTransform(k, 0, 0, k, -view.x * k, -view.y * k);
  drawRoom(g, view, game.level);
  drawDevices(g, game.level.devices, view, { labels });
  drawDeviceEffects(g, game.equipment, view, k);
  for (const cable of game.level.cables) {
    drawCable(g, cable, { portsById: game.portsById, mono: monochrome, zoom: k, thumbnail: true, showTag: false });
  }
  g.restore();
  drawVignette(g, size.w, size.h);
  return canvas;
}

export function initialBoard(spec, mode, mono) {
  const game = loadLevel(spec, mode === 'plugging' ? mode : 'cleaning', mono);
  game.settle();
  return game;
}

// Recreate the exact seeded start only after winning. Do not keep another
// physics world or screenshot alive throughout gameplay.
export function capturePair(game, monochrome, labels) {
  const { spec, mode, monochrome: startMono } = game.level;
  const start = initialBoard(spec, mode, startMono);
  const view = sceneView([start, game], RESULT_SCENE_SIZE.w / RESULT_SCENE_SIZE.h);
  return {
    beforeCanvas: captureScene(start, { monochrome: startMono, labels, view }),
    playCanvas: captureScene(game, { monochrome, labels, view }),
  };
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
