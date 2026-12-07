import { navigate } from '../router.js';
import { session } from '../../game/store.js';
import { COURSE_LEVELS, getLevel } from '../../config/levels.js';
import { TIER_PARAMS } from '../../config/tiers.js';
import { loadLevel } from '../../game/level.js';
import { createTimer, formatMs } from '../../game/timer.js';
import { createCamera, drawMinimap, minimapToWorld } from '../../engine/camera.js';
import { createLoop } from '../../engine/loop.js';
import { attachInput } from '../../engine/input.js';
import { createRenderer } from '../../render/renderer.js';
import { createHUD } from '../hud.js';
import { createConnectionPicker } from '../connectionPicker.js';
import { buildResultCard } from '../shareCard.js';
import { captureScene } from '../../share/capture.js';
import { getSettings, getBest, saveBest, markCleared, isProgressPersistent } from '../../storage/progress.js';
import { MODES } from '../../game/modes.js';
import { sfx } from '../../audio/sfx.js';

/**
 * Play screen: canvas host + HUD + minimap. Wires level runtime, camera,
 * renderer, input FSM and the fixed-timestep loop; handles the win flow
 * (freeze → brighten → result). The result screen requests the capture.
 */

const EMPTY_INPUT = { grabbed: null, selected: null, snapPort: null, hover: null };
const MM_W = 200;

/**
 * @param {HTMLElement} root
 * @param {{levelId: string, mode?: string, course?: boolean, catalog?: string}} params
 * @returns {() => void} dispose
 */
