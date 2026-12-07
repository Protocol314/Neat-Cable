import { roundRectPath, panelGrad, MONO_FONT } from './lighting.js';
import { brushedStripes, grainOverlay, screwHead, ventSlots } from './textures.js';
import { drawPortBase } from './drawPort.js';

/**
 * Device sprite factory (Technical Whitepaper §4.5 layer 2).
 * Each device paints once into an offscreen canvas (with a per-device seed
 * for texture variation) and is blitted every scene redraw. Sprites include
 * the static port sockets; dynamic port overlays live on the active layer.
 */

/** @type {Map<string, {canvas: HTMLCanvasElement, scale: number, pad: number}>} */
const spriteCache = new Map();

/** Call on level load so sprites regenerate for the new scene. */
export function invalidateDeviceSprites() {
  spriteCache.clear();
}

const SPRITE_AREA_BUDGET = 1.2e6; // px² per sprite — caps DPR memory on The F

/**
 * @param {import('../engine/device.js').Device} device
 * @param {{labels?: boolean}} opts
 */
function getDeviceSprite(device, opts) {
  const key = `${device.id}:${opts.labels ? 1 : 0}`;
  let s = spriteCache.get(key);
  if (!s) {
    s = buildSprite(device, opts);
    spriteCache.set(key, s);
  }
  return s;
}

function buildSprite(device, opts) {
  const pad = 10;
  const w = device.w + pad * 2, h = device.h + pad * 2;
  const scale = Math.min(2, Math.max(0.75, Math.sqrt(SPRITE_AREA_BUDGET / (w * h))));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.ceil(w * scale));
  canvas.height = Math.max(1, Math.ceil(h * scale));
  const g = canvas.getContext('2d');
  g.scale(scale, scale);
  g.translate(pad, pad);

  const painter = PAINTERS[device.kind] || paintGenericPanel;
  painter(g, device);

  // static sockets
  for (const port of device.ports) {
    drawPortBase(g, port, port.x - device.x, port.y - device.y, opts);
  }
  // LED bases (off state) — lit overlay animates on the active layer
  for (const led of device.leds) {
    g.fillStyle = '#2a2f37';
    g.beginPath();
    g.arc(led.x, led.y, 2.2, 0, Math.PI * 2);
    g.fill();
  }
  return { canvas, scale, pad };
}

/**
 * Blit all devices intersecting the view.
 * @param {CanvasRenderingContext2D} ctx world-transformed
 * @param {import('../engine/device.js').Device[]} devices
 * @param {{x:number, y:number, w:number, h:number}} view
 * @param {{labels?: boolean}} opts
 */
export function drawDevices(ctx, devices, view, opts) {
  for (const d of devices) {
    if (d.x + d.w < view.x - 20 || d.x > view.x + view.w + 20
      || d.y + d.h < view.y - 20 || d.y > view.y + view.h + 20) continue;
    const s = getDeviceSprite(d, opts);
    ctx.drawImage(s.canvas, d.x - s.pad, d.y - s.pad, d.w + s.pad * 2, d.h + s.pad * 2);
  }
}

// ---------------------------------------------------------------------------
// Kind painters — device-local coords (0,0 .. w,h), shared top-left light.
// ---------------------------------------------------------------------------

function label(g, device, x, y, size = 9, align = 'left', dim = false) {
  g.fillStyle = dim ? 'rgba(231,235,240,0.35)' : 'rgba(231,235,240,0.62)';
  g.font = `600 ${size}px ${MONO_FONT}`;
  g.textAlign = align;
  g.textBaseline = 'middle';
  g.fillText(`${device.code} · ${device.label}`, x, y);
}

function rackEars(g, device) {
  const { w, h } = device;
  for (const ex of [-8, w - 4]) {
    g.fillStyle = panelGrad(g, ex, 0, 12, h, '#3a3f47', '#5b6270', '#1c2027');
    g.fillRect(ex, 0, 12, h);
  }
  screwHead(g, -2, h * 0.25, 3, 0.4);
  screwHead(g, -2, h * 0.75, 3, 1.8);
  screwHead(g, w + 2, h * 0.25, 3, 2.6);
  screwHead(g, w + 2, h * 0.75, 3, 0.9);
}

function paintGenericPanel(g, device, base = '#17191d') {
  const { w, h } = device;
  g.fillStyle = panelGrad(g, 0, 0, w, h, base, '#242830', '#0e1013');
  roundRectPath(g, 0, 0, w, h, 3);
  g.fill();
  g.fillStyle = 'rgba(255,255,255,0.07)';
  g.fillRect(2, 1, w - 4, 1.5);
  g.fillStyle = 'rgba(0,0,0,0.45)';
  g.fillRect(0, h - 2, w, 2);
  grainOverlay(g, 0, 0, w, h, device.seed, 0.4);
}

function portBank(device, ports, horizontal = 16) {
  if (!ports.length) return null;
  const xs = ports.map((port) => port.x - device.x);
  const ys = ports.map((port) => port.y - device.y);
  const x = Math.max(3, Math.min(...xs) - horizontal);
  const y = Math.max(3, Math.min(...ys) - 13);
  return {
    x, y,
    w: Math.min(device.w - 3, Math.max(...xs) + horizontal) - x,
    h: Math.min(device.h - 3, Math.max(...ys) + 18) - y,
  };
}

function paintServiceInset(g, { x, y, w, h }, metal = '#262d35') {
  g.fillStyle = panelGrad(g, x, y, w, h, metal, '#151a20', '#323c46');
  roundRectPath(g, x, y, w, h, 4);
  g.fill();
  g.strokeStyle = 'rgba(0,0,0,0.66)';
  g.lineWidth = 1;
  g.stroke();
  g.fillStyle = 'rgba(205,217,230,0.14)';
  g.fillRect(x + 4, y + h - 2, w - 8, 1);
}

function paintSwitch(g, device) {
  const { w, h } = device;
  paintGenericPanel(g, device, '#232d36');
  rackEars(g, device);
  const ports = portBank(device, device.ports);
  if (ports) paintServiceInset(g, ports, '#1e262f');
  const left = ports?.x ?? w - 10;
  label(g, device, 12, h - 11, Math.min(8, (left - 18) / 13), 'left');
  if (left > 86) {
    ventSlots(g, 39, 9, Math.min(74, left - 45), Math.min(18, h - 28), { cols: 7, rows: 2 });
  }
  const types = ['rj45', 'sfp_dac', 'fiber_lc', 'power'];
  for (const type of types) {
    const bank = portBank(device, device.ports.filter((port) => port.type === type), 12);
    if (!bank) continue;
    g.fillStyle = type === 'rj45' ? '#5e7c8a' : '#7c8791';
    g.fillRect(bank.x + 3, bank.y - 2, bank.w - 6, 1.6);
  }
}

