import { TIER_PARAMS } from '../config/tiers.js';
import { MODES } from '../game/modes.js';
import { formatMs } from '../game/timer.js';
import { roundRectPath, panelGrad, MONO_FONT } from '../render/lighting.js';
import { screwHead, brushedStripes } from '../render/textures.js';

/**
 * Result card composition (Technical Whitepaper §4.6): a 1200×900 PNG with a
 * skeuomorphic metal bezel framing the tidy scene capture plus run metadata.
 * All strings English.
 */

const CARD_W = 1200;
const CARD_H = 900;
const INNER = { x: 80, y: 84, w: 1040, h: 620 };

/**
 * @param {{
 *   playCanvas: HTMLCanvasElement,
 *   spec: import('../config/levels.js').LevelSpec,
 *   mode: 'cleaning'|'plugging',
 *   monochrome: boolean,
 *   timeMs: number|null, null = untimed run (Plugging)
 *   best: number|null,
 *   isRecord: boolean,
 * }} data
 * @returns {Promise<HTMLCanvasElement>}
 */
export async function buildResultCard({ playCanvas, spec, mode, monochrome, timeMs, best, isRecord }) {
  const c = document.createElement('canvas');
  c.width = CARD_W;
  c.height = CARD_H;
  const g = c.getContext('2d');

  drawFrame(g);

  // inner window: dark inset + captured scene
  g.fillStyle = '#07090c';
  roundRectPath(g, INNER.x - 6, INNER.y - 6, INNER.w + 12, INNER.h + 12, 10);
  g.fill();
  g.save();
  roundRectPath(g, INNER.x, INNER.y, INNER.w, INNER.h, 6);
  g.clip();
  g.drawImage(playCanvas, INNER.x, INNER.y, INNER.w, INNER.h);
  g.restore();
  // window bevel
  g.strokeStyle = 'rgba(0,0,0,0.65)';
  g.lineWidth = 2;
  roundRectPath(g, INNER.x - 1, INNER.y - 1, INNER.w + 2, INNER.h + 2, 7);
  g.stroke();
  g.strokeStyle = 'rgba(255,255,255,0.08)';
  roundRectPath(g, INNER.x - 5, INNER.y - 5, INNER.w + 10, INNER.h + 10, 9);
  g.stroke();

  drawMeta(g, { spec, mode, timeMs, best, isRecord });
  if (monochrome) drawBadge(g, 'MONOCHROME MODE');

  return c;
}

function drawFrame(g) {
  // brushed metal bezel
  g.fillStyle = panelGrad(g, 0, 0, CARD_W, CARD_H, '#3a3f47', '#5b6270', '#1c2027');
  g.fillRect(0, 0, CARD_W, CARD_H);
  brushedStripes(g, 0, 0, CARD_W, CARD_H, 424242, { horizontal: true, alpha: 0.05, count: 320 });
  g.strokeStyle = 'rgba(255,255,255,0.14)';
  g.lineWidth = 2;
  g.strokeRect(3, 3, CARD_W - 6, CARD_H - 6);
  g.strokeStyle = 'rgba(0,0,0,0.5)';
  g.strokeRect(0.5, 0.5, CARD_W - 1, CARD_H - 1);
  screwHead(g, 34, 34, 9, 0.5);
  screwHead(g, CARD_W - 34, 34, 9, 2.2);
  screwHead(g, 34, CARD_H - 34, 9, 1.4);
  screwHead(g, CARD_W - 34, CARD_H - 34, 9, 0.1);
}

function drawMeta(g, { spec, mode, timeMs, best, isRecord }) {
  const tierLabel = TIER_PARAMS[spec.tier].label.toUpperCase();
  const y0 = 742;

  // headline
  g.fillStyle = '#e6a13c';
  g.font = `800 74px ${MONO_FONT}`;
  g.textAlign = 'left';
  g.textBaseline = 'alphabetic';
  g.fillText('NEAT!', 84, y0 + 46);

  // level line
  g.fillStyle = 'rgba(231,235,240,0.85)';
  g.font = `700 25px ${MONO_FONT}`;
  g.fillText(spec.title, 84, y0 + 92);
  g.fillStyle = 'rgba(139,148,163,0.95)';
  g.font = `500 17px ${MONO_FONT}`;
  g.fillText(`${tierLabel} ${String(spec.index).padStart(2, '0')} · ${MODES[mode].label.toUpperCase()} · ${spec.cableCount} CABLES`, 84, y0 + 122);

  // time block (right-aligned) — untimed runs show a completion stamp instead
  g.textAlign = 'right';
  if (timeMs != null) {
    g.fillStyle = 'rgba(139,148,163,0.9)';
    g.font = `500 16px ${MONO_FONT}`;
    g.fillText('TIME', CARD_W - 84, y0 + 4);
    g.fillStyle = '#e7ebf0';
    g.font = `800 58px ${MONO_FONT}`;
    g.fillText(formatMs(timeMs), CARD_W - 84, y0 + 60);
    if (best != null) {
      g.fillStyle = isRecord ? '#3ecf8e' : 'rgba(139,148,163,0.9)';
      g.font = `600 20px ${MONO_FONT}`;
      g.fillText(isRecord ? 'New Record!' : `Best ${formatMs(best)}`, CARD_W - 84, y0 + 96);
    }
  } else {
    g.fillStyle = 'rgba(139,148,163,0.9)';
    g.font = `500 16px ${MONO_FONT}`;
    g.fillText('UNTIMED', CARD_W - 84, y0 + 4);
    g.fillStyle = '#3ecf8e';
    g.font = `800 44px ${MONO_FONT}`;
    g.fillText('ALL LINKED', CARD_W - 84, y0 + 56);
  }

  // wordmark
  g.textAlign = 'right';
  g.fillStyle = 'rgba(231,235,240,0.4)';
  g.font = `700 15px ${MONO_FONT}`;
  g.fillText('N E A T - C A B L E', CARD_W - 84, y0 + 126);
}

function drawBadge(g, text) {
  g.font = `700 16px ${MONO_FONT}`;
  const w = g.measureText(text).width + 36;
  const x = 84, y = 108;
  roundRectPath(g, x, y, w, 36, 8);
  g.fillStyle = 'rgba(13,15,18,0.85)';
  g.fill();
  g.strokeStyle = '#e7ebf0';
  g.lineWidth = 1.6;
  g.stroke();
  g.fillStyle = '#e7ebf0';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, x + w / 2, y + 19);
  g.textBaseline = 'alphabetic';
}
