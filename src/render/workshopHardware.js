import { MONO_FONT, roundRectPath, panelGrad, shade } from './lighting.js';
import { screwHead, brushedStripes } from './textures.js';

// Rack faceplates and small controls share a light source at the upper left.
// Deck drawings use a 960 × 260 reference plane. The patch bay uses CSS px.
export function box(g, x, y, w, h, r, fill, edge, stroke = 1) {
  roundRectPath(g, x, y, w, h, r);
  if (fill) { g.fillStyle = fill; g.fill(); }
  if (edge) { g.lineWidth = stroke; g.strokeStyle = edge; g.stroke(); }
}

export function disc(g, x, y, radius, fill, edge, width = 1) {
  g.beginPath();
  g.arc(x, y, radius, 0, 2 * Math.PI);
  if (fill) { g.fillStyle = fill; g.fill(); }
  if (edge) { g.lineWidth = width; g.strokeStyle = edge; g.stroke(); }
}

export function line(g, x, y, x2, y2, width, color) {
  g.beginPath();
  g.moveTo(x, y);
  g.lineTo(x2, y2);
  g.lineWidth = width;
  g.strokeStyle = color;
  g.stroke();
}

export function legend(g, text, x, y, px, color = '#e5eaef', width = 920, align = 'center') {
  g.font = '700 ' + px + 'px ' + MONO_FONT;
  g.textAlign = align;
  g.textBaseline = 'middle';
  g.fillStyle = color;
  g.fillText(text, x, y, width);
}

export function metal(g, x, y, w, h, r, base, high, low) {
  box(g, x, y, w, h, r, panelGrad(g, x, y, w, h, base, high, low), '#080b0f', 2);
  box(g, x + 1, y + 1, w - 2, h - 2, r, null, '#ffffff21');
}

export function chassis(g, x, y, w, h, base = '#30343d') {
  metal(g, x, y, w, h, 8, base, shade(base, 1.45), shade(base, 0.55));
  brushedStripes(g, x + 4, y + 4, w - 8, h - 8, x * 7 + y, { alpha: 0.038 });
  for (const sx of [x + 12, x + w - 12]) {
    for (const sy of [y + 12, y + h - 12]) screwHead(g, sx, sy, 5, (sx + sy) * 0.54);
  }
}

export function lamp(g, x, y, r, color, lit) {
  disc(g, x, y + 1, r + 2, '#000b', '#ffffff35');
  g.save();
  if (lit) { g.shadowBlur = r * 2.5; g.shadowColor = color; }
  disc(g, x, y, r, lit ? color : '#262a2e');
  g.restore();
  disc(g, x - r * 0.24, y - r * 0.34, r * 0.35, lit ? '#ffffffab' : '#ffffff18');
}

export function dial(g, x, y, r, position, accent = '#dae1e9') {
  const outer = r * 1.35;
  for (let i = -5; i <= 5; i++) {
    const a = i * 0.49;
    const dx = Math.sin(a), dy = -Math.cos(a);
    const inner = i % 5 ? 0.94 : 0.86;
    line(g, x + dx * outer * inner, y + dy * outer * inner, x + dx * outer, y + dy * outer, 1.6, '#e7eff6a5');
  }
  disc(g, x + 2, y + 4, r + 1, '#04080d88');
  disc(g, x, y, r, panelGrad(g, x, y - r, 2 * r, 2 * r, '#6e7682', '#d3d8da', '#17191c'), '#06090c');
  disc(g, x, y, r * 0.84, panelGrad(g, x, y - r, 2 * r, 2 * r, '#24292f', '#4a5158', '#131519'), '#111418');
  const angle = (position - 0.5) * 4.9;
  line(g, x + Math.sin(angle) * r * 0.32, y - Math.cos(angle) * r * 0.32,
    x + Math.sin(angle) * r * 0.86, y - Math.cos(angle) * r * 0.86, Math.max(2, r / 7), accent);
}

export function glass(g, x, y, w, h, r = 3) {
  const reflection = g.createLinearGradient(x, y, x + w, y + h);
  reflection.addColorStop(0, '#ffffff26');
  reflection.addColorStop(0.42, '#ffffff09');
  reflection.addColorStop(0.43, '#00000006');
  reflection.addColorStop(1, '#00000038');
  box(g, x, y, w, h, r, reflection, '#ffffff19');
}