function paintPatchPanel(g, device) {
  const { w, h } = device;
  g.fillStyle = panelGrad(g, 0, 0, w, h, '#43505b', '#6b7984', '#202833');
  roundRectPath(g, 0, 0, w, h, 3);
  g.fill();
  brushedStripes(g, 0, 1, w, h - 2, device.seed, { alpha: 0.10, count: 19 });
  const bank = portBank(device, device.ports);
  if (bank) {
    paintServiceInset(g, bank, '#2b363f');
    const columns = [...new Set(device.ports.map((port) => port.x - device.x))];
    g.fillStyle = 'rgba(199,214,225,0.53)';
    for (const x of columns) g.fillRect(x - 2, Math.max(3, bank.y - 4), 4, 2);
  }
  rackEars(g, device);
  g.textAlign = 'left';
  g.textBaseline = 'middle';
  g.font = `700 10px ${MONO_FONT}`;
  g.fillStyle = '#d0dae3';
  g.fillText(device.code + ' / PATCH', 9, h * 0.46, (bank?.x ?? w) - 12);
  g.font = `600 7px ${MONO_FONT}`;
  g.fillStyle = '#a6b5c0';
  g.fillText(device.ports.length + ' PORTS', 9, h * 0.68, (bank?.x ?? w) - 12);
}

function paintServer(g, device) {
  const { w, h } = device;
  paintGenericPanel(g, device, '#252b33');
  rackEars(g, device);
  const ports = portBank(device, device.ports);
  const left = ports?.x ?? w - 12;
  const coolerW = left - 58;
  if (coolerW > 26) {
    paintServiceInset(g, { x: 44, y: 7, w: coolerW, h: h - 14 }, '#182027');
    const cols = Math.max(3, Math.min(18, Math.floor(coolerW / 13)));
    const rows = h > 80 ? 5 : 3;
    ventSlots(g, 48, 10, coolerW - 8, h - 20, { cols, rows, slotH: 3 });
    screwHead(g, left - 19, 12, 2.5, 0.9);
  }
  if (ports) paintServiceInset(g, ports, '#2b333c');
  const power = portBank(device, device.ports.filter((port) => port.type === 'power'), 15);
  if (power) {
    const { x, y, w: pw, h: ph } = power;
    g.strokeStyle = '#76828d';
    g.lineWidth = 1;
    roundRectPath(g, x + 1, y + 1, pw - 2, ph - 2, 3);
    g.stroke();
    g.fillStyle = '#8d6f53';
    g.fillRect(x + 4, y + ph - 5, pw - 8, 2);
  }
  const io = portBank(device, device.ports.filter((port) => port.type !== 'power'), 12);
  if (io) {
    g.fillStyle = '#657a88';
    g.fillRect(io.x + 2, io.y - 3, io.w - 4, 1.5);
  }
  g.font = `700 8px ${MONO_FONT}`;
  g.textAlign = 'left';
  g.textBaseline = 'middle';
  g.fillStyle = '#a7b8c5';
  g.fillText(device.code + ' ' + (h > 80 ? '2U' : '1U'), 8, h - 9);
}

function paintNas(g, device) {
  const { w, h } = device;
  const tower = h > w;
  paintGenericPanel(g, device, '#1a1d22');
  if (tower) {
    // 4 vertical drive bays
    for (let i = 0; i < 4; i++) {
      const by = 12 + i * ((h - 44) / 4);
      g.fillStyle = '#101317';
      roundRectPath(g, 12, by, w - 24, (h - 44) / 4 - 6, 2);
      g.fill();
      g.fillStyle = 'rgba(255,255,255,0.05)';
      g.fillRect(12, by, w - 24, 1);
      g.fillStyle = ((device.seed >> i) & 1) ? '#3ecf8e' : '#2a2f37';
      g.beginPath();
      g.arc(w - 20, by + 6, 1.7, 0, Math.PI * 2);
      g.fill();
    }
    label(g, device, w / 2, h - 30, 7, 'center', true);
  } else {
    rackEars(g, device);
    for (let i = 0; i < 4; i++) {
      const bx = 50 + i * ((w * 0.45 - 20) / 4);
      g.fillStyle = '#101317';
      roundRectPath(g, bx, 10, (w * 0.45 - 20) / 4 - 5, h - 20, 2);
      g.fill();
    }
    label(g, device, 12, h - 10, 7, 'left', true);
  }
}

function paintMacMini(g, device) {
  const { w, h } = device;
  // Upper shell, recessed seam and rubber feet read as a small enclosure.
  g.fillStyle = '#12171d';
  roundRectPath(g, 13, h - 10, 25, 9, 3);
  g.fill();
  roundRectPath(g, w - 38, h - 10, 25, 9, 3);
  g.fill();
  g.fillStyle = panelGrad(g, 0, 8, w, h - 12, '#515d69', '#85919d', '#222b34');
  roundRectPath(g, 0, 8, w, h - 12, 11);
  g.fill();
  g.fillStyle = panelGrad(g, 1, 2, w - 2, 36, '#808e99', '#b5c1c9', '#56616e');
  roundRectPath(g, 1, 2, w - 2, 38, 10);
  g.fill();
  brushedStripes(g, 12, 5, w - 24, 27, device.seed, { alpha: 0.11, count: 16 });
  g.fillStyle = '#3a4752';
  g.fillRect(6, 35, w - 12, 3);
  g.fillStyle = 'rgba(217,229,238,0.30)';
  g.fillRect(9, 39, w - 18, 1);
  ventSlots(g, w * 0.42, 13, w * 0.43, 12, { cols: 13, rows: 1, slotH: 5 });
  const bank = portBank(device, device.ports);
  if (bank) paintServiceInset(g, bank, '#202a33');
  const groups = [
    ['power'],
    ['usb_c', 'usb_a', 'rj45'],
    ['hdmi', 'displayport'],
  ];
  for (const group of groups) {
    const section = portBank(device, device.ports.filter((port) => group.includes(port.type)), 9);
    if (!section) continue;
    g.fillStyle = '#748796';
    g.fillRect(section.x, section.y - 3, section.w, 1.5);
  }
  g.strokeStyle = 'rgba(0,0,0,0.44)';
  g.lineWidth = 1;
  roundRectPath(g, 0.5, 2.5, w - 1, h - 7, 11);
  g.stroke();
  g.fillStyle = '#343f48';
  g.beginPath();
  g.arc(14, 14, 4.2, 0, 2 * Math.PI);
  g.fill();
  label(g, device, 24, 15, 8, 'left');
}

