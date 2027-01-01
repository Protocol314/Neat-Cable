import { BOOT_LENGTH, JACK_TIP } from '../engine/patchLeads.js';
import { box, disc, line, metal } from './workshopHardware.js';
import { panelGrad } from './lighting.js';

// The socket and hanging nose share the same key and pin geometry.
// Offset ears are part of the D-sub shell, never separate touch targets.
function dSub(g, type, male, r) {
  const vga = type === 'VGA';
  const dx = (vga ? 1.33 : 1.49) * r;
  for (const side of [-1, 1]) {
    disc(g, side * dx, 0, r * 0.18, '#b1b7bb', '#151921');
    disc(g, side * dx, 0, r * 0.08, '#15181b');
  }
  g.beginPath();
  const w = dx - 0.22 * r;
  g.moveTo(-w, -r * 0.64);
  g.lineTo(w, -r * 0.64);
  g.lineTo(w - 0.21 * r, r * 0.64);
  g.lineTo(-w + 0.21 * r, r * 0.64);
  g.closePath();
  g.fillStyle = vga ? '#3661ae' : '#a06184';
  g.fill();
  g.strokeStyle = '#d4d8d8';
  g.lineWidth = r * 0.15;
  g.stroke();
  const rows = vga ? 3 : 2;
  for (let k = 0; k < rows; k++) {
    const n = vga ? 5 : 13 - k;
    for (let j = 0; j < n; j++) {
      const x = (j - (n - 1) / 2) * (w * 1.48 / n);
      disc(g, x, (k - (rows - 1) / 2) * r * 0.34, r * (vga ? 0.089 : 0.055), male ? '#ffe495' : '#091324');
    }
  }
}

function contactFace(g, type, r, male) {
  if (type === 'VGA' || type === 'DB25') return dSub(g, type, male, r);
  const pin = male ? '#f8cc71' : '#04070e';
  if (type === 'LC' || type === 'RJ45') {
    const optic = type === 'LC';
    metal(g, -r, -r * 0.78, r * 2, r * 1.56, r * 0.18, optic ? '#5197ba' : '#77808a', '#c2ccd1', '#273138');
    if (optic) {
      for (const side of [-1, 1]) {
        box(g, side * r * 0.44 - r * 0.33, -r * 0.52, r * 0.66, r * 1.04, r * 0.1, '#0b1720');
        disc(g, side * r * 0.44, 0, r * 0.18, male ? '#eae5cf' : '#35566a');
      }
    } else {
      box(g, -r * 0.76, -r * 0.52, r * 1.52, r, 1, '#070c12');
      box(g, -0.36 * r, 0.28 * r, 0.72 * r, 0.37 * r, 0, '#070c12');
      for (let j = 0; j < 8; j++) line(g, (j - 3.5) * 0.17 * r, -0.48 * r,
        (j - 3.5) * 0.17 * r, -0.12 * r, 0.08 * r, '#f2cb7b');
    }
    return;
  }
  disc(g, 0, 0, r, panelGrad(g, -r, -r, r * 2, r * 2, '#777e88', '#eef1e3', '#373c46'), '#10131a');
  disc(g, 0, 0, r * 0.72, '#22262c', '#050509');
  if (type === 'XLR' || type === 'PS/2') {
    const ps = type === 'PS/2';
    const pins = ps ? [[-4, -2], [4, -2], [-3, 1], [3, 1], [-2, 4], [2, 4]]
      : [[-3.4, -2], [3.4, -2], [0, 3.8]];
    for (const [x, y] of pins) disc(g, x * r / 10, y * r / 10, r * (ps ? 0.1 : 0.16), pin, '#73818a', 0.65);
    box(g, -r * 0.14, -r * 0.67, r * 0.28, r * (ps ? 0.5 : 0.2), 0, '#07090c');
  } else if (type === 'BNC') {
    disc(g, 0, 0, r * 0.48, '#d6d0bb');
    disc(g, 0, 0, r * 0.22, pin, '#ac8e4b');
    for (const s of [-1, 1]) box(g, s * r - r * 0.13, -r * 0.18, r * 0.26, r * 0.36, 0, '#b1b7be');
  } else {
    disc(g, 0, 0, r * 0.49, '#030508', '#d5cebc', r * 0.09);
  }
}

export function socket(g, x, y, type, r) {
  g.save();
  g.translate(x, y);
  contactFace(g, type, r, false);
  g.restore();
}

export function boot(g, x, y, r, color, type, source, loose = false) {
  g.save();
  g.translate(x, y);
  if (source) g.scale(1, -1);
  const w = (type === 'VGA' || type === 'DB25' ? 2.5 : 1.44) * r;
  const body = panelGrad(g, -w / 2, -r, w, r * 2, '#343c49', '#6a7584', '#141820');
  box(g, -r * 0.37, -r * BOOT_LENGTH, r * 0.74, r, 1, color, '#0b0e12');
  box(g, -w / 2, -r * 1.2, w, r * 1.73, 0.22 * r, body, '#08090c', 1.5);
  if (loose && (type === 'TRS' || type === 'TS')) {
    const nose = panelGrad(g, 0, 0, r, r, '#f0d188', '#a06b2d', '#ae813f');
    box(g, -r * 0.27, 0, r * 0.54, JACK_TIP * r, r * 0.2, nose, '#22180e');
    for (const dy of type === 'TS' ? [1.3] : [0.85, 1.3]) {
      box(g, -r * 0.25, dy * r, r * 0.5, 0.14 * r, 0, '#1d2025');
    }
  } else if (loose) {
    g.save();
    g.translate(0, r * 0.7);
    contactFace(g, type, 0.86 * r, true);
    g.restore();
  }
  box(g, -w * 0.44, -r * 0.96, w * 0.88, r * 0.36, r * 0.06, color);
  line(g, -w * 0.29, -r * 0.29, w * 0.29, -r * 0.29, 1, '#ffffff51');
  g.restore();
}
