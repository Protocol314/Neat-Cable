import { CONNECTORS } from '../config/connectors.js';
import { MONO_CABLE_COLOR } from '../config/palette.js';
import { roundRectPath, panelGrad, withAlpha, shade, MONO_FONT } from './lighting.js';

/**
 * Connector housings.
 * Local coords: plug nose at the origin pointing up (-y); the body extends
 * +y and the cable exits at the bottom. `angle` is the world direction the
 * cable leaves the housing (PI/2 = hanging straight down).
 *
 * Housings are cached as sprites keyed by (type, color, seated, locked,
 * lifted). Gradient construction per connector per frame was a major
 * frame-time cost on dense tiers. drawConnector just blits + rotates.
 */

const SPRITE_SCALE = 3; // crisp up to maximum zoom

/** @type {Map<string, {canvas: HTMLCanvasElement, ox: number, oy: number, w: number, h: number}>} */
const housingCache = new Map();

function housingSprite(type, color, seated, locked, lifted) {
  const key = `${type}|${color}|${seated ? 1 : 0}|${locked ? 1 : 0}|${lifted ? 1 : 0}`;
  let s = housingCache.get(key);
  if (s) return s;

  const spec = CONNECTORS[type];
  const { w, h } = spec.housing;
  const ox = w * 1.7;                 // left/right margin covers the shadow
  const oy = 8;                        // above-nose margin (latch tabs)
  const spriteW = ox * 2;
  const spriteH = oy + h + w * 1.2 + 6;

  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(spriteW * SPRITE_SCALE);
  canvas.height = Math.ceil(spriteH * SPRITE_SCALE);
  const g = canvas.getContext('2d');
  g.scale(SPRITE_SCALE, SPRITE_SCALE);
  g.translate(ox, oy);

  // contact shadow grows when the connector is lifted
  const shR = lifted ? w * 1.5 : w * 0.95;
  const sh = g.createRadialGradient(1.5, h * 0.65, 0, 1.5, h * 0.65, shR);
  sh.addColorStop(0, `rgba(0,0,0,${lifted ? 0.4 : 0.3})`);
  sh.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = sh;
  g.beginPath();
  g.ellipse(1.5, h * 0.65, shR, shR * 0.7, 0, 0, Math.PI * 2);
  g.fill();

  paintHousing(g, type, color, spec, w, h);

  if (locked) {
    g.fillStyle = '#3ecf8e';
    g.beginPath();
    g.arc(w * 0.32, h * 0.62, 1.6, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = 'rgba(62,207,142,0.35)';
    g.beginPath();
    g.arc(w * 0.32, h * 0.62, 3.2, 0, Math.PI * 2);
    g.fill();
  }

  s = { canvas, ox, oy, w: spriteW, h: spriteH };
  housingCache.set(key, s);
  return s;
}

/**
 * @param {CanvasRenderingContext2D} ctx world-transformed
 * @param {{
 *   type: import('../config/connectors.js').ConnectorType,
 *   x: number, y: number, angle?: number,
 *   color: string, mono?: boolean,
 *   seated?: boolean, locked?: boolean, lifted?: boolean, hover?: boolean,
 *   tag?: string|null, zoom?: number, readableTag?: boolean,
 * }} o
 */
export function drawConnector(ctx, o) {
  const spec = CONNECTORS[o.type];
  const angle = o.angle ?? Math.PI / 2;
  const scale = o.lifted ? 1.12 : o.hover ? 1.04 : 1;
  const color = o.mono ? MONO_CABLE_COLOR : o.color;
  const s = housingSprite(o.type, color, !!o.seated, !!o.locked, !!o.lifted);

  ctx.save();
  ctx.translate(o.x, o.y);
  ctx.rotate(angle - Math.PI / 2);
  ctx.scale(scale, scale);
  // seated → pressed into the socket; free → nose flush with the tip
  ctx.translate(0, o.seated ? spec.inset : 1);
  ctx.drawImage(s.canvas, -s.ox, -s.oy, s.w, s.h);
  ctx.restore();

  if (o.tag) drawTag(ctx, o);
}

function paintHousing(ctx, type, cableColor, spec, w, h) {
  const shellColor = spec.shell === 'boot' ? cableColor : spec.shell;
  const x = -w / 2;

  switch (type) {
    case 'rj45': {
      // clear/tinted boot + latch tab
      ctx.fillStyle = panelGrad(ctx, x, 0, w, h, shade0(shellColor, 1), shade0(shellColor, 1.5), shade0(shellColor, 0.55));
      roundRectPath(ctx, x, -1, w, h * 0.62, 1.5);
      ctx.fill();
      ctx.fillStyle = withAlpha('#dfe4ea', 0.75);
      ctx.fillRect(x + w * 0.3, -3.5, w * 0.4, 3.5);
      ctx.fillStyle = shade0(cableColor, 0.85);
      roundRectPath(ctx, x + w * 0.16, h * 0.55, w * 0.68, h * 0.45, 2);
      ctx.fill();
      break;
    }
    case 'usb_c': {
      metalShell(ctx, x, w, h * 0.5, shellColor, h * 0.24);
      plasticBody(ctx, x + w * 0.08, w * 0.84, h, cableColor);
      break;
    }
    case 'usb_a': {
      metalShell(ctx, x, w, h * 0.45, shellColor, 1.5);
      plasticBody(ctx, x + w * 0.05, w * 0.9, h, cableColor);
      break;
    }
    case 'hdmi':
    case 'displayport': {
      ctx.fillStyle = panelGrad(ctx, x, 0, w, h * 0.4, '#8b929c', '#c2c8d0', '#565d67');
      ctx.beginPath();
      if (type === 'hdmi') {
        ctx.moveTo(x + 2.5, -1);
        ctx.lineTo(x + w - 2.5, -1);
        ctx.lineTo(x + w, h * 0.4);
        ctx.lineTo(x, h * 0.4);
      } else {
        ctx.moveTo(x + 4, -1);
        ctx.lineTo(x + w, -1);
        ctx.lineTo(x + w, h * 0.4);
        ctx.lineTo(x, h * 0.4);
        ctx.lineTo(x, 3);
      }
      ctx.closePath();
      ctx.fill();
      plasticBody(ctx, x + w * 0.06, w * 0.88, h, cableColor);
      break;
    }
    case 'power': {
      ctx.fillStyle = panelGrad(ctx, x, 0, w, h, '#2a2e35', '#454b54', '#15181d');
      roundRectPath(ctx, x, -1, w, h, 3);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.09)';
      ctx.fillRect(x + 1.5, 0, w - 3, 1.6);
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      for (let i = 0; i < 3; i++) ctx.fillRect(x + 3, h * 0.45 + i * 3.2, w - 6, 1.4);
      break;
    }
    case 'fiber_lc': {
      const half = w / 2;
      for (const off of [-half / 2 - 0.6, half / 2 + 0.6]) {
        ctx.fillStyle = panelGrad(ctx, off - half * 0.4, 0, half * 0.8, h * 0.7, shellColor, shade0(shellColor, 1.45), shade0(shellColor, 0.55));
        roundRectPath(ctx, off - half * 0.4, -1, half * 0.8, h * 0.7, 1.2);
        ctx.fill();
      }
      ctx.fillStyle = shade0(shellColor, 0.8);
      ctx.fillRect(x + w * 0.2, h * 0.32, w * 0.6, h * 0.22);
      plasticBody(ctx, x + w * 0.28, w * 0.44, h * 1.05, cableColor);
      break;
    }
    case 'sfp_dac': {
      metalShell(ctx, x, w, h * 0.55, shellColor, 1.5);
      ctx.strokeStyle = shade0(cableColor, 1.1);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, h * 0.62, w * 0.32, 0, Math.PI, false);
      ctx.stroke();
      plasticBody(ctx, x + w * 0.14, w * 0.72, h, '#3a3f47');
      break;
    }
  }

  // shared top-left specular on the whole housing
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fillRect(x + 1, 0, 1.4, h * 0.55);
}