function paintDisplay(g, device) {
  const { w, h } = device;
  const bodyH = h - 40; // bezel body; stand + base below
  // bezel
  g.fillStyle = panelGrad(g, 0, 0, w, bodyH, '#17191d', '#2a2e35', '#0d0f12');
  roundRectPath(g, 0, 0, w, bodyH, 6);
  g.fill();
  // panel with diagonal glare
  const screenH = bodyH - 55;
  g.fillStyle = '#0a0d14';
  g.fillRect(7, 7, w - 14, screenH);
  const glare = g.createLinearGradient(7, 7, w * 0.6, screenH);
  glare.addColorStop(0, 'rgba(120,150,190,0.14)');
  glare.addColorStop(0.4, 'rgba(120,150,190,0.03)');
  glare.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = glare;
  g.fillRect(7, 7, w - 14, screenH);
  // faint terminal lines on screen
  g.fillStyle = 'rgba(62,207,142,0.12)';
  for (let i = 0; i < 5; i++) {
    g.fillRect(16, 18 + i * 10, (((device.seed >> i) & 15) + 3) * (w / 32), 2.5);
  }
  // recessed port bar under the screen (sockets bake on top of it)
  g.fillStyle = 'rgba(12,14,17,0.85)';
  roundRectPath(g, 10, bodyH - 36, w - 20, 28, 5);
  g.fill();
  g.fillStyle = 'rgba(255,255,255,0.08)';
  g.fillRect(12, bodyH - 9, w - 24, 1.2);
  // stand
  g.fillStyle = panelGrad(g, w / 2 - 14, bodyH, 28, h - bodyH - 9, '#2a2e35', '#3d434c', '#15181d');
  g.fillRect(w / 2 - 14, bodyH, 28, h - bodyH - 9);
  g.fillStyle = '#20242b';
  roundRectPath(g, w / 2 - 52, h - 9, 104, 9, 4);
  g.fill();
  label(g, device, w / 2, bodyH + 10, 7, 'center', true);
}

function paintPdu(g, device) {
  const { w, h } = device;
  paintGenericPanel(g, device, '#191c21');
  if (w > 400) rackEars(g, device);
  // breaker block
  const bx = w > 400 ? 44 : 4;
  g.fillStyle = '#101317';
  roundRectPath(g, bx, h / 2 - 9, 18, 18, 2);
  g.fill();
  g.fillStyle = '#e5484d';
  g.fillRect(bx + 6, h / 2 - 5, 6, 10);
  if (w > 400) label(g, device, 12, h / 2, 7, 'left', true);
}

