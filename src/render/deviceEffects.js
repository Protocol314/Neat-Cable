import { glowDot, MONO_FONT, roundRectPath } from './lighting.js';

const TAU = Math.PI * 2;
const GREEN = '#65efae', ICE = '#81e6ff', AMBER = '#ffbb57';
export const BOOT_MS = 560;
const clamp = (value) => Math.max(0, Math.min(1, value));

function lamp(g, x, y, color, radius, glow) {
  if (glow) glowDot(g, x, y, radius * 4.5, color, 0.6);
  g.fillStyle = color;
  g.beginPath();
  g.arc(x, y, radius, 0, TAU);
  g.fill();
}

function text(g, value, x, y, size, color, align = 'left') {
  g.font = '700 ' + size + 'px ' + MONO_FONT;
  g.textBaseline = 'middle';
  g.textAlign = align;
  g.fillStyle = color;
  g.fillText(value, x, y);
}

/** A scan resolves the same sample that is out of focus in the idle sprite. */
export function drawSample(g, { w, h, seed }, progress) {
  const width = w * 0.36 - 14, height = h * 0.17 - 14;
  g.save();
  g.translate(w * 0.575 + 7, h * 0.27 + 7);
  g.beginPath();
  g.rect(0, 0, width, height * (progress || 1));
  g.clip();
  g.fillStyle = progress ? '#172023' : '#142026';
  g.fillRect(0, 0, width, height);
  // Share a unit gradient across all grains, scaling it with each drawing.
  const grain = progress
    ? g.createRadialGradient(-0.3, -0.4, 0, 0, 0, 1)
    : g.createRadialGradient(0, 0, 0, 0, 0, 1.9);
  grain.addColorStop(0, progress ? '#edf6f2' : 'rgba(155,182,186,0.35)');
  if (progress) grain.addColorStop(0.68, '#7a9295');
  grain.addColorStop(1, progress ? '#30424b' : 'rgba(155,182,186,0)');
  g.fillStyle = grain;
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 6; col++) {
      const variation = ((seed + row * 13 + col * 7) >>> 0) % 5;
      const x = width * (col + 0.24 + (row % 2) * 0.43) / 5.5;
      const y = height * (row + 0.31 + variation * 0.06) / 3.8;
      const r = 5.1 + variation * 0.7;
      g.save();
      g.translate(x, y);
      if (progress) {
        g.rotate(variation * 0.32 - 0.9);
        g.scale(r, r * 0.72);
        g.beginPath();
        g.arc(0, 0, 1, 0, TAU);
        g.fill();
        g.strokeStyle = '#cbdad7';
        g.lineWidth = 0.7 / r;
        g.stroke();
      } else {
        g.scale(r, r);
        g.fillRect(-2, -2, 4, 4);
      }
      g.restore();
    }
  }
  if (progress) {
    g.fillStyle = ICE;
    if (progress < 1) g.fillRect(0, height * progress - 2, width, 2);
    else {
      g.fillRect(width - 31, height - 5, 26, 2);
      g.fillRect(width / 2 - 6, height / 2, 12, 1);
      g.fillRect(width / 2, height / 2 - 6, 1, 12);
    }
  }
  g.restore();
}

export function coolingStages(w, h) {
  return [
    { y: h * 0.19, width: w * 0.77 },
    { y: h * 0.30, width: w * 0.67 },
    { y: h * 0.42, width: w * 0.55 },
    { y: h * 0.55, width: w * 0.47 },
    { y: h * 0.68, width: w * 0.35 },
  ];
}

function cryostat(g, { w, h }, progress, glow) {
  const stages = coolingStages(w, h);
  for (const [index, { y, width }] of stages.entries()) {
    const step = clamp(progress * stages.length - index);
    if (!step) break;
    const ry = 5 + width * 0.027;
    g.strokeStyle = ICE;
    g.lineWidth = 2.2;
    g.beginPath();
    g.ellipse(w / 2, y + 4, width / 2, ry, 0, Math.PI * (1 - step), Math.PI);
    g.stroke();
    lamp(g, w / 2 - width * 0.4, y + 4, ICE, 2.6, glow);
    g.fillStyle = ICE;
    g.fillRect(w - 94 + 11 * index, 18, 7, 6);
  }
  g.fillStyle = '#10232c';
  roundRectPath(g, w - 91, h - 36, 62, 19, 3);
  g.fill();
  text(g, progress < 1 ? 'COOL' : '12 mK', w - 60, h - 26, 12, ICE, 'center');
}

