import { drawRoom, drawVignette } from './drawRoom.js';
import { drawDevices, invalidateDeviceSprites } from './drawDevice.js';
import { drawCable } from './drawCable.js';
import { drawPortOverlay, drawPortMarker } from './drawPort.js';
import { glowDot, MONO_FONT } from './lighting.js';

/**
 * Layered-canvas orchestration:
 *   scene  — room + devices; redrawn only on camera change (sprites blitted)
 *   static — sleeping/dormant cables from baked paths; redrawn on camera
 *            change or sleep/wake transitions
 *   active — every frame: awake cables, port overlays, link-status LEDs,
 *            snap glow + label readout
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
 *   getInput: () => {grabbed: {cable: any, end: 0|1}|null, hover: {cable: any, end: 0|1}|null, snapPort: any},
 *   getMono: () => boolean,
 *   settings: {labels: boolean, tags: boolean},
 * }} opts
 */
export function createRenderer({ mount, game, camera, getInput, getMono, settings }) {
  const level = game.level;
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
  function render(now) {
    updateQuality(now);
    const mono = getMono();
    if (mono !== lastMono) { lastMono = mono; staticDirty = true; }
    if (camera.rev !== camRev) { camRev = camera.rev; sceneDirty = true; staticDirty = true; }

    const view = camera.visibleRect();
    const input = getInput();
    const zoom = camera.zoom;
    const portsById = level.portsById;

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
      // color-mode assist markers live here: they only change with occupancy,
      // which always marks this layer dirty — no per-frame cost
      if (!mono && zoom >= 0.35) {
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
        drawCable(l.ctx, c, { portsById, mono, zoom, showTag: settings.tags });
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

    // hover/grab → outline the cable's remaining designated port(s)
    const focus = input.grabbed || input.hover;
    if (focus) {
      for (const target of game.remainingTargets(focus.cable)) {
        drawPortOverlay(ctx, target, 'hover', now);
      }
    }
    // snap candidate glow ring + zoomed label readout
    if (input.snapPort) {
      drawPortOverlay(ctx, input.snapPort, 'snap', now);
      drawSnapReadout(ctx, input.snapPort, zoom);
    }

    // awake cables — grabbed cable drawn last (on top)
    const many = level.cables.length > 40;
    let grabbedCable = null;
    for (const c of level.cables) {
      if (c.dormant) continue;
      if (input.grabbed && c === input.grabbed.cable) { grabbedCable = c; continue; }
      if (many && c.bbox && !inView(c.bbox, view)) continue;
      const hovered = input.hover && input.hover.cable === c;
      drawCable(ctx, c, {
        portsById, mono, zoom,
        showTag: settings.tags,
        hoverEnd: hovered ? input.hover.end : null,
        highlight: !!hovered,
      });
    }
    // a hovered DORMANT cable lives on the static layer — repaint it here
    // with the focus outline so tracing works at level start too
    if (input.hover && input.hover.cable.dormant) {
      drawCable(ctx, input.hover.cable, {
        portsById, mono, zoom,
        showTag: settings.tags,
        hoverEnd: input.hover.end,
        highlight: true,
      });
    }
    if (grabbedCable) {
      drawCable(ctx, grabbedCable, {
        portsById, mono, zoom,
        showTag: settings.tags,
        grabbed: true,
        highlight: true,
      });
    }

    drawLeds(ctx, now, view, zoom);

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
  function drawSnapReadout(ctx, port, zoom) {
    if (!port.label) return;
    const size = 13 / zoom;
    const exitsUp = Math.sin(port.angle) < 0;
    ctx.font = `700 ${size}px ${MONO_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = exitsUp ? 'top' : 'bottom';
    const y = exitsUp ? port.y + 16 / zoom : port.y - 16 / zoom;
    ctx.lineWidth = 3.5 / zoom;
    ctx.strokeStyle = 'rgba(11,13,16,0.9)';
    ctx.strokeText(port.label, port.x, y);
    ctx.fillStyle = '#e6a13c';
    ctx.fillText(port.label, port.x, y);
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
   * Render the entire world fit into a target context (share-card capture).
   * @param {CanvasRenderingContext2D} ctx2
   * @param {number} W @param {number} H
   */
  function renderFullTo(ctx2, W, H) {
    const world = level.world;
    const k = Math.min(W / world.w, H / world.h);
    const ox = (W - world.w * k) / 2, oy = (H - world.h * k) / 2;
    ctx2.fillStyle = '#0b0d10';
    ctx2.fillRect(0, 0, W, H);
    ctx2.setTransform(k, 0, 0, k, ox, oy);
    const fullView = { x: 0, y: 0, w: world.w, h: world.h };
    drawRoom(ctx2, fullView, level);
    drawDevices(ctx2, level.devices, fullView, { labels: settings.labels });
    const mono = getMono();
    for (const c of level.cables) {
      drawCable(ctx2, c, { portsById: level.portsById, mono, zoom: k, showTag: false });
    }
    ctx2.setTransform(1, 0, 0, 1, 0, 0);
    drawVignette(ctx2, W, H);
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
