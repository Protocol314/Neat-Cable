import { drawRoom, drawVignette } from './drawRoom.js';
import { drawDeviceEffects } from './deviceEffects.js';
import { boardBounds } from '../engine/camera.js';
import { drawDevices, invalidateDeviceSprites } from './drawDevice.js';
import { drawCable } from './drawCable.js';
import { drawPortOverlay, drawPortMarker } from './drawPort.js';
import { glowDot, MONO_FONT } from './lighting.js';

/**
 * Layered-canvas orchestration:
 *   scene: room and device sprites redrawn only on camera change
 *   effects: equipment activity behind all cables, capped at 24 fps
 *   static: baked paths for sleeping or dormant cables redrawn on camera
 *            change or sleep/wake transitions
 *   active: awake cables, port overlays, link-status LEDs, snap glow, and label
 *            readout drawn every frame
 * DPR is clamped to 2. View culling uses cable bboxes and device rects.
 *
 * Visibility aids (dense-scene gameplay):
 *   - link LEDs: green = both ends correct, white = one end seated,
 *     blinking red = wrong cable
 *   - the hovered/held cable renders with a bright focus outline
 *   - hover/grab outlines the cable's remaining designated port(s)
 *   - the snap candidate shows a zoomed label readout above the glow ring
 */

/**
 * @param {{
 *   mount: HTMLElement,
 *   game: any,
 *   camera: ReturnType<import('../engine/camera.js').createCamera>,
 *   getInput: () => {grabbed: {cable: any, end: 0|1}|null, selected: {cable: any, end: 0|1}|null, hover: {cable: any, end: 0|1}|null, snapPort: any},
 *   getMono: () => boolean,
 *   lesson?: 'connect'|'match-labels'|'free-port'|null,
 *   courseGroup?: 'maker'|'rack'|'research',
 *   compactView?: MediaQueryList,
 *   settings: {labels: boolean, tags: boolean},
 * }} opts
 */