function display(g, { w, h, code }, progress) {
  // The short service console uses the same layout as the desktop monitor.
  g.save();
  g.translate(7, 7);
  g.scale((w - 14) / 300, (h - 95) / 125);
  g.fillStyle = '#071b21';
  g.fillRect(0, 0, 300, 125);
  g.fillStyle = '#16383d';
  g.fillRect(0, 0, 300, 24);
  text(g, 'NC / ' + code + '   LINK MONITOR', 12, 13, 11, '#a4ced1');
  text(g, progress < 1 ? 'SYNC' : 'READY', 286, 13, 11, GREEN, 'right');
  g.fillStyle = '#14343d';
  for (let x = 14; x < 291; x += 17) g.fillRect(x, 69, 1, 36);
  for (let y = 70; y < 110; y += 11) g.fillRect(14, y, 272, 1);
  text(g, progress < 1 ? 'BOOTING' : 'SYSTEM ONLINE', 13, 49, 22, GREEN);
  g.strokeStyle = ICE;
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(14, 92);
  for (let i = 0; i < 4; i++) {
    const x = 14 + i * 68;
    g.lineTo(x + 9, 92);
    g.lineTo(x + 9, 76);
    g.lineTo(x + 36, 76);
    g.lineTo(x + 36, 92);
    g.lineTo(x + 68, 92);
  }
  g.stroke();
  g.fillStyle = '#102730';
  g.fillRect(14, 112, 272, 3);
  g.fillStyle = GREEN;
  g.fillRect(14, 112, 272 * progress, 3);
  g.restore();
}

/** Curved blades turn behind a fixed circular guard. */
function fan(g, x, y, r, angle) {
  g.save();
  g.translate(x, y);
  g.scale(r, r);
  g.fillStyle = '#0a1219';
  g.strokeStyle = '#60727c';
  g.lineWidth = 0.075;
  g.beginPath();
  g.arc(0, 0, 1, 0, TAU);
  g.fill();
  g.stroke();
  g.save();
  g.rotate(angle);
  g.fillStyle = '#4f6975';
  for (let i = 0; i < 7; i++) {
    g.beginPath();
    g.moveTo(0.12, -0.12);
    g.quadraticCurveTo(0.65, -0.55, 0.87, -0.2);
    g.quadraticCurveTo(0.94, 0.04, 0.79, 0.2);
    g.quadraticCurveTo(0.62, -0.03, 0.14, 0.09);
    g.fill();
    g.rotate(TAU / 7);
  }
  g.restore();
  g.lineWidth = 0.05;
  g.strokeStyle = '#15232b';
  for (const radius of [0.5, 0.76]) {
    g.beginPath();
    g.arc(0, 0, radius, 0, TAU);
    g.stroke();
  }
  lamp(g, 0, 0, '#192932', 0.24, false);
  lamp(g, 0, 0, '#9caeb8', 0.09, false);
  g.restore();
}

