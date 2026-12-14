import { CONNECTORS } from '../config/connectors.js';
import { roundRectPath, panelGrad, withAlpha, glowDot, MONO_FONT } from './lighting.js';

/**
 * Socket rendering (Design Whitepaper §5.3 "포트/소켓"):
 * metal bezel → dark recess → metal contacts (brass/silver) → tiny label.
 * Static parts bake into the device sprite; dynamic overlays (hover outline,
 * snap glow, wrong-insert flash, color marker) render on the active layer.
 */

const CONTACT = { brass: '#c9a24a', silver: '#c7ccd2' };

/**
 * Static socket art, drawn into the device sprite.
 * @param {CanvasRenderingContext2D} ctx device-local coords
 * @param {import('../engine/port.js').Port} port
 * @param {number} ox port x relative to device
 * @param {number} oy port y relative to device
 * @param {{labels?: boolean}} [opts]
 */
export function drawPortBase(ctx, port, ox, oy, opts = {}) {
  const spec = CONNECTORS[port.type];
  const { w, h } = spec.port;
  const bx = ox - w / 2 - 3, by = oy - h / 2 - 3, bw = w + 6, bh = h + 6;

  // metal bezel
  ctx.fillStyle = panelGrad(ctx, bx, by, bw, bh, '#3a3f47', '#5b6270', '#1c2027');
  roundRectPath(ctx, bx, by, bw, bh, 2.5);
  ctx.fill();

  // recess
  ctx.fillStyle = '#0c0e11';
  openingPath(ctx, port.type, ox, oy, w, h);
  ctx.fill();
  // recess inner shading: dark top edge (light comes from top-left)
  ctx.save();
  openingPath(ctx, port.type, ox, oy, w, h);
  ctx.clip();
  ctx.fillStyle = 'rgba(0,0,0,0.8)';
  ctx.fillRect(ox - w / 2, oy - h / 2, w, 1.6);
  ctx.fillStyle = 'rgba(255,255,255,0.07)';
  ctx.fillRect(ox - w / 2, oy + h / 2 - 1.2, w, 1.2);
  drawContacts(ctx, port.type, ox, oy, w, h);
  ctx.restore();

  if (port.closed) {
    ctx.fillStyle = '#572327';
    ctx.strokeStyle = '#ff9b88';
    ctx.lineWidth = 1.4;
    roundRectPath(ctx, bx, by, bw, bh, 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    for (const side of [-1, 1]) {
      ctx.moveTo(ox - 5, oy + 5 * side);
      ctx.lineTo(ox + 5, oy - 5 * side);
    }
    ctx.stroke();
  } else if (port.partnerId) {
    ctx.strokeStyle = '#8addff';
    ctx.lineWidth = 1.6;
    roundRectPath(ctx, bx, by, bw, bh, 2);
    ctx.stroke();
  }

  // label under the socket
  if (opts.labels !== false && port.label) {
    ctx.fillStyle = 'rgba(231,235,240,0.5)';
    ctx.font = `500 6.5px ${MONO_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(port.label, ox, by + bh + 1.5);
  }
}

/** Type-specific opening silhouette. */
function openingPath(ctx, type, cx, cy, w, h) {
  const x = cx - w / 2, y = cy - h / 2;
  switch (type) {
    case 'hdmi': // trapezoid, narrower at the bottom
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + w, y);
      ctx.lineTo(x + w - 3, y + h);
      ctx.lineTo(x + 3, y + h);
      ctx.closePath();
      break;
    case 'displayport': // one clipped corner
      ctx.beginPath();
      ctx.moveTo(x + 4, y);
      ctx.lineTo(x + w, y);
      ctx.lineTo(x + w, y + h);
      ctx.lineTo(x, y + h);
      ctx.lineTo(x, y + 4);
      ctx.closePath();
      break;
    case 'usb_c':
      roundRectPath(ctx, x, y, w, h, h / 2);
      break;
    case 'rj45': // modular jack with bottom latch notch
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + w, y);
      ctx.lineTo(x + w, y + h - 3);
      ctx.lineTo(x + w * 0.72, y + h - 3);
      ctx.lineTo(x + w * 0.72, y + h);
      ctx.lineTo(x + w * 0.28, y + h);
      ctx.lineTo(x + w * 0.28, y + h - 3);
      ctx.lineTo(x, y + h - 3);
      ctx.closePath();
      break;
    case 'fiber_lc': // duplex: two square bores
      ctx.beginPath();
      ctx.rect(x, y, w * 0.44, h);
      ctx.rect(x + w * 0.56, y, w * 0.44, h);
      break;
    case 'power':
      roundRectPath(ctx, x, y, w, h, 2.5);
      break;
    default: // usb_a, sfp_dac
      roundRectPath(ctx, x, y, w, h, 1.5);
  }
}

/** Metal contacts inside the recess. */
function drawContacts(ctx, type, cx, cy, w, h) {
  const color = CONTACT[CONNECTORS[type].contact];
  ctx.fillStyle = color;
  switch (type) {
    case 'rj45': { // 8 pins along the top
      const n = 8, span = w * 0.62, x0 = cx - span / 2;
      for (let i = 0; i < n; i++) {
        ctx.fillRect(x0 + (i / (n - 1)) * span - 0.4, cy - h / 2 + 1.6, 0.9, 3);
      }
      break;
    }
    case 'power': { // three blade slots
      ctx.fillStyle = '#1c2027';
      ctx.fillRect(cx - w * 0.28 - 1.4, cy - 2.5, 2.8, 5);
      ctx.fillRect(cx + w * 0.28 - 1.4, cy - 2.5, 2.8, 5);
      ctx.fillRect(cx - 1.4, cy - 0.5, 2.8, 4);
      ctx.fillStyle = color;
      ctx.globalAlpha = 0.5;
      ctx.fillRect(cx - w * 0.28 - 0.7, cy - 1.8, 1.4, 3.4);
      ctx.fillRect(cx + w * 0.28 - 0.7, cy - 1.8, 1.4, 3.4);
      ctx.globalAlpha = 1;
      break;
    }
    case 'usb_a': // tongue
      ctx.fillStyle = '#2f5fb3';
      ctx.fillRect(cx - w * 0.36, cy - 1.6, w * 0.72, 3.2);
      ctx.fillStyle = color;
      ctx.fillRect(cx - w * 0.3, cy - 0.7, w * 0.6, 1.2);
      break;
    case 'fiber_lc': // ferrule dots
      ctx.beginPath();
      ctx.arc(cx - w * 0.28, cy, 1.6, 0, Math.PI * 2);
      ctx.arc(cx + w * 0.28, cy, 1.6, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'sfp_dac': // cage rails
      ctx.globalAlpha = 0.65;
      ctx.fillRect(cx - w / 2 + 1, cy - 1, w - 2, 0.9);
      ctx.fillRect(cx - w / 2 + 1, cy + 1.2, w - 2, 0.9);
      ctx.globalAlpha = 1;
      break;
    default: { // hdmi / dp / usb_c: contact strip
      ctx.globalAlpha = 0.8;
      ctx.fillRect(cx - w * 0.34, cy - 0.8, w * 0.68, 1.6);
      ctx.globalAlpha = 1;
    }
  }
}

/**
 * Dynamic overlays on the active layer (world coords).
 * @param {CanvasRenderingContext2D} ctx
 * @param {import('../engine/port.js').Port} port
 * @param {'hover'|'snap'|'flash'} kind
 * @param {number} now performance.now()
 */
export function drawPortOverlay(ctx, port, kind, now = 0) {
  const spec = CONNECTORS[port.type];
  const w = spec.port.w + 10, h = spec.port.h + 10;
  const x = port.x - w / 2, y = port.y - h / 2;
  if (kind === 'hover') {
    ctx.strokeStyle = withAlpha('#e6a13c', 0.85);
    ctx.lineWidth = 1.6;
    roundRectPath(ctx, x, y, w, h, 3);
    ctx.stroke();
  } else if (kind === 'snap') {
    const pulse = 0.75 + 0.25 * Math.sin(now * 0.012);
    glowDot(ctx, port.x, port.y, Math.max(w, h) * 1.5, '#e6a13c', 0.4 * pulse);
    ctx.strokeStyle = withAlpha('#e6a13c', 0.95);
    ctx.lineWidth = 2.2;
    roundRectPath(ctx, x - 2, y - 2, w + 4, h + 4, 4);
    ctx.stroke();
  } else if (kind === 'flash') {
    const left = Math.max(0, port.flashUntil - now) / 450;
    glowDot(ctx, port.x, port.y, Math.max(w, h) * 1.6, '#e5484d', 0.5 * left);
    ctx.strokeStyle = withAlpha('#e5484d', 0.9 * left);
    ctx.lineWidth = 2;
    roundRectPath(ctx, x - 1, y - 1, w + 2, h + 2, 3);
    ctx.stroke();
  }
}

/**
 * Color-mode assist: a small color chip above each correct destination port
 * matching its cable color (Technical Whitepaper §7.3). Color is a guide, and
 * the solution is always the designated port.
 * @param {CanvasRenderingContext2D} ctx
 * @param {import('../engine/port.js').Port} port
 * @param {string} color
 */
export function drawPortMarker(ctx, port, color) {
  const spec = CONNECTORS[port.type];
  const w = Math.min(spec.port.w, 12);
  roundRectPath(ctx, port.x - w / 2, port.y - spec.port.h / 2 - 7.5, w, 3.4, 1.4);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.45)';
  ctx.lineWidth = 0.7;
  ctx.stroke();
}
