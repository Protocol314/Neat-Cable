import { navigate } from '../router.js';
import { session } from '../../game/store.js';
import { getLevel } from '../../config/levels.js';
import { TIER_PARAMS } from '../../config/tiers.js';
import { loadLevel } from '../../game/level.js';
import { createTimer, formatMs } from '../../game/timer.js';
import { createCamera, drawMinimap, minimapToWorld } from '../../engine/camera.js';
import { createLoop } from '../../engine/loop.js';
import { attachInput } from '../../engine/input.js';
import { createRenderer } from '../../render/renderer.js';
import { createHUD } from '../hud.js';
import { buildResultCard } from '../shareCard.js';
import { captureScene, canvasToBlob } from '../../share/capture.js';
import { getSettings, getBest, saveBest, markCleared } from '../../storage/progress.js';
import { MODES } from '../../game/modes.js';
import { sfx } from '../../audio/sfx.js';

/**
 * Play screen: canvas host + HUD + minimap. Wires level runtime, camera,
 * renderer, input FSM and the fixed-timestep loop; handles the win flow
 * (freeze → brighten → capture → result). Reset = full remount via router.
 */

const EMPTY_INPUT = { grabbed: null, snapPort: null, hover: null };
const MM_W = 200;

/**
 * @param {HTMLElement} root
 * @param {{levelId: string, mode?: string}} params
 * @returns {() => void} dispose
 */
