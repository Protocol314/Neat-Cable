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

function paintSwitch(g, device) {
  const { w, h } = device;
  paintGenericPanel(g, device);
  rackEars(g, device);
  // recessed port field
  g.fillStyle = 'rgba(0,0,0,0.32)';
  roundRectPath(g, 88, 5, w - 104, h - 10, 3);
  g.fill();
  label(g, device, 12, h - 12, 8);
  screwHead(g, 50, h - 11, 2.6, 1.1);
}

function paintPatchPanel(g, device) {
  const { w, h } = device;
  g.fillStyle = panelGrad(g, 0, 0, w, h, '#3a3f47', '#5b6270', '#1c2027');
  roundRectPath(g, 0, 0, w, h, 3);
  g.fill();
  brushedStripes(g, 0, 0, w, h, device.seed, { horizontal: true, alpha: 0.07 });
  g.fillStyle = 'rgba(255,255,255,0.12)';
  g.fillRect(2, 1, w - 4, 1.5);
  g.fillStyle = 'rgba(0,0,0,0.4)';
  g.fillRect(0, h - 2, w, 2);
  rackEars(g, device);
  label(g, device, 12, h / 2, 8);
}

function paintServer(g, device) {
  const { w, h } = device;
  paintGenericPanel(g, device);
  rackEars(g, device);
  const twoU = h > 80;
  // drive bays on the left half
  const bays = twoU ? 8 : 4;
  const rows = twoU ? 2 : 1;
  const cols = bays / rows;
  const bayW = (w * 0.42 - 16) / cols, bayH = (h - 16) / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const bx = 50 + c * bayW, by = 8 + r * bayH;
      g.fillStyle = '#101317';
      roundRectPath(g, bx, by, bayW - 4, bayH - 4, 2);
      g.fill();
      g.fillStyle = 'rgba(255,255,255,0.05)';
      g.fillRect(bx, by, bayW - 4, 1);
      g.fillStyle = ((device.seed >> (r * cols + c)) & 1) ? '#3ecf8e' : '#2a2f37';
      g.beginPath();
      g.arc(bx + bayW - 10, by + bayH / 2 - 2, 1.6, 0, Math.PI * 2);
      g.fill();
    }
  }
  ventSlots(g, w * 0.44 + 8, 8, w * 0.04, h - 16, { cols: 2, rows: twoU ? 6 : 3 });
  label(g, device, 12, h - 10, 7, 'left', true);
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
  // brushed aluminum rounded body
  g.fillStyle = panelGrad(g, 0, 0, w, h, '#9aa0a8', '#c3c9d1', '#5f6670');
  roundRectPath(g, 0, 0, w, h, 12);
  g.fill();
  brushedStripes(g, 2, 2, w - 4, h - 4, device.seed, { horizontal: true, alpha: 0.08 });
  g.strokeStyle = 'rgba(0,0,0,0.35)';
  g.lineWidth = 1;
  roundRectPath(g, 0.5, 0.5, w - 1, h - 1, 12);
  g.stroke();
  // recessed port strip along the bottom
  g.fillStyle = 'rgba(12,14,17,0.85)';
  roundRectPath(g, 8, h - 32, w - 16, 26, 6);
  g.fill();
  g.fillStyle = 'rgba(255,255,255,0.1)';
  g.fillRect(10, h - 7, w - 20, 1.2);
  label(g, device, 12, 12, 7, 'left', true);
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
  // outer frame
  g.fillStyle = panelGrad(g, 0, 0, w, h, '#22262d', '#343a43', '#111318');
  roundRectPath(g, 0, 0, w, h, 6);
  g.fill();
  // inner cavity
  g.fillStyle = '#0b0d11';
  roundRectPath(g, 30, 38, w - 60, h - 68, 3);
  g.fill();
  // mounting rails with square holes every 1U/3
  g.fillStyle = '#2b313a';
  g.fillRect(30, 38, 9, h - 68);
  g.fillRect(w - 39, 38, 9, h - 68);
  g.fillStyle = '#07090c';
  for (let y = 44; y < h - 40; y += 18.6) {
    g.fillRect(32.5, y, 4, 6);
    g.fillRect(w - 36.5, y, 4, 6);
  }
  // top/bottom caps + branding
  g.fillStyle = 'rgba(255,255,255,0.07)';
  g.fillRect(3, 2, w - 6, 2);
  g.fillStyle = 'rgba(231,235,240,0.4)';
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
  const baseH = 56;
  const boards = 4;
  const slotH = (h - baseH - 14) / boards;
  // acrylic side rails
  g.fillStyle = 'rgba(199,204,210,0.16)';
  g.fillRect(6, 6, 8, h - baseH);
  g.fillRect(w - 14, 6, 8, h - baseH);
  // stacked PCBs
  for (let i = 0; i < boards; i++) {
    const y = 10 + i * slotH;
    g.fillStyle = panelGrad(g, 12, y, w - 24, slotH * 0.6, '#0e6b46', '#18936a', '#07402b');
    roundRectPath(g, 12, y, w - 24, slotH * 0.6, 3);
    g.fill();
    g.fillStyle = '#101317';
    g.fillRect(20, y + 4, 22, slotH * 0.34);
    g.fillStyle = '#c9a24a';
    for (let x = w - 66; x < w - 30; x += 5) g.fillRect(x, y + 4, 2.5, 4);
    // standoffs
    g.fillStyle = '#8b94a3';
    g.fillRect(16, y + slotH * 0.6, 3, slotH * 0.4);
    g.fillRect(w - 19, y + slotH * 0.6, 3, slotH * 0.4);
  }
  // base I/O plate (ports live here)
  g.fillStyle = panelGrad(g, 4, h - baseH, w - 8, baseH, '#191c21', '#262b33', '#0e1013');
  roundRectPath(g, 4, h - baseH, w - 8, baseH, 4);
  g.fill();
  label(g, device, w / 2, 5, 6.5, 'center', true);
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

