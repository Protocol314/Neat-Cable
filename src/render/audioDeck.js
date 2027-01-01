import { box, disc, dial, glass, metal, chassis, lamp, legend, line } from './workshopHardware.js';
import { ventSlots } from './textures.js';
import { panelGrad, roundRectPath } from './lighting.js';

const gold = '#ffc367';
const mint = '#73edb0';

// Left: two-channel interface. Center: four mixer strips and an aux send.
// Right: an amplifier with two separate moving-coil VU meters.
export function studioFace(g, spec) {
  chassis(g, 2, 6, 220, 248, '#38546a');
  legend(g, 'I / O  02', 112, 35, 22);
  metal(g, 23, 60, 178, 52, 6, '#1e252c', '#080c10', '#364452');
  for (let i = 0; i < 2; i++) {
    legend(g, 'LR'[i], 39, 77 + i * 18, 13, '#bdc8d4');
    dial(g, 65 + i * 94, 165, 29, 0.45 + i * 0.22, gold);
    legend(g, i ? 'GAIN R' : 'GAIN L', 65 + i * 94, 219, 16);
  }
  chassis(g, 225, 6, 306, 248, '#343b43');
  for (let i = 0; i < 5; i++) {
    const x = 268 + i * 55;
    box(g, x - 25, 19, 50, 221, 3, i === 4 ? '#16191f' : '#232931', '#ffffff18');
    const accent = ['#75cee9', '#75cee9', gold, gold, '#f47c73'][i];
    legend(g, ['1', '2', 'L', 'R', spec.number === 1 ? 'FX' : 'CUE'][i], x, 34, 16, accent);
    dial(g, x, 68, 13, 0.22 + i * 0.12, accent);
    for (let j = 0; j < 9; j++) {
      line(g, x - 17, 104 + j * 12, x + 17, 104 + j * 12, 1, j === 4 ? '#d5dce1' : '#747780');
    }
    box(g, x - 3, 95, 6, 111, 3, '#07090b', '#ffffff22');
    const y = [139, 155, 126, 126, 178][i];
    metal(g, x - 15, y - 14, 30, 30, 4, '#d1c8b4', '#fff7e8', '#928d84');
    line(g, x - 14, y, x + 14, y, 3, '#252b31');
  }
  chassis(g, 534, 6, 424, 248, '#363433');
  legend(g, 'P O W E R    A M P', 746, 35, 18, '#dbd4c1');
  for (const x of [650, 842]) {
    metal(g, x - 90, 58, 180, 116, 7, '#141413', '#0a0909', '#514b43');
    box(g, x - 80, 68, 160, 95, 3, '#5e5241');
    ventSlots(g, x - 80, 187, 160, 36, { cols: 16, rows: 1, slotW: 5, slotH: 25 });
  }
}

function meter(g, x, active, level, channel) {
  g.save();
  if (active) { g.shadowBlur = 18; g.shadowColor = '#ffbb5580'; }
  box(g, x - 81, 67, 162, 97, 4, active
    ? panelGrad(g, x - 80, 68, 160, 90, '#ffe3a3', '#fac16c', '#db9038')
    : panelGrad(g, x - 80, 68, 160, 90, '#aea183', '#87795e', '#62533e'));
  g.shadowBlur = 0;
  roundRectPath(g, x - 81, 67, 162, 97, 4);
  g.clip();
  for (let i = 0; i <= 24; i++) {
    const a = (i / 24 - 0.5) * 1.14;
    const dx = Math.sin(a), dy = -Math.cos(a);
    line(g, x + dx * 122, 214 + dy * 122, x + dx * (i % 4 ? 128 : 134),
      214 + dy * (i % 4 ? 128 : 134), 2, i > 18 ? '#c23521' : '#322418');
  }
  legend(g, 'VU · ' + channel, x, 124, 17, '#302112');
  const angle = (level - 0.5) * 1.16;
  line(g, x, 214, x + Math.sin(angle) * 125, 214 - Math.cos(angle) * 125, 2.5, '#951e11');
  disc(g, x, 177, 26, '#302923', '#0b0a08', 2);
  glass(g, x - 81, 67, 162, 97);
  g.restore();
}