function paintRackFrame(g, device) {
  const { w, h } = device;
  g.fillStyle = panelGrad(g, 0, 0, w, h, '#242b33', '#4b5662', '#131920');
  roundRectPath(g, 0, 0, w, h, 7);
  g.fill();
  g.fillStyle = panelGrad(g, 27, 38, w - 54, h - 68, '#0d1116', '#090d11', '#19222b');
  roundRectPath(g, 27, 38, w - 54, h - 68, 3);
  g.fill();
  for (const x of [8, w - 21]) {
    // Cable-management finger duct sits outside the mounting rail.
    paintServiceInset(g, { x, y: 37, w: 13, h: h - 68 }, '#1e2730');
    for (let y = 44; y < h - 46; y += 21) {
      g.fillStyle = '#0a1015';
      g.fillRect(x + 3, y, 7, 7);
      g.fillStyle = 'rgba(182,201,216,0.25)';
      g.fillRect(x + 2, y + 7, 9, 1);
    }
  }
  for (const x of [26, w - 34]) {
    g.fillStyle = '#465564';
    g.fillRect(x, 38, 8, h - 68);
    for (let y = 45; y < h - 39; y += 18.6) {
      g.fillStyle = '#0b1117';
      g.fillRect(x + 2, y, 4, 5);
    }
  }
  g.fillStyle = 'rgba(255,255,255,0.07)';
  g.fillRect(3, 2, w - 6, 2);
  g.fillStyle = '#111920';
  g.fillRect(32, 32, w - 64, 2);
  g.fillRect(32, h - 26, w - 64, 2);
  g.fillStyle = '#a6b7c6';
  g.font = `700 11px ${MONO_FONT}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(device.label || 'RACK', w / 2, 20);
  screwHead(g, 14, 14, 3.4, 0.7);
  screwHead(g, w - 14, 14, 3.4, 2.1);
  screwHead(g, 14, h - 14, 3.4, 1.3);
  screwHead(g, w - 14, h - 14, 3.4, 0.2);
  grainOverlay(g, 0, 0, w, h, device.seed, 0.35);
}

// ---------------------------------------------------------------------------
// Gadget & machine painters (Middle+ device variety)
// ---------------------------------------------------------------------------

function paintArduino(g, device) {
  const { w, h } = device;
  // teal PCB
  g.fillStyle = panelGrad(g, 0, 0, w, h, '#0e6b5c', '#19907c', '#07423a');
  roundRectPath(g, 0, 0, w, h, 5);
  g.fill();
  g.strokeStyle = 'rgba(0,0,0,0.4)';
  g.lineWidth = 1;
  g.stroke();
  // MCU chip + small ICs
  g.fillStyle = '#101317';
  roundRectPath(g, w * 0.36, h * 0.3, w * 0.3, h * 0.34, 2);
  g.fill();
  g.fillStyle = '#181c22';
  g.fillRect(w * 0.14, h * 0.34, w * 0.12, h * 0.2);
  // gold pin headers along the top
  g.fillStyle = '#c9a24a';
  for (let x = 10; x < w - 10; x += 6) g.fillRect(x, 4, 3, 6);
  // silkscreen traces
  g.strokeStyle = 'rgba(255,255,255,0.14)';
  g.beginPath();
  g.moveTo(8, h * 0.6); g.lineTo(w * 0.34, h * 0.6);
  g.moveTo(w * 0.7, h * 0.4); g.lineTo(w - 8, h * 0.4);
  g.stroke();
  grainOverlay(g, 0, 0, w, h, device.seed, 0.3);
}

function paintPrinter3d(g, device) {
  const { w, h } = device;
  // gantry frame
  g.fillStyle = panelGrad(g, 0, 0, 16, h, '#2b313a', '#454c58', '#181c22');
  g.fillRect(6, 8, 14, h - 46);
  g.fillRect(w - 20, 8, 14, h - 46);
  g.fillRect(6, 8, w - 12, 14); // top bar
  // crossbar + extruder
  const barY = h * 0.42;
  g.fillStyle = '#232830';
  g.fillRect(10, barY, w - 20, 10);
  g.fillStyle = panelGrad(g, w * 0.42, barY - 6, 34, 34, '#3a3f47', '#5b6270', '#1c2027');
  roundRectPath(g, w * 0.42, barY - 6, 34, 34, 3);
  g.fill();
  g.fillStyle = '#e6a13c';
  g.beginPath();
  g.moveTo(w * 0.42 + 13, barY + 28);
  g.lineTo(w * 0.42 + 21, barY + 28);
  g.lineTo(w * 0.42 + 17, barY + 36);
  g.closePath();
  g.fill();
  // heated bed
  g.fillStyle = panelGrad(g, 14, h * 0.66, w - 28, 14, '#17191d', '#2a2e35', '#0d0f12');
  roundRectPath(g, 14, h * 0.66, w - 28, 14, 2);
  g.fill();
  // control box — the I/O panel (ports live inside it)
  g.fillStyle = panelGrad(g, 6, h - 40, w * 0.62, 40, '#191c21', '#262b33', '#0e1013');
  roundRectPath(g, 6, h - 40, w * 0.62, 40, 3);
  g.fill();
  // tiny UI screen
  g.fillStyle = '#0a2c3d';
  g.fillRect(w * 0.72, h - 38, w * 0.2, 18);
  g.fillStyle = 'rgba(57,182,230,0.5)';
  g.fillRect(w * 0.73, h - 35, w * 0.12, 3);
  screwHead(g, 12, 14, 2.6, 0.7);
  screwHead(g, w - 12, 14, 2.6, 1.9);
  label(g, device, w / 2, h - 52, 7, 'center', true);
}

function paintLinebot(g, device) {
  const { w, h } = device;
  const bodyH = h - 26;
  // wheels
  g.fillStyle = '#101317';
  g.beginPath();
  g.arc(w * 0.26, h - 16, 15, 0, Math.PI * 2);
  g.arc(w * 0.74, h - 16, 15, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#3a3f47';
  g.beginPath();
  g.arc(w * 0.26, h - 16, 6, 0, Math.PI * 2);
  g.arc(w * 0.74, h - 16, 6, 0, Math.PI * 2);
  g.fill();
  // chassis
  g.fillStyle = panelGrad(g, 4, 6, w - 8, bodyH, '#20418a', '#3157b3', '#12244d');
  roundRectPath(g, 4, 6, w - 8, bodyH, 12);
  g.fill();
  g.fillStyle = 'rgba(255,255,255,0.12)';
  g.fillRect(8, 8, w - 16, 2);
  // front sensor bar
  g.fillStyle = '#0c0e11';
  roundRectPath(g, 8, bodyH - 8, w * 0.28, 10, 3);
  g.fill();
  g.fillStyle = '#e5484d';
  for (let i = 0; i < 3; i++) {
    g.beginPath();
    g.arc(16 + i * 9, bodyH - 3, 1.6, 0, Math.PI * 2);
    g.fill();
  }
  label(g, device, w / 2, 22, 6.5, 'center', true);
  grainOverlay(g, 0, 0, w, h, device.seed, 0.3);
}

function paintPiCluster(g, device) {
  const { w, h } = device;
  const baseY = h - 56;
  const spacing = (baseY - 21) / 4;
  const left = 14, right = w - 14;

  // Open aluminum cage with brass standoffs between each board.
  g.fillStyle = panelGrad(g, 6, 4, w - 12, baseY, '#343f46', '#809095', '#202830');
  roundRectPath(g, 6, 5, w - 12, 8, 3);
  g.fill();
  for (const x of [left + 5, right - 5]) {
    g.fillStyle = '#4a565c';
    g.fillRect(x - 3, 10, 6, baseY - 8);
    g.fillStyle = '#91a0a0';
    g.fillRect(x - 3, 10, 1.5, baseY - 8);
  }

  for (let i = 0; i < 4; i++) {
    const y = 15 + i * spacing;
    const pcbH = spacing * 0.64;
    g.fillStyle = '#0d302b';
    roundRectPath(g, left, y + 7, right - left, pcbH, 3);
    g.fill();
    g.fillStyle = panelGrad(g, left, y, right - left, pcbH, '#246453', '#427d68', '#164737');
    g.beginPath();
    g.moveTo(left + 8, y);
    g.lineTo(right - 8, y);
    g.lineTo(right, y + pcbH);
    g.lineTo(left, y + pcbH);
    g.closePath();
    g.fill();
    g.strokeStyle = '#4c8c75';
    g.lineWidth = 1;
    g.stroke();

    // Packaged SoC, finned heat sink, and the dual-row pin header.
    const chipX = w * 0.29, chipW = w * 0.24;
    g.fillStyle = '#102421';
    roundRectPath(g, chipX - 3, y + 5, chipW + 6, 15, 2);
    g.fill();
    g.fillStyle = panelGrad(g, chipX, y - 1, chipW, 13, '#3c4d50', '#748383', '#273637');
    roundRectPath(g, chipX, y - 1, chipW, 13, 2);
    g.fill();
    g.fillStyle = '#9aa5a2';
    for (let fin = 3; fin < chipW - 2; fin += 5) g.fillRect(chipX + fin, y, 2, 9);
    const headerX = w * 0.56, headerW = w * 0.17;
    g.fillStyle = '#171e20';
    g.fillRect(headerX, y + 2, headerW, 12);
    g.fillStyle = '#b79d64';
    for (let pin = 3; pin < headerW - 1; pin += 4.5) {
      g.fillRect(headerX + pin, y + 4, 1.8, 2.8);
      g.fillRect(headerX + pin, y + 9, 1.8, 2.8);
    }

    // Closed metal shells on the board edge, separate from the playable
    // sockets in the backplane below.
    const shieldW = w * 0.085;
    g.fillStyle = panelGrad(g, right - shieldW - 6, y + 2, shieldW, 13, '#727d80', '#adbac0', '#394548');
    roundRectPath(g, right - shieldW - 6, y + 2, shieldW, 13, 2);
    g.fill();
    for (const x of [left + 7, right - 7]) {
      g.fillStyle = '#837352';
      g.fillRect(x - 2.3, y + pcbH, 4.6, 7);
      g.fillStyle = '#b19b6a';
      g.fillRect(x - 2.3, y + pcbH, 1.5, 6);
    }
  }

  // Backplane face surrounds the original two socket rows.
  g.fillStyle = panelGrad(g, 3, baseY, w - 6, 56, '#27323a', '#4e5b61', '#181f27');
  roundRectPath(g, 3, baseY, w - 6, 56, 5);
  g.fill();
  g.fillStyle = '#171e24';
  roundRectPath(g, 8, baseY + 5, w - 16, 44, 4);
  g.fill();
  g.fillStyle = 'rgba(225,237,237,0.14)';
  g.fillRect(9, baseY + 50, w - 18, 1);
  screwHead(g, 6.5, baseY + 6, 2, 0.3);
  screwHead(g, w - 6.5, h - 6, 2, 1.5);
}

function paintRobotArm(g, device) {
  const { w, h } = device;
  // pedestal — the I/O panel (ports live inside it)
  g.fillStyle = panelGrad(g, w * 0.2, h - 40, w * 0.6, 40, '#2b313a', '#454c58', '#181c22');
  roundRectPath(g, w * 0.2, h - 40, w * 0.6, 40, 5);
  g.fill();
  g.fillStyle = 'rgba(0,0,0,0.35)';
  roundRectPath(g, w * 0.23, h - 34, w * 0.54, 28, 3);
  g.fill();
  // lower arm (leaning)
  g.save();
  g.translate(w * 0.5, h - 40);
  g.rotate(-0.5);
  g.fillStyle = panelGrad(g, -14, -h * 0.44, 28, h * 0.44, '#e6a13c', '#f2bc6b', '#9a6a24');
  roundRectPath(g, -14, -h * 0.44, 28, h * 0.44, 9);
  g.fill();
  // elbow
  g.translate(0, -h * 0.44);
  g.fillStyle = '#232830';
  g.beginPath();
  g.arc(0, 0, 15, 0, Math.PI * 2);
  g.fill();
  // upper arm
  g.rotate(0.9);
  g.fillStyle = panelGrad(g, -11, -h * 0.3, 22, h * 0.3, '#e6a13c', '#f2bc6b', '#9a6a24');
  roundRectPath(g, -11, -h * 0.3, 22, h * 0.3, 8);
  g.fill();
  // gripper
  g.translate(0, -h * 0.3);
  g.fillStyle = '#c7ccd2';
  g.fillRect(-9, -14, 7, 16);
  g.fillRect(2, -14, 7, 16);
  g.restore();
  screwHead(g, w * 0.24, h - 36, 2.6, 0.6);
  screwHead(g, w * 0.76, h - 36, 2.6, 2.1);
  label(g, device, w / 2, h - 50, 6.5, 'center', true);
}

function paintMiner(g, device) {
  const { w, h } = device;
  paintGenericPanel(g, device, '#22262d');
  brushedStripes(g, 2, 2, w - 4, h - 4, device.seed, { horizontal: true, alpha: 0.06 });
  // big intake fan
  const fx = w * 0.24, fy = h * 0.44, fr = Math.min(h * 0.34, 44);
  g.fillStyle = '#0c0e11';
  g.beginPath();
  g.arc(fx, fy, fr, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = '#3a3f47';
  g.lineWidth = 3;
  g.stroke();
  g.strokeStyle = 'rgba(139,148,163,0.7)';
  g.lineWidth = 4;
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.5;
    g.beginPath();
    g.arc(fx, fy, fr * 0.62, a, a + 0.85);
    g.stroke();
  }
  g.fillStyle = '#3a3f47';
  g.beginPath();
  g.arc(fx, fy, 7, 0, Math.PI * 2);
  g.fill();
  // heatsink fins
  g.fillStyle = 'rgba(0,0,0,0.5)';
  for (let x = w * 0.5; x < w - 16; x += 9) g.fillRect(x, 12, 4, h * 0.5);
  label(g, device, w * 0.5, h - 34, 6.5, 'left', true);
}

function paintLabCylinder(g, x, y, w, h, base, light, dark) {
  const sheen = g.createLinearGradient(x, y, x + w, y);
  sheen.addColorStop(0, dark);
  sheen.addColorStop(0.22, light);
  sheen.addColorStop(0.6, base);
  sheen.addColorStop(1, dark);
  g.fillStyle = sheen;
  roundRectPath(g, x, y, w, h, Math.min(8, h * 0.2));
  g.fill();
}

function paintMicroscope(g, device) {
  const { w, h } = device;
  const cx = w * 0.31;
  const chamberY = h * 0.49;

  // A tall lens column enters a separate sample chamber.
  paintLabCylinder(g, cx - w * 0.105, h * 0.055, w * 0.21, h * 0.13,
    '#596771', '#9eacb3', '#34434e');
  paintLabCylinder(g, cx - w * 0.124, h * 0.15, w * 0.248, h * 0.31,
    '#8a969e', '#c8d0d1', '#53616d');
  for (const [y, width, height] of [[0.18, 0.27, 0.034], [0.29, 0.295, 0.049], [0.41, 0.345, 0.105]]) {
    paintLabCylinder(g, cx - (w * width) / 2, h * y, w * width, h * height,
      '#697782', '#aebec0', '#43515b');
    g.fillStyle = 'rgba(232,240,237,0.18)';
    g.fillRect(cx - w * width * 0.44, h * y + 3, w * width * 0.88, 2);
  }

  // Enclosure, side seam, and a dark sample door with a latch.
  g.fillStyle = panelGrad(g, w * 0.065, chamberY, w * 0.87, h - chamberY, '#89969d', '#b6c2c2', '#4b5964');
  roundRectPath(g, w * 0.065, chamberY, w * 0.87, h - chamberY - 3, 8);
  g.fill();
  const seamY = chamberY + h * 0.032;
  g.fillStyle = '#71818b';
  g.fillRect(w * 0.073, seamY, w * 0.855, 2);
  g.fillStyle = '#a6b4b6';
  g.fillRect(w * 0.073, seamY + 2, w * 0.855, 1);
  const hatchX = w * 0.116, hatchY = h * 0.57, hatchW = w * 0.38, hatchH = h * 0.24;
  g.fillStyle = '#33424b';
  roundRectPath(g, hatchX - 3, hatchY - 3, hatchW + 6, hatchH + 6, 13);
  g.fill();
  g.fillStyle = panelGrad(g, hatchX, hatchY, hatchW, hatchH, '#586872', '#74838c', '#34424d');
  roundRectPath(g, hatchX, hatchY, hatchW, hatchH, 10);
  g.fill();
  g.fillStyle = '#1b252c';
  roundRectPath(g, hatchX + hatchW * 0.14, hatchY + hatchH * 0.36, hatchW * 0.72, hatchH * 0.28, 5);
  g.fill();
  paintLabCylinder(g, hatchX + hatchW * 0.24, hatchY + hatchH * 0.43, hatchW * 0.52, hatchH * 0.14,
    '#8e9ca0', '#c9d3d4', '#4a5a64');
  screwHead(g, hatchX + 10, hatchY + 10, 2.7, 0.3);
  screwHead(g, hatchX + hatchW - 10, hatchY + hatchH - 10, 2.7, 1.4);

  // Separate status console. Its screen depicts a grayscale sample.
  const screenX = w * 0.575, screenY = h * 0.27;
  const screenW = w * 0.36, screenH = h * 0.17;
  g.fillStyle = panelGrad(g, screenX, screenY, screenW, screenH, '#2b3841', '#44535b', '#17232b');
  roundRectPath(g, screenX, screenY, screenW, screenH, 5);
  g.fill();
  g.fillStyle = '#202c34';
  g.fillRect(screenX + screenW * 0.43, screenY + screenH, screenW * 0.19, chamberY - screenY - screenH);
  const displayX = screenX + 7, displayY = screenY + 7;
  const displayW = screenW - 14, displayH = screenH - 14;
  g.fillStyle = '#182224';
  g.fillRect(displayX, displayY, displayW, displayH);
  g.save();
  g.beginPath();
  g.rect(displayX, displayY, displayW, displayH);
  g.clip();
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 5; col++) {
      const variation = ((device.seed + row * 7 + col * 11) >>> 0) % 5;
      const x = displayX + displayW * (col + 0.33 + (row % 2) * 0.3) / 5;
      const y = displayY + displayH * (row + 0.58) / 3;
      g.beginPath();
      g.ellipse(x, y, displayW * 0.09, displayH * (0.10 + variation * 0.015), Math.PI / 7, 0, Math.PI * 2);
      g.fillStyle = `rgba(194,207,203,${0.14 + variation * 0.05})`;
      g.fill();
      g.strokeStyle = 'rgba(216,224,221,0.16)';
      g.lineWidth = 0.7;
      g.stroke();
    }
  }
  g.restore();
  g.fillStyle = '#b1bdbb';
  g.fillRect(displayX + displayW * 0.66, displayY + displayH - 5, displayW * 0.23, 1.1);

  // Playable ports stay in the original external service compartment.
  const serviceX = w * 0.43, serviceY = h - 69, serviceW = w * 0.53;
  g.fillStyle = panelGrad(g, serviceX, serviceY, serviceW, 61, '#222c36', '#38444c', '#141c23');
  roundRectPath(g, serviceX, serviceY, serviceW, 61, 5);
  g.fill();
  g.fillStyle = 'rgba(196,210,207,0.18)';
  g.fillRect(serviceX + 5, serviceY + 58, serviceW - 10, 1);
  ventSlots(g, w * 0.55, h * 0.57, w * 0.31, h * 0.19, { cols: 4, rows: 4, slotW: w * 0.058, slotH: 3 });
  g.fillStyle = '#36434c';
  g.font = `700 13px ${MONO_FONT}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('SEM', cx, h * 0.534);
}

