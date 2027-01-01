import { MONO_CABLE_COLOR } from '../config/palette.js';
import { drawConnector } from './drawConnector.js';
import { remainingPorts } from '../engine/port.js';

/**
 * Skeuomorphic cable rendering.
 * Stroke stack order: (0) focus highlight when hovered/grabbed,
 * (1) contact shadow, (2) core, (3) top specular highlight,
 * (4) bottom occlusion, (5) connector housings at BOTH ends.
 */

/**
 * Catmull-Rom → cubic bezier smoothing over the particle chain.
 * @param {Array<{x:number, y:number}>} P
 * @returns {Path2D}
 */
export function cablePath(P) {
  const path = new Path2D();
  path.moveTo(P[0].x, P[0].y);
  for (let i = 0; i < P.length - 1; i++) {
    const p0 = P[i - 1] || P[i], p1 = P[i], p2 = P[i + 1], p3 = P[i + 2] || P[i + 1];
    const c1x = p1.x + (p2.x - p0.x) / 6, c1y = p1.y + (p2.y - p0.y) / 6;
    const c2x = p2.x - (p3.x - p1.x) / 6, c2y = p2.y - (p3.y - p1.y) / 6;
    path.bezierCurveTo(c1x, c1y, c2x, c2y, p2.x, p2.y);
  }
  return path;
}

/**
 * The 4-stroke skeuomorphic stack. LOD drops the costly passes when zoomed
 * far out: lod 0 = full, 1 = shadow+core, 2 = core only.
 * @param {CanvasRenderingContext2D} ctx world-transformed
 * @param {Path2D} path
 * @param {number} gauge
 * @param {string} color
 * @param {{lod?: number, highlight?: boolean}} [opts]
 */
export function strokeCableStack(ctx, path, gauge, color, { lod = 0, highlight = false } = {}) {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (highlight) {
    // focus outline: makes the hovered/held cable traceable through the mess
    ctx.strokeStyle = 'rgba(255,255,255,0.30)';
    ctx.lineWidth = gauge * 2.3;
    ctx.stroke(path);
  }

  if (lod < 2) {
    // 1. Two soft passes give the contact shadow a blur without filters.
    ctx.save();
    ctx.translate(0, gauge * 0.95);
    ctx.strokeStyle = 'rgba(0,0,0,0.12)';
    ctx.lineWidth = gauge * 2.6;
    ctx.stroke(path);
    ctx.strokeStyle = 'rgba(0,0,0,0.20)';
    ctx.lineWidth = gauge * 1.7;
    ctx.stroke(path);
    ctx.restore();
  }

  // 2. PVC core
  ctx.strokeStyle = color;
  ctx.lineWidth = gauge;
  ctx.stroke(path);

  if (lod < 1) {
    // 3. top specular line (light from top-left)
    ctx.save();
    ctx.translate(-gauge * 0.16, -gauge * 0.26);
    ctx.strokeStyle = 'rgba(255,255,255,0.30)';
    ctx.lineWidth = gauge * 0.36;
    ctx.stroke(path);
    ctx.restore();
    // 4. bottom cylindrical occlusion
    ctx.save();
    ctx.translate(gauge * 0.14, gauge * 0.26);
    ctx.strokeStyle = 'rgba(0,0,0,0.25)';
    ctx.lineWidth = gauge * 0.34;
    ctx.stroke(path);
    ctx.restore();
  }
}

/**
 * The labels for designated ports this cable still has to fill are printed on the
 * flag of a loose connector.
 * @param {import('../engine/cable.js').Cable} cable
 * @param {Map<string, import('../engine/port.js').Port>} portsById
 * @returns {string|null}
 */
function pendingTag(cable, portsById) {
  const labels = remainingPorts(cable, portsById).map((p) => p.label);
  return labels.length ? labels.join('·') : null;
}

/**
 * Full cable draw: stroke stack + connector housings at both ends.
 * @param {CanvasRenderingContext2D} ctx world-transformed
 * @param {import('../engine/cable.js').Cable} cable
 * @param {{
 *   portsById: Map<string, import('../engine/port.js').Port>,
 *   mono: boolean,
 *   zoom: number,
 *   thumbnail?: boolean,
 *   showTag?: boolean,
 *   readableTags?: boolean,
 *   hiddenTags?: Set<object>|null,
 *   grabbed?: boolean,
 *   hoverEnd?: 0|1|null,
 *   highlight?: boolean,
 * }} opts
 */
export function drawCable(ctx, cable, opts) {
  const path = cable.bakedPath || cablePath(cable.particles);
  // Keep each lead visible when a whole board is scaled to half a phone screen.
  const monoColor = opts.thumbnail ? '#a1afbe' : MONO_CABLE_COLOR;
  const color = opts.mono ? monoColor : cable.color;
  const gauge = opts.thumbnail ? Math.max(cable.gauge, 4 / opts.zoom) : cable.gauge;
  const lod = opts.thumbnail ? 0 : opts.zoom < 0.32 ? 2 : opts.zoom < 0.65 ? 1 : 0;
  strokeCableStack(ctx, path, gauge, color, { lod, highlight: !!opts.highlight });

  const P = cable.particles;
  for (let end = 0; end < 2; end++) {
    const rec = cable.ends[end];
    const isGrabbedEnd = cable.grabbedEnd === end && !!opts.grabbed;
    let x, y, angle, seated = false, locked = false;
    if (rec.seatedPortId) {
      const port = opts.portsById.get(rec.seatedPortId);
      x = port.x; y = port.y; angle = port.angle;
      seated = true;
      locked = port.correctCableId === cable.id;
    } else {
      const tip = end === 0 ? P[0] : P[P.length - 1];
      const prev = end === 0 ? (P[1] || tip) : (P[P.length - 2] || tip);
      x = tip.x; y = tip.y;
      angle = Math.atan2(prev.y - tip.y, prev.x - tip.x);
      if (!Number.isFinite(angle)) angle = Math.PI / 2;
    }
    // A tap selects a wrong plug without unplugging it. Show its destination
    // while selected so the blocking-port lesson can also be solved by tapping.
    const showWrongTag = opts.readableTags && seated && !locked && opts.hoverEnd === end;
    const showTag = opts.showTag && !opts.hiddenTags?.has(rec) && (showWrongTag
      || (!seated && (opts.readableTags || isGrabbedEnd || opts.zoom >= 0.45)));
    drawConnector(ctx, {
      type: cable.type,
      x, y, angle,
      color, mono: opts.mono,
      seated, locked,
      lifted: isGrabbedEnd,
      hover: opts.hoverEnd === end,
      tag: showTag ? pendingTag(cable, opts.portsById) : null,
      readableTag: opts.readableTags,
      zoom: opts.zoom,
    });
  }
}
