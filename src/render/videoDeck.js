import { box, disc, line, lamp, legend, metal, glass, chassis } from './workshopHardware.js';
import { panelGrad, roundRectPath } from './lighting.js';
import { ventSlots, screwHead } from './textures.js';

const mint = '#8bf2ba';
const red = '#ff625e';

export function broadcastFace(g) {
  chassis(g, 3, 6, 951, 247, '#252b34');
  metal(g, 18, 169, 924, 70, 6, '#39414b', '#535b66', '#242a31');
  for (let i = 0; i < 9; i++) {
    for (let row = 0; row < 2; row++) {
      const x = 39 + i * 40, y = 179 + row * 25;
      metal(g, x, y, 32, 22, 4, '#a7a7a2', '#ebece7', '#7f8787');
      legend(g, i + 1, x + 16, y + 12, 12, '#242934');
    }
  }
  legend(g, 'PVW', 430, 190, 14, mint);
  legend(g, 'PGM', 430, 216, 14, red);
  for (const x of [492, 552, 612]) {
    box(g, x - 24, 182, 48, 44, 5, '#151a1f', '#525763');
    metal(g, x - 19, 186, 38, 34, 4, '#4b525e', '#727988', '#363d42');
  }
  box(g, 668, 198, 120, 9, 4, '#101319', '#8a8b9270');
  metal(g, 702, 181, 25, 42, 5, '#ada9a3', '#f7efe4', '#565450');
  box(g, 813, 182, 110, 42, 6, '#0b0d10', '#8f969d63');
}

// The preview thumbnails depict the feeds themselves. The program display
// stays dark until the switcher's TAKE action picks the requested source.
function feed(g, name, x, y, w, h, ms) {
  g.save();
  roundRectPath(g, x, y, w, h, 3);
  g.clip();
  g.translate(x, y);
  g.scale(w / 220, h / 106);
  if (name === 'LINK') {
    const colors = ['#acafb1', '#eac93c', '#58bcc2', '#54b66f', '#a24e97', '#dc554c', '#5464aa'];
    colors.forEach((color, i) => box(g, i * 31.5, 0, 32, 84, 0, color));
    box(g, 0, 84, 220, 22, 0, '#0f1317');
    box(g, 35, 84, 62, 22, 0, '#dedddb');
  } else if (name) {
    const sunset = name === 'CAM A';
    const sky = g.createLinearGradient(0, 0, 0, 106);
    sky.addColorStop(0, sunset ? '#3d2869' : '#0c305a');
    sky.addColorStop(0.73, sunset ? '#ff926f' : '#73d7dc');
    sky.addColorStop(1, sunset ? '#e9a853' : '#d6e3fb');
    g.fillStyle = sky;
    g.fillRect(0, 0, 220, 106);
    disc(g, sunset ? 151 : 68, 44 + Math.sin(ms / 1600) * 4, sunset ? 26 : 20, sunset ? '#ffdb85' : '#d9fbff');
    for (let i = 0; i < 3; i++) {
      g.beginPath();
      g.moveTo(-5, 110);
      for (let k = 0; k < 25; k++) {
        const u = k * 10;
        g.lineTo(u, 57 + i * 16 + 13 * Math.sin(0.05 * u + i * 2) - (k % 5 === 2 ? 12 : 0));
      }
      g.lineTo(240, 110);
      g.fillStyle = (sunset ? ['#904669', '#502753', '#211432'] : ['#348da0', '#255276', '#0e263c'])[i];
      g.fill();
    }
    for (let j = 0; j < 12; j++) {
      const u = j * 19, v = 79 + Math.cos(j) * 9;
      box(g, u, v, 17, 40, 0, '#0f1827');
      for (let k = 0; k < 4; k++) box(g, u + 3 + k % 2 * 7, v + 3 + Math.floor(k / 2) * 7, 3, 3, 0, '#ffeda2');
    }
  } else {
    box(g, 0, 0, 220, 106, 0, '#0a1018');
    for (let i = 0; i < 9; i++) line(g, i * 28, 0, i * 28, 106, 1, '#1b2531');
    for (let i = 1; i < 4; i++) line(g, 0, i * 26, 220, i * 26, 1, '#1b2531');
    legend(g, 'NO SIGNAL', 110, 55, 19, '#8595a5');
  }
  for (let n = 0; n < 106; n += 4) line(g, 0, n, 220, n, 1, '#03081732');
  g.restore();
  glass(g, x, y, w, h);
}

