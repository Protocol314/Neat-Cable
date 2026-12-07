import { drawRoom, drawVignette } from './drawRoom.js';
import { drawDevices, invalidateDeviceSprites } from './drawDevice.js';
import { drawCable } from './drawCable.js';
import { drawPortOverlay, drawPortMarker } from './drawPort.js';
import { glowDot, MONO_FONT } from './lighting.js';

/**
 * Layered-canvas orchestration:
 *   scene: room and device sprites redrawn only on camera change
 *   static: baked paths for sleeping or dormant cables redrawn on camera
 *            change or sleep/wake transitions
 *   active: awake cables, port overlays, link-status LEDs, snap glow, and label
 *            readout drawn every frame
 * DPR is clamped to 2. View culling uses cable bboxes and device rects.
 *
 * Visibility aids (dense-scene gameplay):
 *   - link LEDs on every occupied designated port: green = correct cable,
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
  for (const name of ['scene', 'static', 'active']) {
    const canvas = document.createElement('canvas');
    canvas.className = `layer layer--${name}`;
    mount.appendChild(canvas);
    layers[name] = { canvas, ctx: canvas.getContext('2d') };
  }

  let camRev = -1;
  let sceneDirty = true;
  let staticDirty = true;
  let brightness = 0;
  let lastMono = null;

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
    for (const l of Object.values(layers)) {
      l.canvas.width = Math.round(w * dpr);
      l.canvas.height = Math.round(h * dpr);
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
  function render(now, hiddenTags = null) {
    updateQuality(now);
    if (hiddenTags !== lastHiddenTags) { lastHiddenTags = hiddenTags; staticDirty = true; }
    const mono = getMono();
    if (mono !== lastMono) { lastMono = mono; staticDirty = true; }
    if (camera.rev !== camRev) { camRev = camera.rev; sceneDirty = true; staticDirty = true; }

    const view = camera.visibleRect();
    const input = getInput();
    const zoom = camera.zoom;
    const portsById = level.portsById;
    const compact = compactView?.matches;
    const benchTags = readableTags || courseGroup === 'maker' || (compact && courseGroup === 'desk');
    const readouts = compact ? [] : null;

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

    // ---- static cable layer (cached) ----------------------------------------
    if (staticDirty) {
      const l = layers.static;
      clearLayer(l);
      camera.applyTo(l.ctx);
      // Color-mode assist markers only change when port occupancy changes,
      // which already marks this layer dirty.
      if (!mono && lesson !== 'match-labels' && zoom >= 0.35) {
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

    // link-status LEDs: green = correct cable seated, blinking red = wrong
    drawLinkLeds(ctx, now, view, zoom);

    // wrong-insert red flashes
    for (const p of level.ports) {
      if (p.flashUntil > now) drawPortOverlay(ctx, p, 'flash', now);
    }

    // First Boot keeps the destination visible before the player grabs a cable.
    const markedCable = input.selected || input.hover;
    const guidedCable = (input.grabbed || markedCable)?.cable || (lesson === 'connect' ? level.cables[0] : null);
    if (readableTags && !game.won) {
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
      drawCable(ctx, c, {
        portsById, mono, zoom,
        showTag, hiddenTags, readableTags: benchTags || (!!courseGroup && hovered),
        hoverEnd: hovered ? markedCable.end : null,
        highlight: !!hovered,
      });
    }
    // A selected or hovered dormant cable lives on the static layer. Repaint it here
    // with the focus outline so tracing works at level start too
    if (markedCable?.cable.dormant) {
      drawCable(ctx, markedCable.cable, {
        portsById, mono, zoom,
        showTag, hiddenTags, readableTags: benchTags || !!courseGroup,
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

    drawLeds(ctx, now, view, zoom);
    if (readouts?.length) {
      const placed = [];
      for (const [port, color] of readouts) drawSnapReadout(ctx, port, zoom, color, placed);
    }

    // win brightening
    if (brightness > 0) {
      ctx.setTransform(camera.dpr, 0, 0, camera.dpr, 0, 0);
      ctx.fillStyle = `rgba(255,241,214,${0.07 * brightness})`;
      ctx.fillRect(0, 0, camera.vw, camera.vh);
    }
  }

  /** Connection status dot at the corner of every occupied socket. */
  function drawLinkLeds(ctx, now, view, zoom) {
    const r = Math.max(1.6, Math.min(3.2, 2.6 / Math.max(zoom, 0.4)));
    const glows = !lowFx && zoom > 0.5;
    for (const p of level.ports) {
      if (!p.occupiedBy) continue;
      if (!portInView(p, view)) continue;
      const correct = p.correctCableId === p.occupiedBy;
      const x = p.x + 9, y = p.y - 9;
      if (correct) {
        ctx.fillStyle = '#3ecf8e';
        if (glows) glowDot(ctx, x, y, r * 2.4, '#3ecf8e', 0.35);
      } else {
        // wrong link: hard blink so misplugs read at a glance
        const on = ((now / 320) % 1) < 0.55;
        if (!on) continue;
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

  function drawLeds(ctx, now, view, zoom) {
    if (zoom < 0.25) return;
    for (const d of level.devices) {
      if (!d.leds.length) continue;
      if (d.x + d.w < view.x || d.x > view.x + view.w
        || d.y + d.h < view.y || d.y > view.y + view.h) continue;
      for (const led of d.leds) {
        let on = true;
        if (led.mode === 'blink') {
          on = ((now / led.period + led.phase) % 1) < 0.55;
        } else if (led.mode === 'flicker') {
          const t1 = (now / (led.period * 0.37) + led.phase) % 1;
          const t2 = (now / (led.period * 0.13) + led.phase * 3) % 1;
          on = t1 < 0.42 || t2 < 0.18;
        }
        if (!on) continue;
        const x = d.x + led.x, y = d.y + led.y;
        if (!lowFx && zoom > 0.45) glowDot(ctx, x, y, 6.5, led.color, 0.5);
        ctx.fillStyle = led.color;
        ctx.beginPath();
        ctx.arc(x, y, 1.9, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  /**
   * Draw to an independent context, including after the play layers are removed.
   * @param {CanvasRenderingContext2D} ctx2
   * @param {number} W @param {number} H
   * @param {{focused?: boolean, monochrome?: boolean}} [options]
   */
  function renderFullTo(ctx2, W, H, { focused = false, monochrome = getMono() } = {}) {
    const { world } = level;
    const view = focused ? resultView(level, W / H) : { x: 0, y: 0, w: world.w, h: world.h };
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
    setBrightness(v) { brightness = v; },
    get activeCanvas() { return layers.active.canvas; },
  };
}

const RESULT_SUBJECTS = ['quantum', 'microscope', 'rack_frame', 'pi_cluster', 'mac_mini'];

function insideRack(part, rack) {
  return part.x >= rack.x && part.x + part.w <= rack.x + rack.w
    && part.y >= rack.y && part.y + part.h <= rack.y + rack.h;
}

/** Fit the connected devices, with a closer equipment view for wide stages. */
function resultView({ world, devices, portsById, cables }, aspect) {
  const linkedIds = new Set(cables.flatMap(({ portAId, portBId }) => [
    portsById.get(portAId).deviceId,
    portsById.get(portBId).deviceId,
  ]));
  const linked = devices.filter((device) => linkedIds.has(device.id));
  const cabinets = devices.filter((device) => device.kind === 'rack_frame'
    && linked.some((part) => insideRack(part, device)));
  const subjects = [...linked, ...cabinets];
  if (!subjects.length) return { x: 0, y: 0, w: world.w, h: world.h };

  let left = Math.min(...subjects.map((d) => d.x));
  let right = Math.max(...subjects.map((d) => d.x + d.w));
  let top = Math.min(...subjects.map((d) => d.y));
  let bottom = Math.max(...subjects.map((d) => d.y + d.h));
  for (const { particles } of cables) {
    for (const { x, y } of particles) {
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
  }

  let subjectIds;
  if (subjects.length > 2 && right - left > (bottom - top) * aspect * 1.35) {
    const kind = RESULT_SUBJECTS.find((name) => subjects.some((device) => device.kind === name));
    const subject = kind ? subjects.find((device) => device.kind === kind) : subjects[0];
    ({ x: left, y: top } = subject);
    right = left + subject.w;
    bottom = top + subject.h;
    subjectIds = new Set(subject.kind === 'rack_frame'
      ? linked.filter((part) => insideRack(part, subject)).map((part) => part.id)
      : [subject.id]);
  }

  const h = Math.max(bottom - top + 96, (right - left + 96) / aspect);
  const w = h * aspect;
  // Bias the framing slightly toward the cable curves below the device.
  const x = Math.max(0, Math.min(world.w - w, (left + right - w) / 2));
  const y = Math.max(0, Math.min(world.h - h, (top + bottom - h) / 2 + 12));
  return { x: w <= world.w ? x : (world.w - w) / 2, y: h <= world.h ? y : (world.h - h) / 2, w, h, subjectIds };
}
