import { resultMeta } from './resultMeta.js';
import { formatResult, formatSeconds } from '../game/timer.js';
import { roundRectPath, panelGrad, MONO_FONT } from '../render/lighting.js';
import { screwHead, brushedStripes } from '../render/textures.js';
import { RESULT_SCENE_SIZE } from '../share/capture.js';

// The two captures show the same board at the start and end of play.
const CARD_W = 1200;
const CARD_H = 900;
const EDGE = 58;
const AMBER = '#ffbd59';
const MINT = '#78e2aa';
const ICE = '#91e4ff';

export async function buildResultCard(data) {
  const c = document.createElement('canvas');
  c.width = CARD_W;
  c.height = CARD_H;
  const g = c.getContext('2d');

  const meta = resultMeta(data);
  drawFrame(g, !!data.spec.dailyDate);
  drawHeader(g, data, meta);
  drawWindow(g, EDGE, 'BEFORE', AMBER, data.beforeCanvas);
  drawWindow(g, CARD_W - EDGE - RESULT_SCENE_SIZE.w, 'AFTER', MINT, data.playCanvas);
  drawMeta(g, data.mode, meta);
  drawFooter(g, data);
  return c;
}

function drawWindow(g, x, label, color, scene) {
  const { w, h } = RESULT_SCENE_SIZE;
  const top = 124, y = 190;
  // Keep the legends on the bezel so they never obscure plugs or devices.
  g.fillStyle = '#07090c';
  roundRectPath(g, x - 6, top - 6, w + 12, y - top + h + 12, 12);
  g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.18)';
  g.lineWidth = 2;
  g.stroke();
  g.save();
  roundRectPath(g, x, top, w, y - top + h, 7);
  g.clip();
  g.fillStyle = panelGrad(g, x, top, w, y - top, '#202732', '#313946', '#10151d');
  g.fillRect(x, top, w, y - top);
  g.drawImage(scene, x, y, w, h);

  g.font = '800 37px ' + MONO_FONT;
  g.textAlign = 'center';
  g.fillStyle = color;
  g.fillText(label, x + w / 2, top + 46);
  // Matched rows of status lights flank each label.
  g.shadowColor = color;
  g.shadowBlur = 8;
  for (const offset of [28, w - 68]) {
    for (let i = 0; i < 3; i++) g.fillRect(x + offset + i * 15, top + 29, 10, 8);
  }
  g.restore();
}

function drawFrame(g, daily) {
  // brushed metal bezel
  g.fillStyle = daily
    ? panelGrad(g, 0, 0, CARD_W, CARD_H, '#244656', '#375c72', '#102331')
    : panelGrad(g, 0, 0, CARD_W, CARD_H, '#363d47', '#505965', '#1c2027');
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

function drawHeader(g, { spec, runScore }, { scope, count, perfect }) {
  const left = 70, right = CARD_W - left;
  g.fillStyle = AMBER;
  g.font = (perfect ? '800 56px ' : '800 74px ') + MONO_FONT;
  g.textAlign = 'left';
  g.textBaseline = 'alphabetic';
  g.fillText(perfect ? 'PERFECT NEAT!' : 'NEAT!', left, perfect ? 84 : 91, 470);
  g.textAlign = 'right';
  g.fillStyle = '#f0f2f5';
  g.font = '700 36px ' + MONO_FONT;
  if (spec.dailyDate) {
    g.fillStyle = ICE;
    g.fillText('DAILY CHALLENGE', right, 54);
    g.fillStyle = '#f0f2f5';
    g.font = '700 31px ' + MONO_FONT;
    g.fillText(spec.dailyDate + ' · ' + count, right, 94);
  } else if (spec.workshop) {
    g.fillStyle = spec.accent;
    g.fillText(spec.roomTitle.toUpperCase(), right, 54, 560);
    g.fillStyle = '#f0f2f5';
    g.font = '700 30px ' + MONO_FONT;
    g.fillText('WORKSHOP ' + spec.code + ' · ' + count, right, 94, 560);
  } else if (runScore) {
    g.fillText(scope + ' · ' + count, right, 54, 560);
    g.font = '700 29px ' + MONO_FONT;
    g.fillText('FINAL STAGE ' + String(spec.index).padStart(2, '0') + ' · ' + spec.title, right, 94, 560);
  } else {
    g.fillText(scope + ' · ' + count, right, 78, 560);
  }
}

function drawMeta(g, mode, { score, title, caption }) {
  const left = 86, right = CARD_W - left;
  const plateY = 626, plateH = 204, plateW = CARD_W - EDGE * 2;
  g.fillStyle = panelGrad(g, EDGE, plateY, plateW, plateH, '#151b23', '#202933', '#10151b');
  roundRectPath(g, EDGE, plateY, plateW, plateH, 10);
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
  g.fillText(title, left, 728, 510);
  g.fillStyle = '#b7c0cd';
  g.font = '700 32px ' + MONO_FONT;
  g.fillText(caption, left, 776, 510);

  const timeWidth = right - 650;
  g.textAlign = 'right';
  g.font = '700 32px ' + MONO_FONT;
  if (score) {
    const { timeMs, label, previous, improvementMs } = score;
    const detail = improvementMs ? 'IMPROVED ' + formatSeconds(improvementMs)
      : previous != null ? 'BEST ' + formatResult(previous) : '';
    g.fillStyle = improvementMs ? MINT : '#b7c0cd';
    g.fillText(label, right, detail ? 670 : 685, timeWidth);
    g.fillStyle = '#f0f2f5';
    g.font = '800 82px ' + MONO_FONT;
    g.fillText(formatResult(timeMs), right, detail ? 760 : 775, timeWidth);
    if (detail) {
      g.fillStyle = improvementMs ? MINT : '#b7c0cd';
      g.font = '700 34px ' + MONO_FONT;
      g.fillText(detail, right, 804, timeWidth);
    }
  } else {
    g.fillStyle = '#b7c0cd';
    g.fillText('UNTIMED RUN', right, 685);
    g.fillStyle = MINT;
    g.font = '800 66px ' + MONO_FONT;
    g.fillText(mode === 'routing' ? '4/4 CLIPPED' : mode === 'practice' ? 'COMPLETE' : 'ALL LINKED', right, 771, timeWidth);
  }
}

function drawFooter(g, { spec, streak }) {
  g.fillStyle = '#cbd5e1';
  g.font = '800 32px ' + MONO_FONT;
  g.textAlign = spec.dailyDate ? 'left' : 'center';
  g.fillText('NEAT-CABLE', spec.dailyDate ? 70 : CARD_W / 2, 877);
  if (spec.dailyDate) {
    g.fillStyle = ICE;
    g.textAlign = 'right';
    g.fillText(streak ? streak + '-DAY STREAK' : 'DAILY REPLAY', CARD_W - 70, 877, 560);
  }
}