function paintMicroscope(g, device) {
  const { w, h } = device;
  // vacuum chamber base
  g.fillStyle = panelGrad(g, w * 0.08, h * 0.55, w * 0.84, h * 0.45, '#9aa0a8', '#c3c9d1', '#5f6670');
  roundRectPath(g, w * 0.08, h * 0.55, w * 0.84, h * 0.45, 8);
  g.fill();
  brushedStripes(g, w * 0.08, h * 0.55, w * 0.84, h * 0.45, device.seed, { horizontal: true, alpha: 0.06 });
  // electron column (stacked rings narrowing upward)
  const cx = w * 0.32;
  const widths = [64, 76, 58, 70, 52, 62];
  let y = h * 0.55;
  for (let i = 0; i < widths.length; i++) {
    const ww = widths[i], hh = h * 0.45 / widths.length * 0.94;
    y -= hh + 2;
    g.fillStyle = panelGrad(g, cx - ww / 2, y, ww, hh, i % 2 ? '#8b929c' : '#aab1ba', '#d5dae0', '#565d67');
    roundRectPath(g, cx - ww / 2, y, ww, hh, 4);
    g.fill();
  }
  // gun cap
  g.fillStyle = '#3a3f47';
  roundRectPath(g, cx - 20, y - 16, 40, 16, 5);
  g.fill();
  // side console with screen
  g.fillStyle = panelGrad(g, w * 0.56, h * 0.3, w * 0.34, h * 0.24, '#17191d', '#2a2e35', '#0d0f12');
  roundRectPath(g, w * 0.56, h * 0.3, w * 0.34, h * 0.24, 5);
  g.fill();
  g.fillStyle = '#0a2c3d';
  g.fillRect(w * 0.585, h * 0.325, w * 0.29, h * 0.15);
  g.fillStyle = 'rgba(57,182,230,0.35)';
  g.beginPath();
  g.arc(w * 0.73, h * 0.4, h * 0.05, 0, Math.PI * 2);
  g.fill();
  // knobs
  for (const kx of [0.62, 0.72, 0.82]) {
    g.fillStyle = '#3a3f47';
    g.beginPath();
    g.arc(w * kx, h * 0.51, 5, 0, Math.PI * 2);
    g.fill();
  }
  // chamber I/O recess (ports live inside it)
  g.fillStyle = 'rgba(0,0,0,0.4)';
  roundRectPath(g, w * 0.42, h - 66, w * 0.54, 52, 4);
  g.fill();
  g.fillStyle = 'rgba(255,255,255,0.06)';
  g.fillRect(w * 0.42 + 2, h - 15.5, w * 0.54 - 4, 1.4);
  screwHead(g, w * 0.14, h * 0.62, 3, 0.4);
  screwHead(g, w * 0.3, h - 40, 3, 1.7);
  label(g, device, w * 0.24, h * 0.6, 7, 'left', true);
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
  // top service flange — the I/O panel: cryostat lines feed from ABOVE
  g.fillStyle = panelGrad(g, 20, 30, w - 40, 46, '#191c21', '#262b33', '#0e1013');
  roundRectPath(g, 20, 30, w - 40, 46, 5);
  g.fill();
  g.fillStyle = 'rgba(0,0,0,0.35)';
  roundRectPath(g, 26, 34, w - 52, 38, 3);
  g.fill();
  // metal top plate above the flange
  g.fillStyle = panelGrad(g, 24, 12, w - 48, 16, '#8b929c', '#c2c8d0', '#565d67');
  g.fillRect(24, 12, w - 48, 16);
  screwHead(g, 32, 20, 2.8, 0.5);
  screwHead(g, w - 32, 20, 2.8, 1.9);
  // support frame
  g.strokeStyle = '#2b313a';
  g.lineWidth = 8;
  g.strokeRect(14, 10, w - 28, h - 44);
  // hanging gold stages
  const stages = [
    { ww: w * 0.62, y: 100 }, { ww: w * 0.5, y: 160 },
    { ww: w * 0.4, y: 218 }, { ww: w * 0.28, y: 272 },
  ];
  g.strokeStyle = '#c9a24a';
  g.lineWidth = 2;
  for (let i = 0; i < stages.length; i++) {
    const s = stages[i];
    // support rods from previous stage (topmost hangs off the flange)
    const prev = i === 0 ? { ww: w - 72, y: 64 } : stages[i - 1];
    for (const k of [-0.3, 0, 0.3]) {
      g.beginPath();
      g.moveTo(cx + prev.ww * k, prev.y + 12);
      g.lineTo(cx + s.ww * k, s.y);
      g.stroke();
    }
    g.fillStyle = panelGrad(g, cx - s.ww / 2, s.y, s.ww, 13, '#c9a24a', '#e8c87e', '#7d6224');
    roundRectPath(g, cx - s.ww / 2, s.y, s.ww, 13, 4);
    g.fill();
  }
  // core can
  g.fillStyle = panelGrad(g, cx - 18, 294, 36, 44, '#aab1ba', '#d5dae0', '#565d67');
  roundRectPath(g, cx - 18, 294, 36, 44, 8);
  g.fill();
  // plain base plinth (no ports — they moved to the top flange)
  g.fillStyle = panelGrad(g, 26, h - 40, w - 52, 30, '#2b313a', '#454c58', '#181c22');
  roundRectPath(g, 26, h - 40, w - 52, 30, 5);
  g.fill();
  label(g, device, cx, h - 24, 6.5, 'center', true);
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
