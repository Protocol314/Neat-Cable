import { patchLayout, wireShape } from '../engine/patchLeads.js';
import { cablePath, strokeCableStack } from './drawCable.js';
import { boot, socket } from './patchPorts.js';
import { box, disc, legend, metal } from './workshopHardware.js';
import { DECK_W, DECK_H, deckStill } from './workshopDeck.js';

const colors = ['#f0ad4e', '#59c3ef', '#f2756c', '#6fdfad', '#ae93ff', '#f389bd', '#cfdf67', '#80a0ff'];
const mint = '#75eaba';
const amber = '#ffbf5c';
const red = '#ff8e86';

function face(g, l, spec, selected) {
  const { w, h, top, bottom, pitch, radius } = l;
  box(g, 0, 0, w, h, 0, '#0c1016');
  for (let y = top + radius + 12; y < bottom - radius - 9; y += 11) {
    for (let x = 12; x < w - 7; x += 11) disc(g, x, y, 0.78, '#242a33');
  }
  const size = Math.min(16, Math.max(11, pitch / 5), top * 0.32);
  for (const [i, lead] of spec.leads.entries()) {
    const x = l.sources[i].x;
    const dest = l.inputs[i].x;
    const picked = selected === i;
    if (l.staggered) {
      const source = l.sources[i].box, input = l.inputs[i].box;
      for (const tile of [source, input]) {
        metal(g, tile.x + 1, tile.y, tile.w - 2, tile.h, 5, '#2b333d', '#424a55', '#191f28');
      }
      if (picked) box(g, source.x + 2, source.y + 1, source.w - 4, source.h - 2, 4, '#f2af3d14', amber, 2);
      box(g, source.x + 3, source.y + 2, source.w - 6, 15, 3, picked ? amber : '#141921');
      legend(g, lead.out, x, source.y + 10, 11, picked ? '#121417' : '#f1f3f8', source.w - 8);
      legend(g, lead.input, dest, input.y + input.h - 10, 11, '#f1f3f8', input.w - 5);
      socket(g, dest, l.inputs[i].y, lead.type, radius);
      continue;
    }
    const inset = pitch / 2 - 2;
    const band = top + radius + 7;
    for (const [center, y] of [[x, 1], [dest, h - band - 1]]) {
      metal(g, center - inset, y, inset * 2, band, 5, '#2b333d', '#424a55', '#191f28');
    }
    if (picked) box(g, x - inset + 1, 2, 2 * inset - 2, band - 2, 4, '#f2af3d14', amber, 2);
    const strip = Math.min(top - radius - 4, size * 1.7);
    box(g, x - inset + 4, 6, inset * 2 - 8, strip, 3, picked ? amber : '#171b22');
    legend(g, lead.out, x, 7 + strip / 2, size, picked ? '#121417' : '#f1f3f8', 2 * inset - 10);
    legend(g, lead.input, dest, h - strip * 0.5 - 6, size, '#f1f3f8', 2 * inset - 6);
    socket(g, dest, bottom, lead.type, radius);
  }
}

function flag(g, x, y, text, color, dim, maxWidth) {
  const size = dim ? 10 : 12;
  const w = Math.min(maxWidth - 4, Math.max(30, text.length * 7 + 12));
  box(g, x - w / 2, y - 9, w, 18, 4, '#0e131b', color, 1);
  legend(g, text, x, y + 0.7, size, color, w - 4);
}

function drawLead(g, board, l, i, mono, selected, drag) {
  const { radius, pitch } = l;
  const { leads } = board.spec;
  const s = l.sources[i];
  const type = leads[i].type;
  const input = board.routes[i];
  const lifted = drag?.i === i;
  const loose = lifted || input == null;
  const points = lifted ? drag.wire.particles : wireShape(board, l, i);
  const color = mono ? '#99a5b3' : colors[i];
  const gauge = Math.max(4.5, radius * (type === 'LC' || type === 'TS' ? 0.44 : 0.57));
  const path = cablePath(points);
  g.save();
  if (selected != null && selected !== i) g.globalAlpha = 0.4;
  g.lineJoin = g.lineCap = 'round';
  g.strokeStyle = '#040608';
  g.lineWidth = gauge + 2.4;
  g.stroke(path);
  strokeCableStack(g, path, gauge, color, { highlight: selected === i });
  const bottom = lifted ? drag : loose ? { x: s.x, y: s.tip } : l.inputs[input];
  // A short tile has room for one complete plug below its nameplate.
  if (!l.staggered || !loose || lifted || s.tip - s.y >= radius * 2.8) {
    boot(g, s.x, s.y, radius, color, type, true);
  }
  if (!lifted || board.phase !== 'tray') boot(g, bottom.x, bottom.y, radius, color, type, false, loose);
  if (loose && !lifted) {
    const x = s.x, y = s.tip - 1.6 * radius - 9;
    if (!l.staggered || y - 9 > s.y + radius) flag(g, x, y, type, color, pitch < 70, pitch);
  }
  g.restore();
}

