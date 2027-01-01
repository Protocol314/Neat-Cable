/**
 * World camera pan/zoom, screen↔world transforms, and minimap.
 * (Technical Whitepaper §2.1 / §4.5, Design Whitepaper §2.1).
 * `rev` increments on every transform change; the renderer watches it to
 * invalidate its cached layers.
 */

/**
 * Keep every target and plug reachable. Compact screens prioritize touch
 * spacing. Larger screens and the final shot include the equipment housings.
 */
export function boardBounds(game, { portsOnly = false, includeCurves = false } = {}) {
  let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
  function include({ x, y, w = 0, h = 0 }) {
    left = Math.min(left, x);
    top = Math.min(top, y);
    right = Math.max(right, x + w);
    bottom = Math.max(bottom, y + h);
  }
  if (!portsOnly) game.equipment.subjects.forEach(include);
  for (const cable of game.level.cables) {
    if (includeCurves) cable.particles.forEach(include);
    else {
      include(game.endPos(cable, 0));
      include(game.endPos(cable, 1));
      include(game.portsById.get(cable.portAId));
      include(game.portsById.get(cable.portBId));
      if (cable.alternatePortId) include(game.portsById.get(cable.alternatePortId));
    }
  }
  if (left === Infinity) return { x: 0, y: 0, w: game.level.world.w, h: game.level.world.h };
  return { x: left, y: top, w: right - left, h: bottom - top };
}

export function createCamera() {
  let touchCenter = null;
  const cam = {
    x: 0, y: 0,            // world-space center of the view
    zoom: 1,
    minZoom: 0.08,
    maxZoom: 2.5,
    vw: 1, vh: 1,          // viewport CSS px
    dpr: 1,
    rev: 0,
    world: { w: 1, h: 1, floorY: 1 },

    /**
     * @param {number} w @param {number} h @param {number} dpr
     */
    setViewport(w, h, dpr) {
      cam.vw = Math.max(1, w);
      cam.vh = Math.max(1, h);
      cam.dpr = dpr;
      cam.rev++;
      cam.clamp();
    },

    /**
     * Fit the whole world into the viewport and set zoom bounds around it.
     * @param {{w:number, h:number, floorY:number}} world
     * @param {number} [pad]
     */
    fitWorld(world, pad = 70) {
      touchCenter = null;
      cam.world = world;
      const fit = Math.min(cam.vw / (world.w + pad * 2), cam.vh / (world.h + pad * 2));
      cam.zoom = fit;
      cam.minZoom = fit * 0.6;
      cam.maxZoom = 2.5;
      cam.x = world.w / 2;
      cam.y = world.h / 2;
      cam.rev++;
    },

    /**
     * Frame an interaction area inside the free space between the HUD and
     * play controls. fitWorld sets the zoom-out limit for the whole scene.
     * @param {{x:number, y:number, w:number, h:number}} region
     * @param {{left?:number, right?:number, top?:number, bottom?:number, maxZoom?:number, touch?:boolean}} [insets]
     */
    fitRegion(region, { left = 56, right = 56, top = 104, bottom = 72, maxZoom = 1.75, touch = false } = {}) {
      const availableW = Math.max(1, cam.vw - left - right);
      const availableH = Math.max(1, cam.vh - top - bottom);
      const fit = Math.min(availableW / Math.max(1, region.w), availableH / Math.max(1, region.h));
      cam.zoom = Math.max(cam.minZoom, Math.min(fit, maxZoom, cam.maxZoom));
      cam.x = region.x + region.w / 2 + (right - left) / (2 * cam.zoom);
      cam.y = region.y + region.h / 2 + (bottom - top) / (2 * cam.zoom);
      // On tall phones the world can be shorter than the viewport. Keep
      // the playable area centered between controls, including on resize.
      touchCenter = touch ? { x: cam.x, y: cam.y } : null;
      cam.clamp();
      cam.rev++;
    },

    /** Leave room for the selection bar at the top and zoom controls below. */
    fitTouchBoard(region, controlsTop, sockets = null, sideInset = 10) {
      const top = 118;
      const bottom = Math.max(72, cam.vh - controlsTop + 16);
      let side = 48;
      if (sockets) {
        // Coils and housings can extend into the pan margin. Keep all usable
        // sockets 48px from either edge, even on an asymmetric board.
        const center = region.x + region.w / 2;
        let radius = 0;
        for (const port of sockets) {
          if (port.correctCableId) radius = Math.max(radius, Math.abs(port.x - center));
        }
        const socketZoom = (cam.vw / 2 - side) / Math.max(1, radius);
        side = Math.max(sideInset, (cam.vw - region.w * socketZoom) / 2);
        cam.minZoom = Math.min(cam.minZoom, Math.max(1, cam.vh - top - bottom) / Math.max(1, region.h));
      }
      cam.fitRegion(region, { left: side, right: side, top, bottom, touch: true });
    },

    /**
     * @param {number} sx @param {number} sy screen CSS px
     * @returns {{x:number, y:number}} world coords
     */
    screenToWorld(sx, sy) {
      return {
        x: (sx - cam.vw / 2) / cam.zoom + cam.x,
        y: (sy - cam.vh / 2) / cam.zoom + cam.y,
      };
    },

    /**
     * @param {number} wx @param {number} wy world coords
     * @returns {{x:number, y:number}} screen CSS px
     */
    worldToScreen(wx, wy) {
      return {
        x: (wx - cam.x) * cam.zoom + cam.vw / 2,
        y: (wy - cam.y) * cam.zoom + cam.vh / 2,
      };
    },

    /**
     * Install the world transform on a 2D context (includes DPR).
     * @param {CanvasRenderingContext2D} ctx
     */
    applyTo(ctx, scale = cam.dpr) {
      const k = scale * cam.zoom;
      ctx.setTransform(k, 0, 0, k,
        scale * (cam.vw / 2 - cam.x * cam.zoom),
        scale * (cam.vh / 2 - cam.y * cam.zoom));
    },

    /** @returns {{x:number, y:number, w:number, h:number}} visible world rect */
    visibleRect() {
      const w = cam.vw / cam.zoom, h = cam.vh / cam.zoom;
      return { x: cam.x - w / 2, y: cam.y - h / 2, w, h };
    },

    /**
     * Zoom keeping the world point under (sx, sy) fixed on screen.
     * @param {number} sx @param {number} sy @param {number} factor
     */
    zoomAt(sx, sy, factor) {
      const before = cam.screenToWorld(sx, sy);
      cam.zoom = Math.min(cam.maxZoom, Math.max(cam.minZoom, cam.zoom * factor));
      const after = cam.screenToWorld(sx, sy);
      cam.x += before.x - after.x;
      cam.y += before.y - after.y;
      cam.clamp();
      cam.rev++;
    },

    /** The zoom buttons follow the nearest destination. Pinch and wheel keep their own anchors. */
    zoomToSelection(factor, targets, end) {
      const distance = (p) => (p.x - cam.x) ** 2 + (p.y - cam.y) ** 2;
      const anchor = targets.reduce((best, p) => !best || distance(p) < distance(best) ? p : best, null) ?? end;
      cam.zoomAt(cam.vw / 2, cam.vh / 2, factor);
      if (anchor) cam.centerOn(anchor.x, anchor.y);
    },

    /**
     * Pan by a screen-space delta.
     * @param {number} dx @param {number} dy
     */
    panBy(dx, dy) {
      cam.x += dx / cam.zoom;
      cam.y += dy / cam.zoom;
      cam.clamp();
      cam.rev++;
    },

    /**
     * Jump the view center to a world point (minimap click).
     * @param {number} wx @param {number} wy
     */
    centerOn(wx, wy) {
      cam.x = wx;
      cam.y = wy;
      cam.clamp();
      cam.rev++;
    },

    /** Keep the view anchored to the world with a little overscroll slack. */
    clamp() {
      const w = cam.world;
      const slack = 160 / cam.zoom;
      const halfW = cam.vw / 2 / cam.zoom, halfH = cam.vh / 2 / cam.zoom;
      const centerX = touchCenter?.x ?? w.w / 2, centerY = touchCenter?.y ?? w.h / 2;
      const minX = Math.min(halfW - slack, centerX), maxX = Math.max(w.w - halfW + slack, centerX);
      const minY = Math.min(halfH - slack, centerY), maxY = Math.max(w.h - halfH + slack, centerY);
      cam.x = Math.min(maxX, Math.max(minX, cam.x));
      cam.y = Math.min(maxY, Math.max(minY, cam.y));
    },
  };
  return cam;
}