export function studioLive(g, spec, live, done, ms) {
  for (let i = 0; i < 2; i++) {
    const strength = 0.55 + 0.18 * Math.sin(ms / 125 + i) + 0.09 * Math.cos(ms / 41 + i);
    for (let j = 0; j < 13; j++) {
      const color = j < 8 ? mint : j < 11 ? gold : '#fc7474';
      box(g, 55 + j * 10.5, 71 + i * 18, 8, 11, 1, live[i] && j < 3 + strength * 11 ? color : '#333942');
    }
    const amp = live[spec.leads.findIndex(lead => lead.input === (i ? 'AMP R' : 'AMP L'))];
    meter(g, 650 + i * 192, amp, amp ? strength : 0.01, 'LR'[i]);
    lamp(g, 576 + i * 192, 232, 5, mint, amp);
    legend(g, i ? 'RIGHT' : 'LEFT', 650 + i * 192, 232, 13, '#ded4bb');
  }
  // The two headphone feeds and the recorder can light independently.
  if (spec.number === 2) {
    for (let i = 5; i < spec.cableCount; i++) {
      const x = 43 + (i - 5) * 64;
      lamp(g, x, 51, 5, i === 7 ? '#ff796b' : gold, live[i]);
      legend(g, spec.leads[i].input, x + 25, 51, 11, '#dce5ef', 34);
    }
  }
  const strips = spec.number === 1 ? [0, 1, 4, 5] : [0, 1, 3, 4];
  strips.forEach((channel, i) => lamp(g, 268 + i * 55, 222, 5, mint, live[channel]));
  lamp(g, 488, 222, 5, gold, spec.number === 1 ? live[2] && live[3] : live[2]);
}

// Illuminated Eurorack modules around a dual trace display and step sequencer.
export function synthFace(g, spec) {
  chassis(g, 2, 5, 956, 250, '#393743');
  for (const x of [12, 930]) {
    metal(g, x, 10, 18, 240, 3, '#7c4926', '#ae7b54', '#422110');
    for (let j = 0; j < 4; j++) line(g, x + j * 4, 14, x + j * 4, 245, 1, '#43170670');
  }
  for (let i = 0; i < 5; i++) {
    const x = i < 3 ? 36 + i * 111 : 704 + (i - 3) * 111;
    const accent = ['#ab94fe', '#5fdac1', '#ff9269', '#ffd35c', '#b8c0ce'][i];
    chassis(g, x, 14, 108, 232, i % 2 ? '#b7baba' : '#34303e');
    const ink = i % 2 ? '#1d2027' : '#ddd6f1';
    legend(g, spec.leads[i].out, x + 54, 43, 18, ink);
    line(g, x + 20, 58, x + 88, 58, 3, accent);
    dial(g, x + 54, 104, 28, 0.24 + i * 0.144, accent);
    dial(g, x + 30, 165, 14, 0.38, accent);
    dial(g, x + 78, 165, 14, 0.72, accent);
    for (const dx of [28, 80]) {
      disc(g, x + dx, 209, 10, '#999ba1', '#17181e', 2);
      disc(g, x + dx, 209, 6, '#11131d');
    }
  }
  chassis(g, 369, 14, 332, 232, '#21242b');
  legend(g, 'S E Q  /  1 6', 535, 40, 17, '#dddaf6');
  metal(g, 390, 57, 290, 104, 5, '#090d15', '#020408', '#35353d');
  for (let i = 5; i < spec.cableCount; i++) {
    legend(g, spec.leads[i].out, 445 + (i - 5) * 95, 222, 15, '#d5dbef');
  }
}

export function synthLive(g, spec, live, done, ms, step) {
  const colors = ['#c5a9ff', '#5df2bd', '#ff936b', '#ffdb61', '#e8edf6', '#f291bc', '#84d7ff', '#bbec74'];
  const on = live.some(Boolean);
  for (let i = 0; i < live.length; i++) {
    const x = i < 3 ? 36 + i * 111 : 704 + (i - 3) * 111;
    if (i < 5) lamp(g, x + 54, 209, 5, colors[i], live[i]);
    else lamp(g, 414 + (i - 5) * 95, 222, 5, colors[i], live[i]);
  }
  const x = 399, y = 66;
  box(g, x, y, 272, 86, 3, '#090f19');
  for (let i = 1; i <= 11; i++) line(g, x + i * 23, y, x + i * 23, y + 86, 1, '#63799c46');
  for (let i = 1; i <= 3; i++) line(g, x, y + i * 21, x + 272, y + i * 21, 1, '#63799c46');
  for (const [i, connected] of live.entries()) {
    if (!connected) continue;
    g.beginPath();
    for (let k = 0; k < 272; k += 2) {
      const phase = (k * (i + 1) * 0.043) + ms / (100 + 35 * i);
      const signal = Math.sin(phase) + 0.34 * Math.cos(phase * 2.5);
      g.lineTo(x + k, y + 43 + signal * (26 - 2.8 * i));
    }
    g.strokeStyle = colors[i];
    g.lineWidth = 2.5;
    g.stroke();
  }
  if (!on) legend(g, 'PATCH  IN', 535, 110, 21, '#9288a2');
  glass(g, x, y, 272, 86);
  for (let i = 0; i < 16; i++) {
    const lit = on && i === step;
    const face = lit ? '#ffdc78' : i % 4 === 0 ? '#b794fa' : '#535068';
    box(g, 392 + i * 18, 178, 14, 22, 2, face, '#0b0d14');
    line(g, 394 + i * 18, 180, 403 + i * 18, 180, 1, '#ffffff88');
  }
}
