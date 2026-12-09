import { navigate } from '../router.js';
import { session, setMonochrome } from '../../game/store.js';
import { COURSE_LEVELS } from '../../config/levels.js';
import { TIER_PARAMS } from '../../config/tiers.js';
import { loadLevel } from '../../game/level.js';
import { createTimer, formatMs } from '../../game/timer.js';
import { createCamera, drawMinimap, minimapToWorld } from '../../engine/camera.js';
import { createLoop } from '../../engine/loop.js';
import { attachInput } from '../../engine/input.js';
import { createRenderer } from '../../render/renderer.js';
import { createHUD } from '../hud.js';
import { createConnectionPicker } from '../connectionPicker.js';
import { createLooseHandles } from '../looseHandles.js';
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
 * @param {{levelId?: string, mode?: string, returnTo?: 'menu' | 'levelSelect'}} [params]
 * @returns {() => void} dispose
 */
export function mount(root, params = {}) {
  const spec = COURSE_LEVELS.find(({ id }) => id === params.levelId);
  if (!spec) {
    navigate('levelSelect');
    return () => {};
  }
  const mode = Object.prototype.hasOwnProperty.call(MODES, params.mode) ? params.mode : 'cleaning';
  const returnTo = params.returnTo === 'levelSelect' ? 'levelSelect' : 'menu';
  const isView = mode === 'view'; // spectator: camera only, no interaction
  const layout = mode === 'plugging' ? 'plugging' : 'cleaning';
  const lesson = !isView && (layout === 'cleaning' || spec.intro === 'connect') ? spec.intro : null;
  const focusWorkspace = !!lesson || (!isView && !!spec.courseGroup);
  const courseHint = !isView && layout === 'cleaning' && spec.courseHint;
  const timed = MODES[mode].timed;
  const startMono = !!session.get().monochrome;
  let monoPure = startMono; // stays true only if mono was on for the whole run

  const stageLabel = 'COURSE ' + String(spec.index).padStart(2, '0');
  document.title = `${stageLabel} · ${spec.title} (${MODES[mode].label}) · Neat-Cable`;

  const host = document.createElement('div');
  host.className = 'play-root';
  root.appendChild(host);
  const compactView = window.matchMedia('(max-width: 640px), (pointer: coarse)');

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
  let looseHandles = null;
  let zoomControls = null;
  let mmCanvas = null, mmCtx = null, mmMap = null, mmW = MM_W, mmH = 120;
  let resizeTimer = 0;
  let fitted = false; // the initial view was set against a real viewport
  let workArea = null;
  let blockedPort = null;

  // Let the loading veil paint before generation and settle. The timeout
  // fallback covers hidden tabs where requestAnimationFrame never fires.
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
      compactView,
      settings,
    });
    game.onStaticChange = () => {
      renderer.markStatic();
      looseHandles?.invalidate();
    };

    timer = createTimer();

    hud = createHUD(host, {
      spec,
      mode,
      stageLabel,
      onMenu: () => {
        if (finished) return; // let the result screen open after settling
        sfx('ui');
        navigate(returnTo);
      },
      onReset: doReset,
      onToggleMono: () => {
        if (finished) return; // bucket is locked once the run is won
        const next = !session.get().monochrome;
        monoPure = monoPure && next && startMono; // any deviation breaks purity
        setMonochrome(next);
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
      looseHandles?.invalidate();
    };
    if (!isView) game.onWin = onWin;

    // minimap for large tiers / small viewports
    const needMini = !lesson && spec.courseGroup !== 'maker' && (TIER_PARAMS[spec.tier].minimap
      || game.level.world.w / Math.max(1, host.clientWidth) > 2.4);
    if (needMini) buildMinimap();
    buildZoomControls();
    if (!isView) looseHandles = createLooseHandles(host, game, camera, input, {
      tags: settings.tags || lesson === 'match-labels' || lesson === 'free-port',
      readableTags: !!lesson || spec.courseGroup === 'desk' || spec.courseGroup === 'maker',
    });

    window.addEventListener('resize', onResize);
    if (window.visualViewport) window.visualViewport.addEventListener('resize', onResize);

    loop = createLoop(stepFn, renderFn);
    loop.start();
    veil.classList.add('gone');
  }

  function buildMinimap() {
    mmCanvas = document.createElement('canvas');
    mmCanvas.className = 'minimap';
    mmCtx = mmCanvas.getContext('2d');
    resizeMinimap();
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

  function resizeMinimap() {
    const world = game.level.world;
    mmW = compactView.matches ? Math.max(90, Math.min(MM_W, host.clientWidth - 200)) : MM_W;
    mmH = Math.max(compactView.matches ? 58 : 70, Math.min(150, Math.round((mmW * world.h) / world.w)));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    mmCanvas.width = mmW * dpr;
    mmCanvas.height = mmH * dpr;
    mmCanvas.style.width = `${mmW}px`;
    mmCanvas.style.height = `${mmH}px`;
    host.style.setProperty('--play-map-clearance', `${mmH + 8}px`);
    mmCtx.scale(dpr, dpr);
  }

  function buildZoomControls() {
    zoomControls = document.createElement('div');
    zoomControls.className = 'play-zoom';
    zoomControls.setAttribute('role', 'group');
    zoomControls.setAttribute('aria-label', 'Board zoom');
    for (const [symbol, label, factor] of [['−', 'Zoom out', 1 / 1.55], ['+', 'Zoom in', 1.55]]) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'btn';
      button.textContent = symbol;
      button.setAttribute('aria-label', label);
      button.addEventListener('click', () => camera.zoomAt(camera.vw / 2, camera.vh / 2, factor));
      zoomControls.appendChild(button);
    }
    host.appendChild(zoomControls);
  }

  function stepFn(dt) {
    input.update();
    game.step(dt);
  }

  function fitInitialView() {
    camera.fitWorld(game.level.world);
    // Leave initially visible ports outside the drag edge-pan zone.
    if (workArea) camera.fitRegion(workArea, compactView.matches ? { left: 48, right: 48 } : undefined);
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
    const showHandles = compactView.matches && !finished && input.state.mode === 'idle';
    const hiddenTags = looseHandles?.update(showHandles, session.get().monochrome);
    renderer.render(now, hiddenTags);
    if (timed) hud.setTimer(formatMs(timer.elapsed()));
    if (mmCtx) mmMap = drawMinimap(mmCtx, mmW, mmH, game.level, camera);
  }

  function doReset() {
    if (finished) return; // let the result screen open after settling
    sfx('ui');
    // deterministic levelGen → identical initial state on remount
    navigate('play', { levelId: spec.id, mode, returnTo });
  }

  function onWin() {
    finished = true; // locks RESET/MENU/MONO for the settle window
    input.freeze();
    timer.stop();
    renderer.setBrightness(1);
    sfx('chime');
    const timeMs = timed ? timer.elapsed() : null;
    picker?.hide();
    zoomControls.hidden = true;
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
    session.set({ lastResult: { spec, mode, stageLabel, mono, timeMs, best, isRecord, persistent, renderCard } });
    navigate('result', { returnTo });
  }

  function onResize() {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (disposed || !renderer) return;
      const sizeChanged = host.clientWidth !== camera.vw || host.clientHeight !== camera.vh;
      renderer.resize();
      if (mmCanvas) resizeMinimap();
      if (sizeChanged && (!fitted || focusWorkspace)) fitInitialView();
      looseHandles?.invalidate();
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