export function mount(root, params) {
  const spec = getLevel(params.levelId);
  if (!spec) {
    navigate('menu');
    return () => {};
  }
  const mode = Object.prototype.hasOwnProperty.call(MODES, params.mode) ? params.mode : 'cleaning';
  const isView = mode === 'view'; // spectator: camera only, no interaction
  const layout = mode === 'plugging' ? 'plugging' : 'cleaning';
  const courseNumber = params.course === true ? COURSE_LEVELS.findIndex(({ id }) => id === spec.id) + 1 : 0;
  const catalog = params.catalog === 'archive' ? 'archive' : 'course';
  const lesson = !isView && (layout === 'cleaning' || spec.intro === 'connect') ? spec.intro : null;
  const focusWorkspace = !!lesson || (!isView && !!spec.courseGroup);
  const courseHint = !isView && layout === 'cleaning' && spec.courseHint;
  const timed = MODES[mode].timed;
  const startMono = !!session.get().monochrome;
  let monoPure = startMono; // stays true only if mono was on for the whole run

  const stageLabel = courseNumber
    ? 'COURSE ' + String(courseNumber).padStart(2, '0')
    : TIER_PARAMS[spec.tier].label.toUpperCase() + ' ' + String(spec.index).padStart(2, '0');
  document.title = `${stageLabel} · ${spec.title} (${MODES[mode].label}) · Neat-Cable`;

  const host = document.createElement('div');
  host.className = 'play-root';
  root.appendChild(host);

  const veil = document.createElement('div');
  veil.className = 'loading-veil';
  const veilTitle = document.createElement('b');
  veilTitle.textContent = 'NEAT-CABLE';
  const veilMessage = document.createElement('span');
  veilMessage.textContent = 'ROUTING CABLES…';
  veil.append(veilTitle, veilMessage);
  host.appendChild(veil);

  let disposed = false;
  let finished = false;
  let game = null, camera = null, renderer = null, input = null, loop = null;
  let hud = null, timer = null, picker = null;
  let mmCanvas = null, mmCtx = null, mmMap = null, mmH = 120;
  let resizeTimer = 0;
  let fitted = false; // the initial view was set against a real viewport
  let workArea = null;
  let blockedPort = null;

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
    if (focusWorkspace) {
      const points = game.level.cables.flatMap((cable) => [
        game.endPos(cable, 0), game.endPos(cable, 1),
        game.portsById.get(cable.portAId), game.portsById.get(cable.portBId),
      ]);
      const xs = points.map((p) => p.x), ys = points.map((p) => p.y);
      const x = Math.min(...xs), y = Math.min(...ys);
      workArea = { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
    }
    if (lesson === 'free-port') {
      blockedPort = game.level.ports.find((port) => (
        port.occupiedBy && port.correctCableId && port.occupiedBy !== port.correctCableId
      ));
    }
    fitInitialView();

    renderer = createRenderer({
      mount: host,
      game,
      camera,
      getInput: () => (input ? input.state : EMPTY_INPUT),
      getMono: () => session.get().monochrome,
      lesson,
      courseGroup: spec.courseGroup,
      settings,
    });
    game.onStaticChange = () => renderer.markStatic();

    timer = createTimer();

    hud = createHUD(host, {
      spec,
      mode,
      stageLabel,
      onMenu: () => {
        if (finished) return; // win settle window — result screen is coming
        sfx('ui');
        if (courseNumber) navigate('menu');
        else navigate('levelSelect', { catalog });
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
    if (courseHint) {
      const zoomTip = spec.courseGroup === 'maker' ? '' : ' Pinch or scroll to zoom.';
      hud.setLesson(courseHint + zoomTip);
    }
    refreshLesson();

    input = attachInput({
      canvas: renderer.activeCanvas,
      camera,
      game,
      spectator: isView,
      callbacks: {
        onFirstInteract: (startedAt) => { if (timed) timer.start(startedAt); },
        onSeatResult: (result, _cable, port) => {
          hud.setProgress(game.winStatus());
          picker?.announce(result, port);
        },
        onSelectionChange: (selected) => picker?.setSelection(selected),
        onResetKey: doReset,
      },
    });
    if (!isView) picker = createConnectionPicker(host, game, input);

    game.onProgress = (ws) => {
      hud.setProgress(ws);
      picker?.refresh();
      refreshLesson();
    };
    if (!isView) game.onWin = onWin;

    // minimap for large tiers / small viewports
    const needMini = !lesson && spec.courseGroup !== 'maker' && (TIER_PARAMS[spec.tier].minimap
      || game.level.world.w / Math.max(1, host.clientWidth) > 2.4);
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

  function fitInitialView() {
    camera.fitWorld(game.level.world);
    if (workArea) camera.fitRegion(workArea);
    fitted = host.clientWidth > 2 && host.clientHeight > 2;
  }

  function refreshLesson() {
    if (lesson !== 'match-labels' && lesson !== 'free-port') return;
    const occupied = blockedPort?.occupiedBy && blockedPort.occupiedBy !== blockedPort.correctCableId;
    hud.setLesson(occupied
      ? 'Free port ' + blockedPort.label + ' first. Move the plug occupying it.'
      : 'Match each loose cable’s tag to the port with the same ID.');
  }

  function renderFn(now) {
    // self-heal viewport: covers background-tab boot and missed resize events
    const cw = host.clientWidth, ch = host.clientHeight;
    if (cw > 2 && (cw !== camera.vw || ch !== camera.vh)) {
      renderer.resize();
      if (!fitted || focusWorkspace) fitInitialView();
    }
    renderer.render(now);
    if (timed) hud.setTimer(formatMs(timer.elapsed()));
    if (mmCtx) mmMap = drawMinimap(mmCtx, MM_W, mmH, game.level, camera);
  }

  function doReset() {
    if (finished) return; // win settle window — result screen is coming
    sfx('ui');
    // deterministic levelGen → identical initial state on remount
    navigate('play', { levelId: spec.id, mode, course: !!courseNumber, catalog });
  }

  function onWin() {
    finished = true; // locks RESET/MENU/MONO for the settle window
    input.freeze();
    timer.stop();
    renderer.setBrightness(1);
    sfx('chime');
    const timeMs = timed ? timer.elapsed() : null;
    picker?.hide();
    const clearStatus = document.createElement('p');
    clearStatus.className = 'play-clear';
    clearStatus.setAttribute('role', 'status');
    host.appendChild(clearStatus);
    clearStatus.textContent = timeMs === null ? 'NEAT!' : 'NEAT! · ' + formatMs(timeMs);

    const mono = monoPure;
    let best = null, isRecord = false, persistent = true;
    try {
      if (timed) {
        isRecord = saveBest(spec.id, mode, mono, timeMs);
        best = getBest(spec.id, mode, mono);
        isRecord = isRecord && best === Math.round(timeMs);
        persistent = isProgressPersistent();
      } else if (mode === 'plugging') {
        markCleared(spec.id, mode, mono);
        persistent = isProgressPersistent();
      }
    } catch (e) {
      persistent = false;
      console.error('progress write failed', e);
    }

    const renderCard = () => {
      // Let the final connections settle in the retained scene once the result is visible.
      for (let frame = 0; frame < 30; frame++) game.step(1 / 60);
      const playCanvas = captureScene(renderer, undefined, undefined, { monochrome: mono });
      return buildResultCard({ playCanvas, spec, mode, stageLabel, monochrome: mono, timeMs, best, isRecord });
    };
    session.set({ lastResult: { spec, mode, stageLabel, courseNumber, catalog, mono, timeMs, best, isRecord, persistent, renderCard } });
    navigate('result');
  }

  function onResize() {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (disposed || !renderer) return;
      const sizeChanged = host.clientWidth !== camera.vw || host.clientHeight !== camera.vh;
      renderer.resize();
      if (sizeChanged && (!fitted || focusWorkspace)) fitInitialView();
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