export function broadcastLive(g, spec, live, done, ms) {
  const inputs = spec.inputs.filter(i => !spec.leads[i].needs.length);
  const pitch = 606 / inputs.length;
  for (const [col, i] of inputs.entries()) {
    const x = 24 + col * pitch;
    const { out, input } = spec.leads[i];
    box(g, x, 22, pitch - 7, 137, 5, '#101417', '#080a0c');
    feed(g, live[i] && out, x + 6, 28, pitch - 19, 100, ms);
    lamp(g, x + 17, 144, 5, mint, live[i]);
    legend(g, input + (live[i] ? ' / ' + out : ''), x + pitch / 2, 145, 16, '#dce6f2');
    if (live[i]) box(g, 39 + col * 40, 179, 32, 22, 3, mint);
    if (done && i === spec.take) box(g, 39 + col * 40, 204, 32, 22, 3, red);
  }
  // Use the remaining switcher keys as output tallies as the signal
  // reaches each monitor and recorder, even before the final cut.
  for (const [i, lead] of spec.leads.entries()) {
    if (!lead.needs.length) continue;
    const x = 39 + i * 40;
    box(g, x, 179, 32, 22, 3, live[i] ? mint : '#343c47');
    legend(g, lead.out, x + 16, 190, 11, live[i] ? '#14261e' : '#c4d2e0', 28);
  }
  box(g, 630, 22, 305, 137, 6, '#060708', done ? red : '#0f1114', 3);
  feed(g, done && spec.leads[spec.take].out, 636, 28, 293, 100, ms);
  const ready = live.every(Boolean);
  lamp(g, 653, 144, 5, red, done);
  legend(g, done ? 'PGM / ' + spec.leads[spec.take].out : ready ? 'READY TO TAKE' : 'PROGRAM', 783, 144, 18);
  legend(g, done ? 'ON AIR' : 'STBY', 867, 205, 21, done ? red : '#919aa7');
}

const beige = '#cec3a4';
const light = '#f6eccc';
const dark = '#746d5c';