/** Rounded metal nose shell. */
function metalShell(ctx, x, w, h, color, r) {
  ctx.fillStyle = panelGrad(ctx, x, 0, w, h, color, shade0(color, 1.4), shade0(color, 0.55));
  roundRectPath(ctx, x, -1, w, h, r);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.4)';
  ctx.lineWidth = 0.7;
  ctx.stroke();
}

/** Molded strain-relief body between shell and cable. */
function plasticBody(ctx, x, w, h, color) {
  ctx.fillStyle = panelGrad(ctx, x, 0, w, h, shade0(color, 0.95), shade0(color, 1.3), shade0(color, 0.6));
  roundRectPath(ctx, x, h * 0.34, w, h * 0.66, 2);
  ctx.fill();
}

/** shade() but tolerant of rgb() strings coming back from itself. */
function shade0(color, f) {
  return color.startsWith('#') ? shade(color, f) : color;
}

/** Position the destination flag along the same axis as its connector. */
export function connectorTagGeometry(o) {
  const angle = o.angle ?? Math.PI / 2;
  const zoom = o.zoom ?? 1;
  const k = o.readableTag ? Math.max(1, 12 / (8.5 * zoom)) : 1;
  const dist = CONNECTORS[o.type].housing.h + 13 * k;
  return {
    tx: o.x + Math.cos(angle) * dist,
    ty: o.y + Math.sin(angle) * dist,
    w: (o.tag.length * 6.2 + 9) * k,
    h: 13 * k,
    k,
  };
}

/** Destination tag flag: the pending port label(s) riding near the connector. */
function drawTag(ctx, o) {
  const { tx, ty, w, h, k } = connectorTagGeometry(o);
  roundRectPath(ctx, tx - w / 2, ty - h / 2, w, h, 3 * k);
  ctx.fillStyle = 'rgba(13,15,18,0.9)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(230,161,60,0.65)';
  ctx.lineWidth = k;
  ctx.stroke();
  ctx.fillStyle = '#e6a13c';
  ctx.font = `600 ${8.5 * k}px ${MONO_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(o.tag, tx, ty + 0.5 * k);
}