export function mount(root, params) {
  const spec = getLevel(params.levelId);
  if (!spec) {
    navigate('menu');
    return () => {};
  }
  const isView = params.mode === 'view'; // spectator: camera only, no interaction
  const layout = params.mode === 'plugging' ? 'plugging' : 'cleaning'; // View shows the Cleaning tangle
  const mode = isView ? 'view' : layout;
  const timed = !isView && MODES[layout].timed;
  const startMono = !!session.get().monochrome;
  let monoPure = startMono; // stays true only if mono was on for the whole run

  document.title = `${TIER_PARAMS[spec.tier].label.toUpperCase()} ${String(spec.index).padStart(2, '0')} · ${spec.title} (${MODES[mode].label}) · Neat-Cable`;

  const host = document.createElement('div');
  host.className = 'play-root';
  root.appendChild(host);

  const veil = document.createElement('div');
  veil.className = 'loading-veil';
  veil.innerHTML = '<b>NEAT-CABLE</b><span>ROUTING CABLES…</span>';
  host.appendChild(veil);

  let disposed = false;
  let finished = false; // win fired — locks HUD controls during the settle window
  let game = null, camera = null, renderer = null, input = null, loop = null;
  let hud = null, timer = null;
  let mmCanvas = null, mmCtx = null, mmMap = null, mmH = 120;
  let resizeTimer = 0;
  let fitted = false; // fitWorld ran against a real (non-zero) viewport

  // Build on the next frame so the loading veil paints first —
  // levelGen + settle for The F takes a few hundred ms. The setTimeout
  // fallback covers hidden/background tabs where rAF never fires.
  let built = false;
  const kickBuild = () => {
    if (disposed || built) return;
    built = true;
    build();
  };
  requestAnimationFrame(kickBuild);
  setTimeout(kickBuild, 80);

  function build() {
    const settings = getSettings();
    game = loadLevel(spec, layout, startMono);
    game.settle();

    camera = createCamera();
    camera.setViewport(host.clientWidth || 1, host.clientHeight || 1, Math.min(window.devicePixelRatio || 1, 2));
    camera.fitWorld(game.level.world);
    fitted = host.clientWidth > 2; // background-tab boot gets refit on first visible frame

    renderer = createRenderer({
      mount: host,
      game,
      camera,
      getInput: () => (input ? input.state : EMPTY_INPUT),
      getMono: () => session.get().monochrome,
      settings,
    });
    game.onStaticChange = () => renderer.markStatic();

    timer = createTimer();

    hud = createHUD(host, {
      spec,
      mode,
      onMenu: () => {
        if (finished) return; // win settle window — result screen is coming
        sfx('ui');
        navigate('levelSelect');
      },
      onReset: doReset,
      onToggleMono: () => {
        if (finished) return; // bucket is locked once the run is won
        const next = !session.get().monochrome;
        monoPure = monoPure && next && startMono; // any deviation breaks purity
        session.set({ monochrome: next });
        hud.setMono(next);
      },
    });
    hud.setMono(startMono);
    hud.setProgress(game.winStatus());

    input = attachInput({
      canvas: renderer.activeCanvas,
      camera,
      game,
      spectator: isView,
      callbacks: {
        onFirstInteract: () => { if (timed) timer.start(); },
        onSeatResult: () => hud.setProgress(game.winStatus()),
        onResetKey: doReset,
      },
    });

    game.onProgress = (ws) => hud.setProgress(ws);
    if (!isView) game.onWin = onWin;

    // minimap for large tiers / small viewports
    const needMini = TIER_PARAMS[spec.tier].minimap
      || game.level.world.w / Math.max(1, host.clientWidth) > 2.4;
    if (needMini) buildMinimap();

    window.addEventListener('resize', onResize);
    if (window.visualViewport) window.visualViewport.addEventListener('resize', onResize);

    loop = createLoop(stepFn, renderFn);
    loop.start();
    veil.classList.add('gone');
  }

  function buildMinimap() {
    const world = game.level.world;
    mmH = Math.max(70, Math.min(150, Math.round((MM_W * world.h) / world.w)));
    mmCanvas = document.createElement('canvas');
    mmCanvas.className = 'minimap';
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    mmCanvas.width = MM_W * dpr;
    mmCanvas.height = mmH * dpr;
    mmCanvas.style.width = `${MM_W}px`;
    mmCanvas.style.height = `${mmH}px`;
    mmCtx = mmCanvas.getContext('2d');
    mmCtx.scale(dpr, dpr);
    const jump = (e) => {
      if (!mmMap) return;
      const r = mmCanvas.getBoundingClientRect();
      const p = minimapToWorld(e.clientX - r.left, e.clientY - r.top, mmMap);
      camera.centerOn(p.x, p.y);
    };
    mmCanvas.addEventListener('pointerdown', (e) => {
      jump(e);
      mmCanvas.setPointerCapture(e.pointerId);
    });
    mmCanvas.addEventListener('pointermove', (e) => {
      if (e.buttons) jump(e);
    });
    host.appendChild(mmCanvas);
  }

  function stepFn(dt) {
    input.update();
    game.step(dt);
  }

  function renderFn(now) {
    // self-heal viewport: covers background-tab boot and missed resize events
    const cw = host.clientWidth, ch = host.clientHeight;
    if (cw > 2 && (cw !== camera.vw || ch !== camera.vh)) {
      renderer.resize();
      if (!fitted) {
        camera.fitWorld(game.level.world);
        fitted = true;
      }
    }
    renderer.render(now);
    if (timed) hud.setTimer(formatMs(timer.elapsed()));
    if (mmCtx) mmMap = drawMinimap(mmCtx, MM_W, mmH, game.level, camera);
  }

  function doReset() {
    if (finished) return; // win settle window — result screen is coming
    sfx('ui');
    // deterministic levelGen → identical initial state on remount
    navigate('play', { levelId: spec.id, mode });
  }

  function onWin() {
    finished = true; // locks RESET/MENU/MONO for the settle window
    input.freeze();
    timer.stop();
    renderer.setBrightness(1);
    sfx('chime');
    const timeMs = timed ? timer.elapsed() : null; // Plugging is untimed

    // Persist the win IMMEDIATELY — the capture below is cosmetic and must
    // never gate the clear/best-time write.
    const mono = monoPure;
    let best = null, isRecord = false;
    try {
      if (timed) {
        isRecord = saveBest(spec.id, mode, mono, timeMs);
        best = getBest(spec.id, mode, mono);
      } else {
        markCleared(spec.id, mode, mono);
      }
    } catch (e) {
      console.error('progress write failed', e);
    }

    // let the last cables visually settle, then capture & hand off
    setTimeout(async () => {
      if (disposed) return;
      let card = null, blob = null;
      try {
        const playCanvas = captureScene(renderer);
        card = await buildResultCard({ playCanvas, spec, mode, monochrome: mono, timeMs, best, isRecord });
        blob = await canvasToBlob(card).catch(() => null);
      } catch (e) {
        console.error('capture failed — falling back to text result', e);
      }
      if (disposed) return;
      session.set({ lastResult: { spec, mode, mono, timeMs, best, isRecord, card, blob } });
      navigate('result');
    }, 650);
  }

  function onResize() {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (!disposed && renderer) renderer.resize();
    }, 120);
  }

  return function dispose() {
    disposed = true;
    clearTimeout(resizeTimer);
    if (loop) loop.stop();
    if (input) input.dispose();
    if (renderer) renderer.dispose();
    window.removeEventListener('resize', onResize);
    if (window.visualViewport) window.visualViewport.removeEventListener('resize', onResize);
  };
}