export function retroFace(g, spec) {
  // Desktop tower, floppy drive and a five-inch bay.
  metal(g, 18, 8, 213, 242, 10, beige, light, dark);
  box(g, 36, 26, 177, 40, 3, '#a59e8c', '#6c6252', 2);
  box(g, 42, 30, 165, 20, 3, '#d8d1bb', '#706956');
  box(g, 174, 54, 22, 6, 1, '#544e46');
  box(g, 36, 74, 177, 44, 3, '#bbb29a', '#736d5c');
  box(g, 49, 88, 150, 9, 4, '#201e1b');
  metal(g, 155, 102, 36, 10, 2, beige, light, dark);
  ventSlots(g, 32, 138, 113, 44, { rows: 4, cols: 2, slotW: 49, slotH: 3 });
  metal(g, 168, 137, 34, 34, 5, '#b9b5a3', '#ede4ca', '#867d6a');
  legend(g, 'I/O', 185, 156, 14, '#4e473d');
  box(g, 36, 201, 79, 28, 3, '#4d6162');
  legend(g, 'NC-486', 75, 216, 16, '#f7ead4');
  // Tube, molded lip and picture controls.
  metal(g, 314, 219, 192, 32, 9, beige, '#aba18e', '#756c5c');
  metal(g, 253, 6, 324, 229, 17, beige, light, dark);
  metal(g, 268, 19, 294, 176, 16, '#4e4b41', '#3c3931', '#e2d5b2');
  legend(g, 'MULTISCAN', 331, 214, 13, '#524c44');
  for (let i = 0; i < 4; i++) box(g, 415 + i * 20, 209, 12, 9, 3, '#817763', '#554f41');
  for (const x of [609, 911]) {
    metal(g, x - 20, 16, 55, 134, 6, beige, light, dark);
    for (const y of [50, 108]) {
      disc(g, x + 8, y, 22, '#373735', '#756d5c', 2);
      disc(g, x + 8, y, 15, '#242422', '#53514b', 2);
      disc(g, x + 8, y, 7, '#47443c');
    }
  }
  if (spec.number === 2) {
    box(g, 682, 11, 175, 82, 3, '#e9e7d9', '#a3a294');
    for (const x of [689, 850]) for (let k = 0; k < 6; k++) disc(g, x, 18 + k * 11, 2.5, '#55595e');
    metal(g, 654, 68, 233, 84, 8, beige, light, dark);
    box(g, 668, 86, 205, 16, 4, '#272725');
    legend(g, 'DOT MATRIX', 731, 130, 15, '#474138');
  } else {
    for (let i = 2; i >= 0; i--) {
      const x = 676 + 42 * i, y = 28 - i * 6;
      metal(g, x, y, 120, 119, 5, ['#2b5669', '#8e5830', '#5f576b'][i], '#afa197', '#292629');
      box(g, x + 19, y, 72, 40, 2, '#b6b9ae');
      box(g, x + 62, y + 4, 16, 32, 1, '#323332');
      box(g, x + 10, y + 56, 99, 52, 3, '#eee4bb');
      box(g, x + 10, y + 57, 99, 10, 0, '#bc573b');
      legend(g, 'BOOT  01', x + 60, y + 86, 14, '#474338');
    }
  }
  // Mechanical keys, stepped rows, space bar and two-button mouse.
  metal(g, 595, 166, 281, 80, 6, beige, light, dark);
  for (let j = 0; j < 4; j++) {
    for (let k = 0; k < 16; k++) {
      if (j === 3 && k > 2 && k < 10) continue;
      const color = k > 12 || k === 0 ? '#9e9587' : '#ebe0c6';
      const x = 604 + k * 16.5, y = 172 + j * 17;
      box(g, x, y, 15, 15, 2, color, '#675f52');
      box(g, x + 2, y + 1, 11, 10, 1, '#ffffff24');
    }
  }
  box(g, 653, 223, 115, 15, 3, '#eadfc6', '#6a5e52');
  metal(g, 894, 165, 50, 80, 20, beige, light, dark);
  line(g, 895, 199, 943, 199, 2, dark);
  line(g, 919, 165, 919, 199, 2, dark);
  screwHead(g, 914, 224, 3);
}

export function retroLive(g, spec, live, done, ms) {
  const ink = '#8ef6a4';
  const active = live[0];
  for (const [i, x] of [142, 168, 194].entries()) lamp(g, x, 215, 5, i ? '#88e59d' : '#ffa344', live[i]);
  lamp(g, 531, 214, 5, ink, active);
  box(g, 276, 26, 278, 160, 24, active ? '#102921' : '#141e20', '#0b1113', 4);
  if (active) {
    const rows = ['NC BIOS  4.86', '640 KB   OK', live[1] ? 'KBD      OK' : 'KBD      ...',
      live[2] ? 'MOUSE    OK' : 'MOUSE    ...', done ? 'SYSTEM READY' : 'CHECK I/O'];
    for (const [i, value] of rows.entries()) legend(g, value, 298, 51 + i * 25, 19, ink, 212, 'left');
    if (live[2]) {
      const x = 503 + Math.sin(ms / 610) * 8, y = 120 + Math.cos(ms / 500) * 9;
      g.beginPath();
      g.moveTo(x, y); g.lineTo(x + 17, y + 15); g.lineTo(x + 7, y + 15); g.lineTo(x, y + 22);
      g.fillStyle = ink;
      g.fill();
    }
    if (ms % 980 < 550) box(g, 298, 166, 13, 3, 0, ink);
    for (let y = 36; y <= 174; y += 4) line(g, 286, y, 544, y, 1.1, '#00110e5a');
  }
  glass(g, 277, 27, 276, 158, 22);
  for (const x of [617, 919]) lamp(g, x, 139, 4, '#ffb95c', live[3]);
  for (let i = 5; i < live.length; i++) lamp(g, 146 + (i - 5) * 21, 188, 4, ink, live[i]);
  if (spec.number === 2) {
    lamp(g, 853, 129, 5, '#68ef9c', live[4]);
    if (live[7]) legend(g, 'NEAT!', 769, 40, 23, '#383e47');
  } else lamp(g, 196, 57, 4, ink, live[4]);
}
