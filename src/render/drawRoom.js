import { panelGrad, roundRectPath } from './lighting.js';
import { grainOverlay, screwHead } from './textures.js';

/**
 * Room background: wall gradient, floor, decor furniture (desk / shelf /
 * cable tray), vignette + grain (Design Whitepaper §2.3, §5.1 A).
 * Drawn in world space onto the cached scene layer; vignette is applied in
 * screen space by the renderer.
 */

/**
 * @param {CanvasRenderingContext2D} ctx world-transformed
 * @param {{x:number, y:number, w:number, h:number}} view visible world rect
 * @param {import('../gen/levelGen.js').Level} level
 * @param {{grain?: boolean}} [opts]
 */
export function drawRoom(ctx, view, level, opts = {}) {
  const { world } = level;

  // wall: near-black vertical gradient
  const wall = ctx.createLinearGradient(0, 0, 0, world.h);
  wall.addColorStop(0, '#0b0d10');
  wall.addColorStop(1, '#141821');
  ctx.fillStyle = wall;
  ctx.fillRect(view.x, view.y, view.w, view.h);

  // faint wall panel seams
  ctx.strokeStyle = 'rgba(255,255,255,0.028)';
  ctx.lineWidth = 2;
  const seamStep = 420;
  const s0 = Math.floor(view.x / seamStep) * seamStep;
  for (let x = s0; x < view.x + view.w; x += seamStep) {
    ctx.beginPath();
    ctx.moveTo(x, Math.max(0, view.y));
    ctx.lineTo(x, Math.min(world.floorY, view.y + view.h));
    ctx.stroke();
  }

  // floor band
  const fy = world.floorY;
  if (view.y + view.h > fy) {
    const floor = ctx.createLinearGradient(0, fy, 0, world.h);
    floor.addColorStop(0, '#191d24');
    floor.addColorStop(0.12, '#14171d');
    floor.addColorStop(1, '#0a0c0f');
    ctx.fillStyle = floor;
    ctx.fillRect(view.x, fy, view.w, view.y + view.h - fy);

    // floor/wall junction highlight
    ctx.fillStyle = 'rgba(255,255,255,0.05)';
    ctx.fillRect(view.x, fy, view.w, 1.5);

    // tile seams with a hint of perspective
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 1;
    const tile = 180;
    const t0 = Math.floor(view.x / tile) * tile;
    for (let x = t0; x < view.x + view.w + tile; x += tile) {
      ctx.beginPath();
      ctx.moveTo(x, fy);
      ctx.lineTo(x + 26, world.h);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(view.x, fy + 22);
    ctx.lineTo(view.x + view.w, fy + 22);
    ctx.stroke();
  }

  for (const d of level.decor) {
    if (d.kind === 'desk') paintDesk(ctx, d);
    else if (d.kind === 'shelfUnit') paintShelf(ctx, d);
    else if (d.kind === 'tray') paintTray(ctx, d);
  }

  if (opts.grain !== false) {
    grainOverlay(ctx, view.x, view.y, view.w, view.h, 777, 0.35);
  }
}

/** Desk: laminated slab + steel legs. */
function paintDesk(ctx, d) {
  const slabH = 26;
  // legs
  ctx.fillStyle = '#20242b';
  ctx.fillRect(d.x + 26, d.y + slabH, 16, d.legH - slabH);
  ctx.fillRect(d.x + d.w - 42, d.y + slabH, 16, d.legH - slabH);
  ctx.fillStyle = 'rgba(255,255,255,0.05)';
  ctx.fillRect(d.x + 26, d.y + slabH, 2, d.legH - slabH);
  ctx.fillRect(d.x + d.w - 42, d.y + slabH, 2, d.legH - slabH);
  // slab
  ctx.fillStyle = panelGrad(ctx, d.x, d.y, d.w, slabH, '#262b33', '#3a4049', '#171a20');
  roundRectPath(ctx, d.x, d.y, d.w, slabH, 6);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.09)';
  ctx.fillRect(d.x + 3, d.y + 1.5, d.w - 6, 1.5);
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.fillRect(d.x, d.y + slabH - 2, d.w, 2);
}

/** Lab shelf: uprights + boards under each row. */
function paintShelf(ctx, d) {
  const boardH = 18;
  const bottom = d.rows[d.rows.length - 1];
  // uprights
  for (const ux of [d.x + 8, d.x + d.w - 24]) {
    ctx.fillStyle = '#252a32';
    ctx.fillRect(ux, d.y, 16, bottom + d.legH - d.y);
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.fillRect(ux, d.y, 2.5, bottom + d.legH - d.y);
    // mounting holes
    ctx.fillStyle = '#0d0f13';
    for (let hy = d.y + 18; hy < bottom + d.legH - 12; hy += 42) {
      ctx.beginPath();
      ctx.arc(ux + 8, hy, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // boards
  for (const ry of d.rows) {
    ctx.fillStyle = panelGrad(ctx, d.x, ry, d.w, boardH, '#2b313a', '#454c58', '#1a1e25');
    roundRectPath(ctx, d.x, ry, d.w, boardH, 4);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(d.x + 2, ry + 1, d.w - 4, 1.4);
    ctx.fillStyle = 'rgba(0,0,0,0.42)';
    ctx.fillRect(d.x, ry + boardH - 2, d.w, 2);
  }
}

/** Overhead cable ladder/tray (The F). */
function paintTray(ctx, d) {
  const railH = 10;
  ctx.fillStyle = '#2b313a';
  ctx.fillRect(d.x1, d.y - 4, d.x2 - d.x1, railH);
  ctx.fillRect(d.x1, d.y - 34, d.x2 - d.x1, railH);
  ctx.fillStyle = 'rgba(255,255,255,0.07)';
  ctx.fillRect(d.x1, d.y - 34, d.x2 - d.x1, 1.6);
  ctx.fillRect(d.x1, d.y - 4, d.x2 - d.x1, 1.6);
  // rungs
  ctx.fillStyle = '#232830';
  for (let x = d.x1 + 22; x < d.x2 - 10; x += 64) {
    ctx.fillRect(x, d.y - 30, 12, 32);
    ctx.fillStyle = 'rgba(255,255,255,0.05)';
    ctx.fillRect(x, d.y - 30, 2, 32);
    ctx.fillStyle = '#232830';
  }
  // hangers to the ceiling
  ctx.strokeStyle = '#1d2128';
  ctx.lineWidth = 6;
  for (let x = d.x1 + 90; x < d.x2 - 40; x += 460) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, d.y - 34);
    ctx.stroke();
  }
  for (let x = d.x1 + 60; x < d.x2 - 20; x += 230) screwHead(ctx, x, d.y + 1, 2.6, 1.2);
}

/**
 * Draw the screen-space vignette with the transform reset.
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} w CSS px @param {number} h CSS px
 */
export function drawVignette(ctx, w, h) {
  const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.42, w / 2, h / 2, Math.hypot(w, h) * 0.6);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(0,0,0,0.45)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}