function paintHumanoid(g, device) {
  const { w, h } = device;
  const cx = w / 2;
  // charging dock — the I/O panel (ports live inside it)
  g.fillStyle = panelGrad(g, 8, h - 34, w - 16, 34, '#191c21', '#262b33', '#0e1013');
  roundRectPath(g, 8, h - 34, w - 16, 34, 5);
  g.fill();
  g.fillStyle = 'rgba(0,0,0,0.35)';
  roundRectPath(g, 14, h - 30, w - 28, 26, 3);
  g.fill();
  // legs (end above the dock)
  g.fillStyle = panelGrad(g, cx - 34, h * 0.55, 26, h * 0.36, '#2b313a', '#454c58', '#181c22');
  roundRectPath(g, cx - 34, h * 0.55, 26, h * 0.36, 8);
  g.fill();
  roundRectPath(g, cx + 8, h * 0.55, 26, h * 0.36, 8);
  g.fill();
  // torso
  g.fillStyle = panelGrad(g, cx - 52, h * 0.22, 104, h * 0.36, '#c7ccd2', '#e4e8ec', '#7e858e');
  roundRectPath(g, cx - 52, h * 0.22, 104, h * 0.36, 14);
  g.fill();
  // chest core
  g.fillStyle = '#0c0e11';
  g.beginPath();
  g.arc(cx, h * 0.36, 13, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = 'rgba(57,182,230,0.6)';
  g.beginPath();
  g.arc(cx, h * 0.36, 6, 0, Math.PI * 2);
  g.fill();
  // arms
  g.fillStyle = panelGrad(g, cx - 78, h * 0.24, 20, h * 0.3, '#8b929c', '#b9bfc7', '#565d67');
  roundRectPath(g, cx - 78, h * 0.24, 20, h * 0.3, 8);
  g.fill();
  roundRectPath(g, cx + 58, h * 0.24, 20, h * 0.3, 8);
  g.fill();
  // head with visor
  g.fillStyle = panelGrad(g, cx - 26, h * 0.08, 52, 44, '#c7ccd2', '#e4e8ec', '#7e858e');
  roundRectPath(g, cx - 26, h * 0.08, 52, 44, 12);
  g.fill();
  g.fillStyle = '#0c0e11';
  roundRectPath(g, cx - 18, h * 0.08 + 14, 36, 12, 5);
  g.fill();
  g.fillStyle = 'rgba(57,182,230,0.8)';
  g.fillRect(cx - 14, h * 0.08 + 18, 28, 3);
  label(g, device, cx, h - 42, 6.5, 'center', true);
}

function paintAmp(g, device) {
  const { w, h } = device;
  paintGenericPanel(g, device, '#1d1a16');
  // tubes glowing behind a top grille
  for (let i = 0; i < 4; i++) {
    const tx = w * 0.14 + i * w * 0.11, ty = 22;
    const glow = g.createRadialGradient(tx, ty, 1, tx, ty, 15);
    glow.addColorStop(0, 'rgba(230,161,60,0.8)');
    glow.addColorStop(0.5, 'rgba(230,120,40,0.3)');
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = glow;
    g.beginPath();
    g.arc(tx, ty, 15, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = 'rgba(199,204,210,0.4)';
    g.lineWidth = 1;
    roundRectPath(g, tx - 7, ty - 14, 14, 26, 6);
    g.stroke();
  }
  // VU window
  g.fillStyle = '#2a1f0c';
  roundRectPath(g, w * 0.6, 12, w * 0.3, 26, 4);
  g.fill();
  g.strokeStyle = '#e6a13c';
  g.lineWidth = 1.6;
  g.beginPath();
  g.moveTo(w * 0.75, 34);
  g.lineTo(w * 0.75 + 10 * Math.cos(-1.1), 34 + 10 * Math.sin(-1.1));
  g.stroke();
  // knobs
  for (const kx of [0.14, 0.26, 0.38]) {
    g.fillStyle = panelGrad(g, w * kx - 9, h - 44, 18, 18, '#3a3f47', '#5b6270', '#1c2027');
    g.beginPath();
    g.arc(w * kx, h - 35, 9, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = '#e7ebf0';
    g.lineWidth = 1.4;
    g.beginPath();
    g.moveTo(w * kx, h - 35);
    g.lineTo(w * kx, h - 43);
    g.stroke();
  }
  label(g, device, w * 0.75, 48, 6.5, 'center', true);
}

function paintEvCar(g, device) {
  const { w, h } = device;
  const groundY = h - 6;
  const bodyBottom = h - 84; // ground clearance shows the under-body plate
  // body silhouette
  g.fillStyle = panelGrad(g, 0, h * 0.14, w, bodyBottom - h * 0.14, '#2f6ea8', '#4a8dc9', '#1a3c5e');
  g.beginPath();
  g.moveTo(w * 0.03, bodyBottom - 40);
  g.quadraticCurveTo(w * 0.055, h * 0.4, w * 0.19, h * 0.38);
  g.quadraticCurveTo(w * 0.31, h * 0.14, w * 0.52, h * 0.14);
  g.quadraticCurveTo(w * 0.72, h * 0.14, w * 0.8, h * 0.38);
  g.quadraticCurveTo(w * 0.95, h * 0.42, w * 0.97, bodyBottom - 36);
  g.quadraticCurveTo(w * 0.98, bodyBottom, w * 0.9, bodyBottom);
  g.lineTo(w * 0.1, bodyBottom);
  g.quadraticCurveTo(w * 0.02, bodyBottom, w * 0.03, bodyBottom - 40);
  g.closePath();
  g.fill();
  // windows
  g.fillStyle = '#0a0d14';
  g.beginPath();
  g.moveTo(w * 0.32, h * 0.38);
  g.quadraticCurveTo(w * 0.35, h * 0.19, w * 0.5, h * 0.19);
  g.lineTo(w * 0.5, h * 0.38);
  g.closePath();
  g.fill();
  g.beginPath();
  g.moveTo(w * 0.53, h * 0.19);
  g.quadraticCurveTo(w * 0.67, h * 0.19, w * 0.74, h * 0.38);
  g.lineTo(w * 0.53, h * 0.38);
  g.closePath();
  g.fill();
  // door seam + handle
  g.strokeStyle = 'rgba(0,0,0,0.3)';
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(w * 0.52, h * 0.4);
  g.lineTo(w * 0.52, bodyBottom - 8);
  g.stroke();
  g.fillStyle = 'rgba(255,255,255,0.25)';
  g.fillRect(w * 0.46, h * 0.46, 34, 5);
  // big wheels
  for (const wx of [0.2, 0.8]) {
    const cxw = w * wx, cyw = h - 70, r = 64;
    g.fillStyle = '#0c0e11';
    g.beginPath();
    g.arc(cxw, cyw, r, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.07)';
    g.lineWidth = 3;
    g.beginPath();
    g.arc(cxw, cyw, r - 3, 0, Math.PI * 2);
    g.stroke();
    g.fillStyle = panelGrad(g, cxw - 30, cyw - 30, 60, 60, '#3a3f47', '#5b6270', '#1c2027');
    g.beginPath();
    g.arc(cxw, cyw, 30, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = 'rgba(199,204,210,0.6)';
    g.lineWidth = 4;
    for (let s = 0; s < 5; s++) {
      const a = (s / 5) * Math.PI * 2 + 0.3;
      g.beginPath();
      g.moveTo(cxw, cyw);
      g.lineTo(cxw + Math.cos(a) * 26, cyw + Math.sin(a) * 26);
      g.stroke();
    }
    g.fillStyle = '#8b94a3';
    g.beginPath();
    g.arc(cxw, cyw, 7, 0, Math.PI * 2);
    g.fill();
  }
  // under-body service plate between the wheels — the I/O panel:
  // charging/diagnostic sockets face DOWN, cables drop under the car
  g.fillStyle = panelGrad(g, w * 0.3, h - 52, w * 0.4, 44, '#191c21', '#262b33', '#0e1013');
  roundRectPath(g, w * 0.3, h - 52, w * 0.4, 44, 5);
  g.fill();
  g.fillStyle = 'rgba(0,0,0,0.4)';
  roundRectPath(g, w * 0.315, h - 46, w * 0.37, 34, 3);
  g.fill();
  screwHead(g, w * 0.315 - 4, h - 30, 2.6, 0.7);
  screwHead(g, w * 0.685 + 4, h - 30, 2.6, 1.9);
  // lights
  g.fillStyle = 'rgba(255,241,214,0.85)';
  g.fillRect(w * 0.945, bodyBottom - 52, 18, 8);
  g.fillStyle = '#e5484d';
  g.fillRect(w * 0.028, bodyBottom - 50, 13, 7);
  label(g, device, w * 0.5, h * 0.52, 8, 'center', true);
}

function paintQuantum(g, device) {
  const { w, h } = device;
  const cx = w / 2;
  // A thin, open support keeps the cooling stages visible.
  for (const x of [w * 0.075, w * 0.925 - 10]) {
    g.fillStyle = panelGrad(g, x, 11, 10, h - 43, '#323d47', '#5d6c76', '#202830');
    roundRectPath(g, x, 11, 10, h - 43, 3);
    g.fill();
    g.fillStyle = 'rgba(204,215,216,0.18)';
    g.fillRect(x + 1.5, 21, 1, h - 69);
  }

  // Accessible room-temperature connector box at the existing port row.
  g.fillStyle = panelGrad(g, 23, 12, w - 46, 67, '#3a4a55', '#637580', '#27333b');
  roundRectPath(g, 23, 12, w - 46, 67, 5);
  g.fill();
  g.fillStyle = '#172127';
  roundRectPath(g, 30, 31, w - 60, 43, 4);
  g.fill();
  g.fillStyle = '#b8c9cd';
  g.font = `700 9px ${MONO_FONT}`;
  g.textAlign = 'left';
  g.textBaseline = 'middle';
  g.fillText('ROOM-TEMP I/O', 36, 23);
  screwHead(g, 31, 21, 2.5, 0.5);
  screwHead(g, w - 31, 21, 2.5, 1.9);

  const stages = [
    { y: h * 0.19, width: w * 0.77 },
    { y: h * 0.30, width: w * 0.67 },
    { y: h * 0.42, width: w * 0.55 },
    { y: h * 0.55, width: w * 0.47 },
    { y: h * 0.68, width: w * 0.35 },
  ];

  // Mounting columns and curved, fixed coax runs line the cutaway.
  g.strokeStyle = '#777164';
  g.lineWidth = 2;
  for (let i = 1; i < stages.length; i++) {
    const from = stages[i - 1], to = stages[i];
    for (const side of [-1, 1]) {
      const x = cx + side * to.width * 0.37;
      g.beginPath();
      g.moveTo(x, from.y);
      g.lineTo(x, to.y);
      g.stroke();
    }
  }
  g.lineCap = 'round';
  for (const [index, fraction] of [-0.24, -0.11, 0.10, 0.23].entries()) {
    g.beginPath();
    g.moveTo(cx + fraction * stages[0].width, stages[0].y);
    for (let i = 1; i < stages.length; i++) {
      const from = stages[i - 1], to = stages[i];
      const x0 = cx + fraction * from.width, x1 = cx + fraction * to.width;
      const curve = Math.sign(fraction) * (i % 2 ? 13 : -9);
      const span = to.y - from.y;
      g.bezierCurveTo(x0 + curve, from.y + span * 0.38,
        x1 - curve * 0.73, to.y - span * 0.33, x1, to.y);
    }
    g.strokeStyle = '#322521';
    g.lineWidth = 4.1;
    g.stroke();
    g.strokeStyle = index % 2 ? '#94623e' : '#bb8357';
    g.lineWidth = 2.2;
    g.stroke();
  }
  g.lineCap = 'butt';

  // Brushed warm-metal flanges taper down toward the sealed shield can.
  for (const [i, flange] of stages.entries()) {
    const { y, width } = flange;
    const rx = width / 2, ry = 5 + width * 0.027;
    g.fillStyle = panelGrad(g, cx - rx, y, width, 9, '#846241', '#ad8b61', '#5c462f');
    g.fillRect(cx - rx, y, width, 7);
    g.beginPath();
    g.ellipse(cx, y + 7, rx, ry, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = panelGrad(g, cx - rx, y - ry, width, ry * 2,
      i === 0 ? '#889da3' : '#b0956b', i === 0 ? '#c6d0ce' : '#dec298', i === 0 ? '#53666d' : '#8c6a48');
    g.beginPath();
    g.ellipse(cx, y, rx, ry, 0, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = 'rgba(239,218,183,0.24)';
    g.lineWidth = 1;
    g.stroke();
    for (const side of [-1, 1]) screwHead(g, cx + side * rx * 0.82, y + 0.2, 2.1, 0.7);
  }

  const shieldY = h * 0.704;
  paintLabCylinder(g, cx - w * 0.135, shieldY, w * 0.27, h * 0.157,
    '#6d7c82', '#aebcbb', '#46565f');
  g.fillStyle = '#9aabad';
  g.beginPath();
  g.ellipse(cx, shieldY + 5, w * 0.134, 6, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = 'rgba(227,235,229,0.18)';
  g.fillRect(cx - w * 0.12, h * 0.83, w * 0.24, 2);
  g.fillStyle = panelGrad(g, 18, h - 42, w - 36, 31, '#2c3840', '#4b5b62', '#182127');
  roundRectPath(g, 18, h - 42, w - 36, 31, 5);
  g.fill();
  label(g, device, cx, h - 26, 8, 'center');
}

function paintSupercomputer(g, device) {
  const { w, h } = device;
  paintGenericPanel(g, device, '#14171c');
  // LED matrix door — deterministic twinkle pattern from the seed
  const cols = 12, rows = 14;
  const cellW = (w - 60) / cols, cellH = (h - 120) / rows;
  let s = device.seed >>> 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      s = (s * 1664525 + 1013904223) >>> 0;
      const v = s % 100;
      if (v < 34) {
        g.fillStyle = v < 6 ? '#39b6e6' : v < 12 ? '#3ecf8e' : 'rgba(139,148,163,0.35)';
        g.fillRect(30 + c * cellW + cellW * 0.3, 26 + r * cellH + cellH * 0.3, cellW * 0.32, cellH * 0.32);
      }
    }
  }
  // frame line around the door
  g.strokeStyle = 'rgba(255,255,255,0.1)';
  g.lineWidth = 2;
  roundRectPath(g, 24, 20, w - 48, h - 112, 4);
  g.stroke();
  // bottom vent + I/O area
  ventSlots(g, 24, h - 84, w * 0.5, 22, { cols: 10, rows: 2 });
  screwHead(g, 14, 14, 3, 0.5);
  screwHead(g, w - 14, 14, 3, 1.8);
  screwHead(g, 14, h - 14, 3, 2.4);
  screwHead(g, w - 14, h - 14, 3, 1.1);
  label(g, device, w / 2, h - 96, 7.5, 'center', false);
}

const PAINTERS = {
  switch: paintSwitch,
  patch_panel: paintPatchPanel,
  server_1u: paintServer,
  server_2u: paintServer,
  nas: paintNas,
  mac_mini: paintMacMini,
  display: paintDisplay,
  pdu: paintPdu,
  rack_frame: paintRackFrame,
  arduino: paintArduino,
  printer3d: paintPrinter3d,
  linebot: paintLinebot,
  pi_cluster: paintPiCluster,
  robot_arm: paintRobotArm,
  miner: paintMiner,
  microscope: paintMicroscope,
  humanoid: paintHumanoid,
  amp: paintAmp,
  ev_car: paintEvCar,
  quantum: paintQuantum,
  supercomputer: paintSupercomputer,
};