function trays(g, board, l, hover) {
  const [fiber, copper] = l.trays;
  const seam = fiber.x + fiber.w;
  metal(g, seam - 3, l.mid - 11, copper.x - seam + 6, 22, 2, '#232c36', '#3e4854', '#131922');
  for (const [j, rect] of l.trays.entries()) {
    const { x, y, w, h, type } = rect;
    const lit = hover === type;
    const color = j ? '#f6b86b' : '#79d5ff';
    const start = j * board.spec.cableCount / 2;
    const end = start + board.spec.cableCount / 2;
    metal(g, x, y, w, h, 7, '#353d48', '#565d68', '#1b2029');
    box(g, x + 4, y + 4, w - 8, h - 8, 5, '#10141a', lit ? amber : '#667181', lit ? 2 : 1);
    for (let k = start; k < end; k++) {
      const px = x + w * (k - start + 0.5) / (end - start);
      box(g, px - 9, y + 6, 18, 6, 2, board.clipped.has(k) ? mint : '#39424e');
    }
    legend(g, type + (j ? ' / RJ45' : ' / LC'), x + w / 2, y + 27, Math.min(15, w / 11), color, w - 12);
  }
}

export function drawPatchBay(g, board, l, mono, { drag, hover, warning, still = false } = {}) {
  const { spec, selected, phase } = board;
  const active = drag?.i ?? selected;
  const clips = phase === 'tray' || (spec.trays && board.complete);
  const { radius, pitch, top } = l;
  const hint = !still && !drag ? board.blockedStep() : null;
  face(g, l, spec, active);
  for (const i of spec.inputs) {
    const { x, y } = l.inputs[i];
    const free = board.owner(i) < 0;
    const selectedTarget = active === i && phase === 'patch';
    const ring = warning === i ? red : hover === i ? amber
      : phase === 'take' && !spec.leads[i].needs.length ? amber
      : free && !mono ? colors[i] : selectedTarget ? '#f2f6ff' : null;
    if (ring && !still) {
      const size = radius + (hover === i ? 6 : 3);
      disc(g, x, y, size, null, ring, hover === i ? 3 : 1.8);
    }
  }
  // Crossed runs can pass directly over a loose connector. Keep every
  // draggable tip in front of the seated wires, with the selection on top.
  for (const loose of [false, true]) {
    for (const i of spec.inputs) {
      if (i !== active && (board.routes[i] == null) === loose) drawLead(g, board, l, i, mono, active);
    }
  }
  if (active != null) drawLead(g, board, l, active, mono, active, drag);
  if (clips) trays(g, board, l, hover);
  for (const [i, p] of l.inputs.entries()) {
    const lead = board.owner(i);
    if (lead < 0 || drag?.i === lead) continue;
    const correct = board.correct(lead);
    const color = correct ? mint : red;
    const source = l.sources[lead];
    const width = l.staggered ? source.box.w : pitch;
    const x = p.x + Math.min(width * 0.28, radius * 1.58);
    const r = Math.min(9, width * 0.15);
    disc(g, x, p.y - radius * 0.8, r, color, '#0d1115');
    legend(g, correct ? '✓' : '!', x, p.y - radius * 0.8 + 0.2, r * 1.45, '#14171d');
    if (phase === 'take' && !spec.leads[i].needs.length && !still) {
      flag(g, p.x, p.takeY, 'TAKE', amber, pitch < 70, width);
    }
    if (!correct && !still) {
      const move = hint?.action === 'move' && hint.lead === lead;
      const y = l.staggered ? source.box.y + source.box.h - 11 : top + radius + 21;
      flag(g, source.x, y, move ? 'MOVE' : '!', move ? amber : red, pitch < 55, width);
    }
    if (clips && !still && !board.complete) {
      const clipped = board.clipped.has(lead);
      const y = l.staggered ? source.box.y + source.box.h - 11 : l.trayLabelY;
      flag(g, source.x, y, clipped ? '✓' : spec.leads[lead].type,
        clipped ? mint : '#c7d1df', pitch < 70, width);
    }
  }
}

export function patchSnapshot(board, mono) {
  const canvas = document.createElement('canvas');
  canvas.width = 532;
  canvas.height = 408;
  const g = canvas.getContext('2d');
  const scale = canvas.width / DECK_W;
  g.save();
  g.scale(scale, scale);
  deckStill(g, board.spec, board.signals(), board.complete);
  g.restore();
  const y = Math.floor(DECK_H * scale);
  g.translate(0, y);
  drawPatchBay(g, board, patchLayout(board.spec, canvas.width, canvas.height - y), mono, { still: true });
  return canvas;
}
