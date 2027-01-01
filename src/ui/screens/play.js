import { navigate } from '../router.js';
import { session, setMonochrome } from '../../game/store.js';
import { COURSE_LEVELS } from '../../config/levels.js';
import { TIER_PARAMS } from '../../config/tiers.js';
import { loadLevel } from '../../game/level.js';
import { createTimer, formatMs, formatResult } from '../../game/timer.js';
import { finishStage, nextStage, startRun } from '../../game/runs.js';
import { boardBounds, createCamera, drawMinimap, minimapToWorld } from '../../engine/camera.js';
import { createLoop } from '../../engine/loop.js';
import { attachInput } from '../../engine/input.js';
import { createRenderer } from '../../render/renderer.js';
import { BOOT_MS } from '../../render/deviceEffects.js';
import { createHUD } from '../hud.js';
import { createConnectionPicker } from '../connectionPicker.js';
import { createLooseHandles } from '../looseHandles.js';
import { createPlugTray } from '../plugTray.js';
import { createConnectionFocus } from '../connectionFocus.js';
import { buildResultCard } from '../shareCard.js';
import { capturePair } from '../../share/capture.js';
import { utcDay } from '../../gen/dailyChallenge.js';
import { getSettings, recordStage, recordRun, recordDaily, dailyStreak, saveBonus, savePerfect, markCleared, isProgressPersistent } from '../../storage/progress.js';
import { measurePrecision, puzzleHint } from '../../game/objectives.js';
import { MODES, SELECT_MODES } from '../../game/modes.js';
import { sfx } from '../../audio/sfx.js';

/**
 * Play screen: canvas host + HUD + minimap. Wires level runtime, camera,
 * renderer, input FSM and the fixed-timestep loop. Win freezes the clock
 * before the equipment starts up. The result screen requests the capture.
 */

const EMPTY_INPUT = { grabbed: null, selected: null, snapPort: null, hover: null };
const MM_W = 200;

/**
 * @param {HTMLElement} root
 * @param {{levelId?: string, mode?: string, run?: object, challenge?: object, returnTo?: 'menu' | 'levelSelect'}} [params]
 * @returns {() => void} dispose
 */
