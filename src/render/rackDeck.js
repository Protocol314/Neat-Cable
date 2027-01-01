import { chassis, box, line, legend, lamp, metal } from './workshopHardware.js';
import { ventSlots, screwHead } from './textures.js';

function rackWidth(spec) { return 678 / (spec.cableCount / 2); }

export function rackFace(g, spec) {
  chassis(g, 4, 5, 256, 250, '#354451');
  legend(g, 'OPTICAL  /  ODF', 132, 36, 18, '#beeefe');
  for (let i = 0; i < spec.cableCount / 2; i++) {
    const y = 64 + i * 34;
    metal(g, 21, y - 12, 221, 32, 3, '#202a35', '#3a404c', '#121a22');
    for (let k = 0; k < 6; k++) {
      const x = 33 + k * 29;
      box(g, x, y - 4, 24, 18, 2, '#619ac1', '#101821');
      for (const dx of [3, 13]) box(g, x + dx, y, 8, 11, 1, '#101723');
    }
  }
  metal(g, 20, 188, 222, 50, 6, '#111921', '#0b0c10', '#303c45');
  const pitch = rackWidth(spec);
  for (let n = 0; n < spec.cableCount / 2; n++) {
    const x = 274 + pitch * n;
    chassis(g, x, 4, pitch - 6, 252, '#292f38');
    legend(g, 'RACK ' + spec.leads[spec.inputs[n * 2]].input[0], x + pitch / 2, 24, 18, '#dfe7ed');
    for (const dx of [13, pitch - 20]) {
      for (let j = 0; j < 16; j++) box(g, x + dx - 3, 48 + j * 11.5, 6, 6, 1, '#0b0d11', '#454f5e');
    }
    for (let j = 0; j < 5; j++) {
      const y = 41 + j * 40;
      const w = pitch - 48;
      metal(g, x + 21, y, w, 37, 3, j === 0 ? '#425d6a' : '#333c45', '#616776', '#1e232b');
      for (const dx of [30, pitch - 36]) screwHead(g, x + dx, y + 18, 3);
      const slots = Math.floor((w - 57) / 27);
      if (j === 0) {
        for (let k = 0; k < slots; k++) {
          box(g, x + 39 + k * 27, y + 8, 24, 21, 2, '#87949b', '#0b1419');
          box(g, x + 42 + k * 27, y + 12, 18, 13, 2, '#081014');
        }
      } else {
        ventSlots(g, x + 40, y + 6, (w - 48) * 0.44, 26, { cols: slots, rows: 3 });
        for (let k = 0; k < slots / 2; k++) {
          const px = x + 41 + (w - 48) * 0.47 + k * 23;
          box(g, px, y + 5, 19, 27, 2, '#161d22', '#11151c');
          line(g, px + 4, y + 8, px + 4, y + 28, 3, '#697582');
        }
      }
    }
  }
}

export function rackLive(g, spec, live, done, ms) {
  const pitch = rackWidth(spec);
  for (let i = 0; i < spec.cableCount / 2; i++) {
    const x = 274 + pitch * i;
    const optical = live[spec.inputs[i * 2]];
    const network = live[spec.inputs[i * 2 + 1]];
    lamp(g, 224, 69 + i * 34, 6, '#62e5f4', optical);
    lamp(g, x + pitch - 48, 59, 5, '#62e5f4', optical);
    for (let k = 1; k <= 4; k++) {
      lamp(g, x + pitch - 49, 59 + k * 40, 4, '#69ffac', network);
      lamp(g, x + pitch - 61, 59 + k * 40, 3, '#ffd477', network && (!ms || (ms + k * 132 + i * 233) % 800 < 350));
    }
  }
  const ready = live.every(Boolean);
  legend(g, done ? 'LINKS SECURE' : ready ? 'CLIP CABLES' : 'LINKS  ' + live.filter(Boolean).length + '/' + live.length,
    131, 214, 22, ready ? '#6ff3b0' : '#82d9ff', 194);
}