function equipment(g, unit, progress, time, glow, detail) {
  const d = unit.device;
  const { w, h } = d;
  const running = unit.online;
  const activity = (i) => !time || (time + d.seed % 431 + i * 137) % 790 < 270;
  const phase = running ? time * 0.0035 : 0;
  switch (d.kind) {
    case 'mac_mini':
      if (detail) fan(g, w - 19, 19, 11, phase);
      lamp(g, 14, 14, running ? GREEN : AMBER, 2.8, glow);
      if (running) {
        g.fillStyle = ICE;
        g.fillRect(24, 26, (w * 0.32 - 12) * progress, 2);
      }
      break;
    case 'display':
      if (running) display(g, d, progress);
      lamp(g, w - 20, h - 62, running ? GREEN : AMBER, 2.5, glow);
      break;
    case 'server_1u':
    case 'server_2u': {
      const two = h > 80;
      const count = two ? 2 : 4;
      for (let i = 0; i < count; i++) {
        const x = 48 + (i + 0.5) * 136 / count;
        if (detail) fan(g, x, h / 2, two ? 31 : 15, phase + i);
        if (progress * count > i) lamp(g, x, h - 7, GREEN, 2, glow);
      }
      if (running) {
        lamp(g, 16, h / 2, GREEN, 3, glow);
        if (activity(0)) lamp(g, 28, h / 2, AMBER, 2.4, glow);
      }
      break;
    }
    case 'pi_cluster':
      lamp(g, 30, 9, running ? GREEN : AMBER, 2.5, glow);
      for (let i = 0; i < 4; i++) {
        const y = 28 + i * (h - 77) / 4;
        const ready = progress * 4 > i;
        lamp(g, 34, y, ready ? GREEN : '#132923', 3.1, ready && glow);
        if (ready && activity(i)) lamp(g, 45, y, ICE, 2.5, glow);
      }
      break;
    case 'nas':
      if (running) {
        lamp(g, w - 16, 14, GREEN, 2.5, glow);
        for (let i = 0; i < 4; i++) {
          if (progress * 4 > i) lamp(g, w - 20, 18 + i * (h - 44) / 4, activity(i) ? ICE : GREEN, 2.3, glow);
        }
      }
      break;
    case 'pdu':
      if (running) lamp(g, w > 400 ? 72 : 29, h / 2, GREEN, 3, glow);
      break;
    case 'switch':
    case 'patch_panel':
      if (running) lamp(g, 19, 13, GREEN, 3, glow);
      break;
    case 'microscope':
      if (running) {
        drawSample(g, d, progress);
        lamp(g, w * 0.535, h * 0.534, GREEN, 3, glow);
        text(g, progress < 1 ? 'SCAN' : 'LOCK', w * 0.56, h * 0.534, 10, '#173937');
      }
      break;
    case 'quantum':
      if (running) cryostat(g, d, progress, glow);
      break;
  }
}

const ACTIVITY_LIGHTS = new Set(['server_1u', 'server_2u', 'pi_cluster', 'nas']);

/** Draw behind the cables. Return whether a visible effect needs another frame. */
export function drawDeviceEffects(g, status, view, zoom, { now = 0, animate = false, lowFx = false } = {}) {
  const visible = (d) => d.x + d.w >= view.x && d.y + d.h >= view.y
    && d.x <= view.x + view.w && d.y <= view.y + view.h;
  const time = animate ? now : 0;
  let needsFrame = false;
  const glow = !lowFx && zoom > 0.32;
  const detail = zoom >= 0.28;
  function progress(unit) {
    if (!unit.online) return 0;
    // Compare timestamps before subtracting. Fractional start times can
    // round a completed boot down to 559.9999999999999 ms.
    if (!animate || unit.startedAt === null || now >= unit.startedAt + BOOT_MS) return 1;
    return clamp((now - unit.startedAt) / BOOT_MS);
  }
  for (const unit of status.units) {
    const d = unit.device;
    if (!visible(d)) continue;
    g.save();
    g.translate(d.x, d.y);
    const phase = progress(unit);
    equipment(g, unit, phase, time, glow, detail);
    const spinning = d.kind === 'mac_mini' && detail;
    if (unit.online && (phase < 1 || spinning || ACTIVITY_LIGHTS.has(d.kind))) needsFrame = true;
    g.restore();
    // A switch can report link and activity before the whole module is ready.
    for (const p of d.ports) {
      if (p.occupiedBy !== p.correctCableId || !status.linked.has(p.correctCableId)) continue;
      const radius = Math.min(4, Math.max(2, 1.8 / zoom));
      lamp(g, p.x + 9, p.y - 9, GREEN, radius, glow);
      if (d.kind === 'switch' && p.type !== 'power') {
        needsFrame = true;
        if (!animate || (time + p.x * 17 + p.y) % 880 < 320) {
          lamp(g, p.x - 9, p.y - 9, AMBER, radius, glow);
        }
      }
    }
  }
  for (const { device, modules } of status.racks) {
    if (!visible(device)) continue;
    const x = device.x + 42, y = device.y + 18;
    const ready = modules.every((unit) => unit.online);
    const phase = ready ? Math.min(...modules.map(progress)) : 0;
    if (ready && phase < 1) needsFrame = true;
    for (const [i, unit] of modules.entries()) {
      const lit = ready ? phase * modules.length > i : unit.online;
      g.fillStyle = lit ? GREEN : '#111922';
      g.fillRect(x + i * 12, y - 3, 8, 6);
    }
    if (ready) text(g, 'ONLINE', device.x + device.w - 42, y, 12, GREEN, 'right');
  }
  return animate && needsFrame;
}