/**
 * Minimap for large tiers (The F requirement). Draws the world outline,
 * device blocks, and the current viewport rectangle. Returns the mapping so
 * click handlers can convert minimap → world coords.
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} w minimap CSS width
 * @param {number} h minimap CSS height
 * @param {{world:{w:number,h:number,floorY:number}, devices:Array}} level
 * @param {ReturnType<typeof createCamera>} camera
 * @param {{x: number, y: number}[]} [targets] Highlighted destination ports.
 * @returns {{k:number, ox:number, oy:number}}
 */
export function drawMinimap(ctx, w, h, level, camera, targets = []) {
  const { world, devices } = level;
  ctx.clearRect(0, 0, w, h);
  const k = Math.min(w / world.w, h / world.h) * 0.92;
  const ox = (w - world.w * k) / 2, oy = (h - world.h * k) / 2;

  ctx.fillStyle = '#101318';
  ctx.fillRect(ox, oy, world.w * k, world.h * k);
  ctx.strokeStyle = '#2a2f37';
  ctx.strokeRect(ox + 0.5, oy + 0.5, world.w * k - 1, world.h * k - 1);

  ctx.fillStyle = '#3a3f47';
  for (const d of devices) {
    if (d.kind === 'rack_frame') {
      ctx.fillStyle = '#22262d';
      ctx.fillRect(ox + d.x * k, oy + d.y * k, d.w * k, d.h * k);
      ctx.fillStyle = '#3a3f47';
    } else {
      ctx.fillRect(ox + d.x * k, oy + d.y * k, Math.max(1.5, d.w * k), Math.max(1.5, d.h * k));
    }
  }

  const v = camera.visibleRect();
  ctx.strokeStyle = '#e6a13c';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(ox + v.x * k, oy + v.y * k, v.w * k, v.h * k);

  for (const port of targets) {
    ctx.beginPath();
    ctx.arc(ox + port.x * k, oy + port.y * k, 4, 0, 2 * Math.PI);
    ctx.fillStyle = '#ffbf54';
    ctx.fill();
    ctx.strokeStyle = '#0b0d10';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  return { k, ox, oy };
}

/**
 * @param {number} mx @param {number} my minimap-local CSS px
 * @param {{k:number, ox:number, oy:number}} map from drawMinimap
 * @returns {{x:number, y:number}} world coords
 */
export function minimapToWorld(mx, my, map) {
  return { x: (mx - map.ox) / map.k, y: (my - map.oy) / map.k };
}
