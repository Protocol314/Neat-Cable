import { BOARD, TRAYS } from '../engine/routingClips.js';
import { MONO_CABLE_COLOR } from '../config/palette.js';
import { cablePath, strokeCableStack } from './drawCable.js';
import { drawConnector } from './drawConnector.js';
import { panelGrad, roundRectPath, glowDot, MONO_FONT } from './lighting.js';
import { brushedStripes, screwHead, ventSlots } from './textures.js';

const mint = '#72f0b2';

function panel(g, x, y, w, h, r, colors, edge = '#53616e') {
  roundRectPath(g, x, y, w, h, r);
  g.fillStyle = panelGrad(g, x, y, w, h, ...colors);
  g.fill();
  g.strokeStyle = edge;
  g.lineWidth = 1.4;
  g.stroke();
}

function label(g, name, x, y, size, color = '#b4c2cf') {
  g.fillStyle = color;
  g.font = '700 ' + size + 'px ' + MONO_FONT;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(name, x, y);
}

function screwPair(g, left, y) {
  screwHead(g, left, y, 4, 0.4);
  screwHead(g, BOARD.w - left, y, 4, 1.6);
}

function chassis(g, board) {
  panel(g, 1, 1, 638, 542, 12, ['#242e38', '#141c25', '#0e141b']);
  brushedStripes(g, 4, 4, 632, 536, 351, { alpha: 0.03, count: 130 });
  for (let x = 24; x < 640; x += 20) {
    for (let y = 108; y < 540; y += 20) {
      g.fillStyle = '#0b1119';
      g.fillRect(x, y, 4, 4);
      g.fillStyle = '#303b46';
      g.fillRect(x, y + 4, 4, 1);
    }
  }
  panel(g, 9, 10, 622, 85, 6, ['#485561', '#323e49', '#1a232e']);
  brushedStripes(g, 12, 12, 615, 80, 64, { alpha: 0.08, count: 40 });
  screwPair(g, 23, 22);
  screwPair(g, 18, 526);
  label(g, 'RACK A', 100, 26, 16);
  label(g, 'RACK B', 540, 26, 16);
  label(g, 'NC / 04', 320, 36, 23, '#d9e1e8');
  ventSlots(g, 192, 29, 60, 38, { cols: 6, rows: 3 });
  ventSlots(g, 388, 29, 60, 38, { cols: 6, rows: 3 });
  for (const [i, wire] of board.wires.entries()) {
    const x = 290 + i * 20;
    if (wire.clipped) glowDot(g, x, 64, 14, mint);
    g.fillStyle = wire.clipped ? mint : '#131c24';
    g.fillRect(x - 5, 61, 10, 6);
    for (const p of [wire.a, wire.b]) {
      panel(g, p.x - 16, 43, 32, 34, 4, ['#111921', '#24303b', '#0b1016']);
    }
  }
}

function tray(g, { y }, highlight) {
  panel(g, 94, y - 39, 452, 78, 7, ['#52616f', '#313b46', '#18212c'], highlight ? '#e6aa58' : '#586573');
  panel(g, 105, y - 24, 430, 48, 5, ['#090e14', '#151e26', '#1a2531'], '#161f27');
  for (const dy of [-13, 13]) {
    g.strokeStyle = '#4c5a66';
    g.setLineDash([8, 6]);
    g.beginPath();
    g.moveTo(108, y + dy);
    g.lineTo(532, y + dy);
    g.stroke();
    g.setLineDash([]);
    screwPair(g, 102, y + dy * 2.2);
  }
}

function catches(g, board, target, preview) {
  const { name, y } = target;
  const count = board.wires.filter((wire) => wire.tray === target && wire.clipped).length;
  const color = count === 2 ? mint : preview === target ? '#ffd58c' : '#dae3ee';
  for (const x of [189, 451]) {
    panel(g, x - 13, y - 36, 26, 72, 5, ['#8997a2', '#566878', '#24323e']);
    for (const dy of [-26, 26]) screwHead(g, x, y + dy, 3.5, 0.8);
    g.fillStyle = count === 2 ? mint : '#192530';
    g.fillRect(x - 8, y - 2, 16, 4);
  }
  panel(g, 220, y - 26, 200, 52, 6, ['#24303c', '#121a24', '#18212b'], color);
  label(g, name + '  ' + count + '/2', 320, y + 1, 24, color);
}

function drawWire(g, wire, mono, selected) {
  const { cable, a, b } = wire;
  const color = mono ? MONO_CABLE_COLOR : cable.color;
  const path = cablePath(cable.particles);
  if (mono) {
    g.strokeStyle = '#82909b';
    g.lineWidth = cable.gauge + 2;
    g.stroke(path);
  }
  strokeCableStack(g, path, cable.gauge, color, { highlight: selected });
  for (const p of [a, b]) {
    g.save();
    g.translate(p.x, p.y);
    g.scale(1.5, 1.5);
    drawConnector(g, { x: 0, y: 0, type: cable.type, mono, color, seated: true, locked: true });
    g.restore();
  }
}

/** The completed compact view fits the existing landscape PNG window. */
export function drawRouting(canvas, board, mono, preview = null, card = false) {
  const g = canvas.getContext('2d');
  g.save();
  g.fillStyle = '#0e141b';
  g.fillRect(0, 0, canvas.width, canvas.height);
  const scale = Math.min(canvas.width / BOARD.w, canvas.height / (card ? 384 : BOARD.h));
  g.translate((canvas.width - scale * BOARD.w) / 2, 0);
  g.scale(scale, scale);
  chassis(g, board);
  for (const rail of TRAYS) tray(g, rail, preview === rail);
  for (const wire of board.wires) if (wire.clipped) drawWire(g, wire, mono, false);
  for (const wire of board.wires) {
    if (wire.clipped || wire === board.selected) continue;
    g.globalAlpha = board.selected ? 0.4 : 1;
    drawWire(g, wire, mono, false);
  }
  g.globalAlpha = 1;
  if (board.selected) drawWire(g, board.selected, mono, true);
  for (const rail of TRAYS) catches(g, board, rail, preview);
  if (board.complete) {
    label(g, '✓  PERFECT ROUTING', 320, 430, 30, mint);
    label(g, '4 / 4   CLIPS LOCKED', 320, 472, 17);
  }
  g.restore();
}
