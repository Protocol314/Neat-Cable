import { resultMeta } from './resultMeta.js';
import { formatResult, formatSeconds } from '../game/timer.js';
import { roundRectPath, panelGrad, MONO_FONT } from '../render/lighting.js';
import { screwHead, brushedStripes } from '../render/textures.js';
import { RESULT_SCENE_SIZE } from '../share/capture.js';

/**
 * Result card composition (Technical Whitepaper §4.6): a 1200×900 PNG with a
 * skeuomorphic metal bezel framing the tidy scene capture plus run metadata.
 * All strings English.
 */

const CARD_W = 1200;
const CARD_H = 900;
const INNER = { x: 58, y: 140, ...RESULT_SCENE_SIZE };

export async function buildResultCard(data) {
  const { playCanvas } = data;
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

  drawMeta(g, data.mode, resultMeta(data));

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

function drawMeta(g, mode, { score, title, scope, count, caption, perfect }) {
  // The stage reads at social-preview size before the scene is opened.
  const left = 86, right = CARD_W - left;
  g.fillStyle = '#e6a13c';
  g.font = '800 72px ' + MONO_FONT;
  g.textAlign = 'left';
  g.textBaseline = 'alphabetic';
  if (perfect) g.font = '800 52px ' + MONO_FONT;
  g.fillText(perfect ? 'PERFECT NEAT!' : 'NEAT!', left, 102, 470);
  g.textAlign = 'right';
  g.fillStyle = '#f0f2f5';
  g.font = '700 30px ' + MONO_FONT;
  g.fillText(scope + ' · ' + count, right, 93, perfect ? 530 : 684);

  const plateY = 648, plateH = 200;
  g.fillStyle = panelGrad(g, INNER.x, plateY, INNER.w, plateH, '#151b23', '#202933', '#10151b');
  roundRectPath(g, INNER.x, plateY, INNER.w, plateH, 10);
  g.fill();
  g.strokeStyle = '#555d69';
  g.lineWidth = 2;
  g.stroke();
  g.strokeStyle = '#343e4a';
  g.beginPath();
  g.moveTo(622, plateY + 28);
  g.lineTo(622, plateY + plateH - 28);
  g.stroke();

  g.textAlign = 'left';
  g.fillStyle = '#f0f2f5';
  g.font = '800 48px ' + MONO_FONT;
  g.fillText(title, left, 748, 510);
  g.fillStyle = '#b7c0cd';
  g.font = '700 32px ' + MONO_FONT;
  g.fillText(caption, left, 796, 510);

  const timeWidth = right - 650;
  g.textAlign = 'right';
  g.font = '700 32px ' + MONO_FONT;
  if (score) {
    const { timeMs, label, previous, improvementMs } = score;
    const detail = improvementMs ? 'IMPROVED ' + formatSeconds(improvementMs)
      : previous != null ? 'BEST ' + formatResult(previous) : '';
    g.fillStyle = improvementMs ? '#78e2aa' : '#b7c0cd';
    g.fillText(label, right, detail ? 690 : 705, timeWidth);
    g.fillStyle = '#f0f2f5';
    g.font = '800 82px ' + MONO_FONT;
    g.fillText(formatResult(timeMs), right, detail ? 780 : 795, timeWidth);
    if (detail) {
      g.fillStyle = improvementMs ? '#78e2aa' : '#b7c0cd';
      g.font = '700 32px ' + MONO_FONT;
      g.fillText(detail, right, 824, timeWidth);
    }
  } else {
    g.fillStyle = '#b7c0cd';
    g.fillText('UNTIMED RUN', right, 705);
    g.fillStyle = '#78e2aa';
    g.font = '800 66px ' + MONO_FONT;
    g.fillText(mode === 'routing' ? '4/4 CLIPPED' : mode === 'practice' ? 'COMPLETE' : 'ALL LINKED', right, 791, timeWidth);
  }

  g.fillStyle = '#b7c0cd';
  g.font = '700 30px ' + MONO_FONT;
  g.textAlign = 'center';
  g.fillText('NEAT-CABLE', CARD_W / 2, 882);
}