export function createRenderer({ mount, game, camera, getInput, getMono, lesson = null, courseGroup, compactView, settings }) {
  const level = game.level;
  const readableTags = lesson === 'match-labels' || lesson === 'free-port';
  const showTag = readableTags || settings.tags;
  const lessonPorts = readableTags ? level.cables.map((cable) => level.portsById.get(cable.portBId)) : [];
  invalidateDeviceSprites();

  /** @type {Record<string, {canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D}>} */
  const layers = {};
  for (const name of ['scene', 'effects', 'static', 'active']) {
    const canvas = document.createElement('canvas');
    canvas.className = `layer layer--${name}`;
    mount.appendChild(canvas);
    layers[name] = { canvas, ctx: canvas.getContext('2d') };
  }

  let camRev = -1;
  let sceneDirty = true;
  let staticDirty = true;
  let lastMono = null;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let effectsRevision = -1, lastEffectsAt = 0, wasAnimated = false;
  let effectsScale = 1, effectsMoving = false;

  // ---- adaptive quality (Insane/What The on weak devices) --------------------
  // Watches a frame-time EMA and steps down: full → reduced DPR → no glow FX.
  // Steps back up with hysteresis so it never oscillates.
  let dprCap = 2;
  let lowFx = false;
  let frameEma = 16;
  let lastFrameAt = 0;
  let qualityCooldown = 0;

  function updateQuality(now) {
    if (lastFrameAt) {
      const dt = Math.min(100, now - lastFrameAt);
      frameEma = frameEma * 0.94 + dt * 0.06;
    }
    lastFrameAt = now;
    if (qualityCooldown > 0) { qualityCooldown--; return; }
    if (frameEma > 25) {
      if (dprCap > 1.25) {
        dprCap = 1.25;
        resize();
      } else if (!lowFx) {
        lowFx = true;
        staticDirty = true;
      }
      qualityCooldown = 240; // ~4s before the next step
    } else if (frameEma < 13) {
      if (lowFx) {
        lowFx = false;
        staticDirty = true;
      } else if (dprCap < 2) {
        dprCap = 2;
        resize();
      } else {
        return;
      }
      qualityCooldown = 600; // be slow to re-upgrade
    }
  }

  function resize() {
    const w = mount.clientWidth || 1, h = mount.clientHeight || 1;
    const dpr = Math.min(window.devicePixelRatio || 1, dprCap);
    // Cap the additional transparent instrument layer at about 2 megapixels.
    effectsScale = Math.min(dpr, Math.sqrt(2e6 / (w * h)));
    for (const l of Object.values(layers)) {
      const scale = l === layers.effects ? effectsScale : dpr;
      l.canvas.width = Math.round(w * scale);
      l.canvas.height = Math.round(h * scale);
    }
    camera.setViewport(w, h, dpr);
    sceneDirty = staticDirty = true;
  }

  function clearLayer(l) {
    l.ctx.setTransform(1, 0, 0, 1, 0, 0);
    l.ctx.clearRect(0, 0, l.canvas.width, l.canvas.height);
  }

  function inView(b, view) {
    return b && b.x < view.x + view.w && b.x + b.w > view.x
      && b.y < view.y + view.h && b.y + b.h > view.y;
  }

  function portInView(p, view) {
    return p.x >= view.x - 24 && p.x <= view.x + view.w + 24
      && p.y >= view.y - 24 && p.y <= view.y + view.h + 24;
  }

  /**
   * @param {number} now
   */
  let lastHiddenTags = null;
  function render(now, hiddenTags = null, targets = []) {
    updateQuality(now);
    if (hiddenTags !== lastHiddenTags) { lastHiddenTags = hiddenTags; staticDirty = true; }
    const mono = getMono();
    if (mono !== lastMono) { lastMono = mono; staticDirty = true; }
    if (camera.rev !== camRev) { camRev = camera.rev; sceneDirty = true; staticDirty = true; }

    const view = camera.visibleRect();
    const input = getInput();
    const focused = input.grabbed || input.selected;
    const touchTargets = compactView?.matches && input.selected;
    const zoom = camera.zoom;
    const portsById = level.portsById;
    const compact = compactView?.matches;
    const benchTags = readableTags || courseGroup === 'maker' || (compact && courseGroup === 'desk');
    const readouts = compact ? [] : null;

    const animate = !lowFx && !reducedMotion.matches;
    const repaintEffects = sceneDirty || effectsRevision !== game.equipment.revision || animate !== wasAnimated
      || (effectsMoving && now - lastEffectsAt >= 1000 / 24);

    // ---- scene layer (cached) ----------------------------------------------
    if (sceneDirty) {
      const l = layers.scene;
      clearLayer(l);
      camera.applyTo(l.ctx);
      drawRoom(l.ctx, view, level);
      drawDevices(l.ctx, level.devices, view, { labels: settings.labels });
      l.ctx.setTransform(camera.dpr, 0, 0, camera.dpr, 0, 0);
      drawVignette(l.ctx, camera.vw, camera.vh);
      sceneDirty = false;
    }

    if (repaintEffects) {
      const l = layers.effects;
      clearLayer(l);
      camera.applyTo(l.ctx, effectsScale);
      effectsMoving = drawDeviceEffects(l.ctx, game.equipment, view, zoom, { now, animate, lowFx });
      lastEffectsAt = now;
      effectsRevision = game.equipment.revision;
      wasAnimated = animate;
    }

    // ---- static cable layer (cached) ----------------------------------------
    if (staticDirty) {
      const l = layers.static;
      clearLayer(l);
      camera.applyTo(l.ctx);
      // Color-mode assist markers only change when port occupancy changes,
      // which already marks this layer dirty.
      if (!game.won && !mono && lesson !== 'match-labels' && zoom >= 0.35) {
        for (const p of level.ports) {
          if (!p.correctCableId) continue;
          if (!portInView(p, view)) continue;
          const cable = game.cablesById.get(p.correctCableId);
          if (!cable) continue;
          drawPortMarker(l.ctx, p, cable.color);
        }
      }
      for (const c of level.cables) {
        if (!c.dormant) continue;
        if (!inView(c.bbox, view)) continue;
        drawCable(l.ctx, c, { portsById, mono, zoom, showTag, hiddenTags, readableTags: benchTags });
      }
      staticDirty = false;
    }

    // ---- active layer (every frame) ------------------------------------------
    const l = layers.active;
    clearLayer(l);
    camera.applyTo(l.ctx);
    const ctx = l.ctx;

    // Complete links are lit on the equipment layer, below the plug housings.
    drawSeatFeedback(ctx, now, view, zoom, animate);

    // wrong-insert red flashes
    for (const p of level.ports) {
      if (p.flashUntil > now) drawPortOverlay(ctx, p, 'flash', now);
    }

    // First Boot keeps the destination visible before the player grabs a cable.
    const markedCable = input.selected || input.hover;
    const guidedCable = (input.grabbed || markedCable)?.cable || (lesson === 'connect' ? level.cables[0] : null);
    if (focused && !game.won) {
      // Keep the destination equipment legible even when the world is zoomed out.
      ctx.lineWidth = 1.5 / zoom;
      ctx.strokeStyle = 'rgba(255, 211, 137, 0.8)';
      for (const device of level.devices) {
        if (!targets.some((port) => port.deviceId === device.id)) continue;
        ctx.strokeRect(device.x, device.y, device.w, device.h);
      }
      for (const port of targets) {
        if (port === input.snapPort) continue;
        drawPortOverlay(ctx, port, 'hover', now);
        if (!touchTargets && !input.snapPort) queueReadout(ctx, port, zoom, readouts);
      }
    } else if (readableTags && !game.won) {
      for (const target of lessonPorts) {
        if (target === input.snapPort || !portInView(target, view)) continue;
        const blocked = target.occupiedBy && target.occupiedBy !== target.correctCableId;
        queueReadout(ctx, target, zoom, readouts, blocked ? '#ff858b' : '#e6a13c');
      }
    } else if (guidedCable && !game.won) {
      for (const target of game.remainingTargets(guidedCable)) {
        if (target === input.snapPort) continue;
        drawPortOverlay(ctx, target, 'hover', now);
        if ((lesson === 'connect' || courseGroup) && !input.snapPort) queueReadout(ctx, target, zoom, readouts);
      }
    }
    // snap candidate glow ring + zoomed label readout
    if (input.snapPort) {
      drawPortOverlay(ctx, input.snapPort, 'snap', now);
      queueReadout(ctx, input.snapPort, zoom, readouts);
    }

    // Draw the grabbed cable last so it sits above the other awake cables.
    const many = level.cables.length > 40;
    let grabbedCable = null;
    for (const c of level.cables) {
      if (c.dormant) continue;
      if (input.grabbed && c === input.grabbed.cable) { grabbedCable = c; continue; }
      if (many && c.bbox && !inView(c.bbox, view)) continue;
      const hovered = markedCable?.cable === c;
      const dimmed = focused && focused.cable !== c;
      ctx.globalAlpha = dimmed ? 0.2 : 1;
      drawCable(ctx, c, {
        portsById, mono, zoom,
        showTag: showTag && !dimmed && !touchTargets, hiddenTags, readableTags: benchTags || (!!courseGroup && hovered),
        hoverEnd: hovered ? markedCable.end : null,
        highlight: !!hovered,
      });
    }
    ctx.globalAlpha = 1;
    // A selected or hovered dormant cable lives on the static layer. Repaint it here
    // with the focus outline so tracing works at level start too
    if (markedCable?.cable.dormant) {
      drawCable(ctx, markedCable.cable, {
        portsById, mono, zoom,
        showTag: showTag && !touchTargets, hiddenTags, readableTags: benchTags || !!courseGroup,
        hoverEnd: markedCable.end,
        highlight: true,
      });
    }
    if (grabbedCable) {
      drawCable(ctx, grabbedCable, {
        portsById, mono, zoom,
        showTag, hiddenTags, readableTags: benchTags || !!courseGroup,
        grabbed: true,
        highlight: true,
      });
    }

    if (readouts?.length) {
      const placed = [];
      for (const [port, color] of readouts) drawSnapReadout(ctx, port, zoom, color, placed);
    }
  }

  /** A half-connected cable is seated but has no signal yet. */
  function drawSeatFeedback(ctx, now, view, zoom, animate) {
    const r = Math.max(1.6, Math.min(3.2, 2.6 / Math.max(zoom, 0.4)));
    for (const p of level.ports) {
      if (!p.occupiedBy) continue;
      if (!portInView(p, view)) continue;
      const correct = p.correctCableId === p.occupiedBy;
      const x = p.x + 9, y = p.y - 9;
      if (correct) {
        if (game.equipment.linked.has(p.occupiedBy)) continue;
        ctx.fillStyle = '#bec9d2';
      } else {
        if (animate && (now / 320) % 1 >= 0.55) continue;
        ctx.fillStyle = '#e5484d';
        if (!lowFx) glowDot(ctx, x, y, r * 3, '#e5484d', 0.5);
      }
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /**
   * Constant-screen-size label readout next to the snap candidate.
   * Drawn on the side OPPOSITE the socket's exit direction so it never
   * fights the connector tag (e.g. quantum top-flange ports exit upward
   * → the readout goes below).
   */
  function queueReadout(ctx, port, zoom, readouts, color = '#e6a13c') {
    if (readouts) readouts.push([port, color]);
    else drawSnapReadout(ctx, port, zoom, color);
  }

  function drawSnapReadout(ctx, port, zoom, color, placed) {
    if (!port.label) return;
    const size = 13 / zoom;
    const exitsUp = Math.sin(port.angle) < 0;
    ctx.font = `700 ${size}px ${MONO_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = exitsUp ? 'top' : 'bottom';
    let x = port.x;
    let y = port.y + (exitsUp ? 16 : -16) / zoom;
    if (placed) {
      const screen = camera.worldToScreen(port.x, port.y);
      if (screen.x < 0 || screen.x > camera.vw || screen.y < 0 || screen.y > camera.vh) return;
      const halfW = ctx.measureText(port.label).width * zoom / 2 + 5;
      const labelX = Math.min(camera.vw - halfW, Math.max(halfW, screen.x));
      const side = exitsUp ? 1 : -1;
      const candidates = [20 * side, -20 * side, 39 * side, -39 * side]
        .map((dy) => Math.max(106, Math.min(camera.vh - 30, screen.y + dy)));
      const labelY = candidates.find((yy) => placed.every((other) => (
        Math.abs(labelX - other.x) >= halfW + other.halfW || Math.abs(yy - other.y) >= 17
      )));
      if (labelY === undefined) return;
      placed.push({ x: labelX, y: labelY, halfW });
      ({ x, y } = camera.screenToWorld(labelX, labelY));
      ctx.textBaseline = 'middle';
      if (Math.abs(labelX - screen.x) > 4 || Math.abs(labelY - screen.y) > 24) {
        ctx.strokeStyle = color;
        ctx.lineWidth = 1 / zoom;
        ctx.beginPath();
        ctx.moveTo(port.x, port.y);
        ctx.lineTo(x, y + Math.sign(port.y - y) * 7 / zoom);
        ctx.stroke();
      }
    }
    ctx.lineWidth = 3.5 / zoom;
    ctx.strokeStyle = 'rgba(11,13,16,0.9)';
    ctx.strokeText(port.label, x, y);
    ctx.fillStyle = color;
    ctx.fillText(port.label, x, y);
  }

  /**
   * Draw to an independent context, including after the play layers are removed.
   * @param {CanvasRenderingContext2D} ctx2
   * @param {number} W @param {number} H
   * @param {{focused?: boolean, monochrome?: boolean}} [options]
   */
  function renderFullTo(ctx2, W, H, { focused = false, monochrome = getMono() } = {}) {
    const { world } = level;
    const view = focused ? resultView(game, W / H) : { x: 0, y: 0, w: world.w, h: world.h };
    const k = Math.min(W / view.w, H / view.h);
    const ox = (W - view.w * k) / 2 - view.x * k;
    const oy = (H - view.h * k) / 2 - view.y * k;
    ctx2.save();
    ctx2.setTransform(1, 0, 0, 1, 0, 0);
    ctx2.fillStyle = '#0b0d10';
    ctx2.fillRect(0, 0, W, H);
    ctx2.setTransform(k, 0, 0, k, ox, oy);
    drawRoom(ctx2, view, level);
    drawDevices(ctx2, level.devices, view, { labels: settings.labels });
    drawDeviceEffects(ctx2, game.equipment, view, k);
    for (const c of level.cables) {
      if (focused && c.dormant && !inView(c.bbox, view)) continue;
      if (view.subjectIds) {
        const { portAId, portBId } = c;
        const linksSubject = view.subjectIds.has(level.portsById.get(portAId).deviceId)
          || view.subjectIds.has(level.portsById.get(portBId).deviceId);
        ctx2.globalAlpha = linksSubject ? 1 : 0.26;
      }
      drawCable(ctx2, c, { portsById: level.portsById, mono: monochrome, zoom: k, showTag: false });
    }
    ctx2.globalAlpha = 1;
    ctx2.setTransform(1, 0, 0, 1, 0, 0);
    drawVignette(ctx2, W, H);
    ctx2.restore();
  }

  function dispose() {
    for (const l of Object.values(layers)) l.canvas.remove();
  }

  resize();

  return {
    render,
    resize,
    renderFullTo,
    dispose,
    markStatic() { staticDirty = true; },
    markScene() { sceneDirty = true; },
    get animateEquipment() { return !lowFx && !reducedMotion.matches; },
    frameCompletion() {
      camera.fitRegion(boardBounds(game, { includeCurves: true }), {
        left: 16, right: 16, top: 16, bottom: 102, maxZoom: 2,
      });
    },
    get activeCanvas() { return layers.active.canvas; },
  };
}

const RESULT_SUBJECTS = ['quantum', 'microscope', 'rack_frame', 'pi_cluster', 'mac_mini'];

/** Fit the connected devices, with a closer equipment view for wide stages. */
function resultView(game, aspect) {
  const { world } = game.level;
  const { subjects, racks } = game.equipment;
  const bounds = boardBounds(game, { includeCurves: true });
  let left = bounds.x, right = left + bounds.w;
  let top = bounds.y, bottom = top + bounds.h;
  let subjectIds;
  if (subjects.length > 2 && right - left > (bottom - top) * aspect * 1.35) {
    const kind = RESULT_SUBJECTS.find((name) => subjects.some((device) => device.kind === name));
    const subject = kind ? subjects.find((device) => device.kind === kind) : subjects[0];
    ({ x: left, y: top } = subject);
    right = left + subject.w;
    bottom = top + subject.h;
    const rack = racks.find(({ device }) => device === subject);
    subjectIds = new Set(rack ? rack.modules.map(({ device }) => device.id) : [subject.id]);
  }

  const h = Math.max(bottom - top + 96, (right - left + 96) / aspect);
  const w = h * aspect;
  // Bias the framing slightly toward the cable curves below the device.
  const x = Math.max(0, Math.min(world.w - w, (left + right - w) / 2));
  const y = Math.max(0, Math.min(world.h - h, (top + bottom - h) / 2 + 12));
  return { x: w <= world.w ? x : (world.w - w) / 2, y: h <= world.h ? y : (world.h - h) / 2, w, h, subjectIds };
}