export function mount(root, params = {}) {
  const { run, challenge } = params;
  const spec = run ? nextStage(run) : challenge?.spec ?? COURSE_LEVELS.find(({ id }) => id === params.levelId);
  if (!spec) {
    navigate(run ? 'runs' : 'levelSelect');
    return () => {};
  }
  const mode = challenge?.mode ?? (!run && (params.mode === 'practice' || SELECT_MODES.includes(params.mode)) ? params.mode : 'cleaning');
  const returnTo = params.returnTo === 'levelSelect' ? 'levelSelect' : 'menu';
  const isView = mode === 'view'; // spectator: camera only, no interaction
  const layout = mode === 'plugging' ? 'plugging' : 'cleaning';
  const lesson = !isView && (layout === 'cleaning' || spec.intro === 'connect') ? spec.intro : null;
  const focusWorkspace = !isView && !!(spec.intro || spec.courseGroup);
  const courseHint = !isView && layout === 'cleaning' && spec.courseHint;
  const timed = MODES[mode].timed;
  const currentMono = () => run?.mono ?? challenge?.mono ?? session.get().monochrome;
  const startMono = currentMono();
  const settings = getSettings();
  let mixed = false;

  const day = spec.dailyDate;
  const stageLabel = day ? 'DAILY · ' + day : 'COURSE ' + String(spec.index).padStart(2, '0');
  document.title = `${stageLabel} · ${spec.title} (${MODES[mode].label}) · Neat-Cable`;

  const host = document.createElement('div');
  host.className = layout === 'plugging' ? 'play-root play-root--plugging' : 'play-root';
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
  let looseHandles = null, focus = null;
  let zoomControls = null;
  let mmCanvas = null, mmCtx = null, mmMap = null, mmW = MM_W, mmH = 120;
  let resizeTimer = 0;
  let noticeTimer = 0, startupTimer = 0, resultTimer = 0;
  let settleFrames = 0;
  let fitted = false; // the initial view was set against a real viewport
  let workArea = null, portArea = null;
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
    game = loadLevel(spec, layout, startMono);
    game.settle();

    camera = createCamera();
    camera.setViewport(host.clientWidth || 1, host.clientHeight || 1, Math.min(window.devicePixelRatio || 1, 2));
    if (focusWorkspace) {
      workArea = boardBounds(game, { includeCurves: layout === 'plugging' });
      portArea = layout === 'plugging' ? workArea : boardBounds(game, { portsOnly: true });
    }
    if (lesson === 'free-port') {
      blockedPort = game.level.ports.find((port) => (
        port.occupiedBy && port.correctCableId && port.occupiedBy !== port.correctCableId
      ));
    }

    renderer = createRenderer({
      mount: host,
      game,
      camera,
      getInput: () => (input ? input.state : EMPTY_INPUT),
      getMono: currentMono,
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
      run,
      challenge,
      onMenu: () => {
        if (finished) return; // let the result screen open after settling
        if (run && !confirmRunExit('Leave')) return;
        sfx('ui');
        if (run) navigate('runs', { focusRun: run.course.id });
        else if (day) navigate('daily');
        else navigate(returnTo, { focusLevel: spec.id });
      },
      onReset: doReset,
      onToggleMono: () => {
        if (finished || run || challenge) return;
        const next = !session.get().monochrome;
        mixed = true;
        setMonochrome(next);
        hud.setMono(next);
      },
    });
    hud.setMono(startMono);
    hud.setProgress(game.winStatus());
    refreshLesson();

    input = attachInput({
      canvas: renderer.activeCanvas,
      camera,
      game,
      spectator: isView,
      callbacks: {
        onFirstInteract: (startedAt) => { if (timed) timer.start(startedAt); },
        onSeatResult: (result, cable, port) => {
          hud.setProgress(game.winStatus());
          picker?.announce(result, port);
          focus?.feedback(result, port, cable);
        },
        onSelectionChange: (selected) => picker?.setSelection(selected),
        onResetKey: doReset,
      },
    });
    if (!isView) {
      picker = createConnectionPicker(host, game, input);
      focus = createConnectionFocus(host, game, camera, input, compactView);
    }

    game.onProgress = (ws, activated) => {
      hud.setProgress(ws);
      clearTimeout(noticeTimer);
      hud.setOnline(ws.won ? [] : activated);
      if (activated.length && !ws.won) {
        sfx('online');
        noticeTimer = setTimeout(() => {
          hud.setOnline([]);
          looseHandles?.invalidate();
        }, 1400);
      }
      picker?.refresh();
      focus?.invalidate();
      refreshLesson();
      looseHandles?.invalidate();
    };
    if (!isView) game.onWin = onWin;

    // minimap for large tiers / small viewports
    const needMini = (isView || !spec.intro) && spec.courseGroup !== 'maker' && (TIER_PARAMS[spec.tier].minimap
      || game.level.world.w / Math.max(1, host.clientWidth) > 2.4);
    if (needMini) buildMinimap();
    buildZoomControls();
    if (layout === 'plugging') looseHandles = createPlugTray(host, game, camera, input, settings.tags);
    else if (!isView) looseHandles = createLooseHandles(host, game, camera, input, {
      alwaysShow: focusWorkspace,
      tags: settings.tags || lesson === 'match-labels' || lesson === 'free-port',
      readableTags: !!lesson || spec.courseGroup === 'desk' || spec.courseGroup === 'maker',
    });

    fitInitialView();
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
      button.addEventListener('click', () => {
        const selected = input.state.selected;
        const end = selected && game.endPos(selected.cable, selected.end);
        camera.zoomToSelection(factor, focus?.targets ?? [], end);
      });
      zoomControls.appendChild(button);
    }
    host.appendChild(zoomControls);
  }

  function stepFn(dt) {
    if (finished) {
      if (settleFrames > 0) {
        game.step(dt);
        settleFrames--;
      }
      return;
    }
    input.update();
    game.step(dt);
  }

  function fitInitialView() {
    camera.fitWorld(game.level.world);
    if (finished) {
      renderer.frameCompletion();
      return;
    }
    // Leave initially visible ports outside the drag edge-pan zone.
    const zoomTop = zoomControls.offsetTop;
    const tray = looseHandles?.resize?.(compactView.matches, zoomTop);
    if (workArea) {
      if (compactView.matches) {
        camera.fitTouchBoard(portArea, tray?.top ?? zoomTop, tray ? game.level.ports : null, tray?.sideInset);
      } else camera.fitRegion(workArea);
    }
    fitted = host.clientWidth > 2 && host.clientHeight > 2;
  }

  function refreshLesson() {
    if (!isView && (courseHint || spec.courseGroup === 'research')) {
      hud.setLesson(puzzleHint(game));
      return;
    }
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
      if (mmCanvas) resizeMinimap();
      if (!fitted || focusWorkspace) fitInitialView();
    }
    focus?.update(now);
    const showHandles = compactView.matches && !finished && !input.state.selected
      && (input.state.mode === 'idle' || input.state.mode === 'press');
    const hiddenTags = looseHandles?.update(showHandles, currentMono());
    renderer.render(now, hiddenTags, focus?.targets);
    if (timed) hud.setTimer(formatMs((run?.totalMs ?? 0) + timer.elapsed(input.pendingSince)));
    if (mmCtx && !(layout === 'plugging' && compactView.matches)) mmMap = drawMinimap(mmCtx, mmW, mmH, game.level, camera, focus?.targets);
  }

  function confirmRunExit(action) {
    return !run.splits.length || window.confirm(action + ' ' + run.course.title + '? This will discard the run total. Stage records will be kept.');
  }

  function doReset() {
    if (finished) return; // let the result screen open after settling
    if (run && !confirmRunExit('Restart')) return;
    sfx('ui');
    if (run) return navigate('play', { run: startRun(run.course, run.mono), challenge });
    // deterministic levelGen → identical initial state on remount
    navigate('play', params);
  }

  function onWin(seatedAt) {
    timer.stop(seatedAt);
    const timeMs = timed ? Math.round(timer.elapsed()) : null;
    finished = true; // locks RESET/MENU/MONO for the settle window
    input.freeze();
    settleFrames = 30;
    const finale = spec.id === COURSE_LEVELS.at(-1).id;
    sfx(finale ? 'startup' : 'chime');
    host.classList.add('play-root--complete');
    picker?.hide();
    zoomControls.hidden = true;
    renderer.frameCompletion();

    const mono = startMono && !mixed;
    const precision = mode === 'practice' ? null : measurePrecision(spec, mode, game.stats, mono, game.cleanChain);
    // Storage falls back to tab memory on failure. The split snapshot holds
    // only the scores and checks, never a canvas or the previous level.
    let stageScore = null;
    let streak = null;
    if (day) {
      // A replay can still beat a shared target but cannot backfill a streak.
      if (day === utcDay()) {
        stageScore = recordDaily(spec, mono, timeMs);
        streak = dailyStreak(day);
      } else stageScore = { timeMs, label: 'DAILY REPLAY' };
    } else if (precision) {
      if (timed && !mixed) stageScore = recordStage(spec.id, mono, timeMs);
      else {
        markCleared(spec.id, mode, mono);
        if (timed) stageScore = { timeMs, label: 'UNRANKED' };
      }
      if (precision.perfect) savePerfect(spec.id, mode);
      if (game.cleanChain) saveBonus(spec.id, mono);
    }
    const updated = run && finishStage(run, spec, stageScore, precision);
    const runScore = updated && recordRun(updated);
    const persistent = !precision || isProgressPersistent();

    const result = { spec, mode, stageLabel, mono, mixed, stageScore, runScore, run: updated, precision, persistent, challenge, streak };
    const renderCard = () => {
      // An immediate skip must yield the same cable positions as the full sequence.
      while (settleFrames > 0) stepFn(1 / 60);
      return buildResultCard({ ...capturePair(game, currentMono(), settings.labels), ...result });
    };
    session.set({ lastResult: { ...result, renderCard } });

    const clearStatus = document.createElement('button');
    clearStatus.type = 'button';
    clearStatus.className = 'play-clear';
    const headline = document.createElement('span');
    const ready = document.createElement('small');
    const animate = renderer.animateEquipment;
    const summary = timeMs === null ? 'NEAT!' : 'NEAT! · ' + formatResult(runScore?.timeMs ?? timeMs);
    headline.textContent = summary;
    if (finale) {
      for (const name of ['POWER', 'DATA', 'INSTRUMENT']) {
        const check = document.createElement('span');
        check.textContent = '✓ ' + name;
        ready.appendChild(check);
      }
      if (animate) {
        headline.textContent = 'SYSTEM CHECK';
        ready.className = 'play-clear__checks';
        startupTimer = setTimeout(() => { headline.textContent = summary; }, BOOT_MS);
      }
    } else {
      ready.textContent = '✓ ALL SYSTEMS ONLINE ›';
    }
    clearStatus.append(headline, ready);
    clearStatus.setAttribute('aria-label', summary + ' · All systems online · Open results');
    host.appendChild(clearStatus);
    const showResult = () => {
      if (disposed || clearStatus.disabled) return;
      clearStatus.disabled = true;
      clearTimeout(resultTimer);
      navigate('result', { returnTo });
    };
    clearStatus.addEventListener('click', showResult);
    clearStatus.focus({ preventScroll: true });
    resultTimer = setTimeout(showResult, animate ? BOOT_MS + (finale ? 900 : 400) : 350);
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
      focus?.invalidate();
    }, 120);
  }

  return function dispose() {
    disposed = true;
    clearTimeout(resizeTimer);
    clearTimeout(noticeTimer);
    clearTimeout(startupTimer);
    clearTimeout(resultTimer);
    if (loop) loop.stop();
    if (input) input.dispose();
    if (renderer) renderer.dispose();
    window.removeEventListener('resize', onResize);
    if (window.visualViewport) window.visualViewport.removeEventListener('resize', onResize);
  };
}
