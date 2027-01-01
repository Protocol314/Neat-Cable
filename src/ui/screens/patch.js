import { navigate } from '../router.js';
import { session } from '../../game/store.js';
import { getPatchBoard } from '../../config/workshops.js';
import { createPatchBoard, trayFor } from '../../game/patchBoard.js';
import { createTimer, formatMs, formatResult } from '../../game/timer.js';
import { patchLayout } from '../../engine/patchLeads.js';
import { liveDeck } from '../../render/workshopDeck.js';
import { drawPatchBay, patchSnapshot } from '../../render/patchBay.js';
import { getSettings, updateSettings, recordPatch, isProgressPersistent } from '../../storage/progress.js';
import { sfx, setSoundEnabled } from '../../audio/sfx.js';
import { createPatchSynth } from '../../audio/patchSynth.js';
import { buildResultCard } from '../shareCard.js';
import { patchControls } from '../patchControls.js';
import '../../styles/workshops.css';

function element(tag, cls, text) {
  const el = document.createElement(tag);
  el.className = cls;
  if (text != null) el.textContent = text;
  return el;
}

function button(text, action) {
  const el = element('button', 'btn btn--small', text);
  el.addEventListener('click', action);
  return el;
}

function instruction(board) {
  const { spec, selected, phase } = board;
  const lead = spec.leads[selected];
  if (phase === 'done') return 'All systems online.';
  if (phase === 'take') return 'Which input carries ' + spec.leads[spec.take].out + '? Press TAKE on that input.';
  if (phase === 'tray') {
    return lead ? lead.out + ' · ' + lead.type + ' → ' + trayFor(lead) + ' tray'
      : 'Select each output and clip it into the right tray.';
  }
  if (lead) {
    const owner = board.owner(selected);
    if (owner === selected) return lead.out + ' → ' + lead.input + ' · Linked';
    if (owner !== -1) return lead.input + ' is occupied by ' + spec.leads[owner].out + '. Free it first.';
    return lead.out + ' → ' + lead.input + ' · ' + lead.type;
  }
  if (board.routes.some((port, i) => port != null && port !== i)) {
    const open = spec.leads.some((_, i) => board.routes[i] != null && board.owner(i) < 0);
    return open ? 'Move a plug marked ! to its free input.' : 'Select a plug marked ! and press Unplug to free its input.';
  }
  return 'Drag a plug to its input, or tap a plug and then an input.';
}

export function mount(root, params = {}) {
  const { challenge } = params;
  const spec = challenge?.spec ?? getPatchBoard(params.id);
  if (!spec?.workshop) { navigate('workshops'); return; }
  const mono = challenge?.mono ?? params.mono ?? session.get().monochrome;
  const board = createPatchBoard(spec);
  const clock = createTimer();
  const settings = getSettings();
  const synth = spec.workshop === 'synth' ? createPatchSynth(spec) : null;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const host = element('div', 'patch');
  host.style.setProperty('--room', spec.accent);
  document.title = spec.title + ' · ' + spec.roomTitle + ' · Neat-Cable';

  const header = element('header', 'patch__head');
  const back = button('MENU', () => {
    sfx('ui');
    navigate('workshops', { focusId: spec.id });
  });
  const title = element('div', 'patch__name');
  title.append(element('span', '', spec.code + ' · ' + spec.roomTitle), element('h1', '', spec.title));
  const progress = element('span', 'patch__progress');
  const timer = element('strong', 'timer', formatMs(0));
  const reset = button('RESET', resetBoard);
  header.append(back, title, progress, timer, reset);

  const body = element('main', 'patch__body');
  const goal = element('div', 'patch__brief');
  const brief = element('p', '', spec.brief);
  const badge = element('span', 'patch__mode', mono ? 'MONO' : 'COLOR');
  if (challenge) badge.textContent = (challenge.targetMs == null ? 'CHALLENGE' : 'BEAT ' + formatResult(challenge.targetMs))
    + ' · ' + badge.textContent;
  goal.append(badge, brief);

  const deck = element('canvas', 'patch__deck');
  deck.setAttribute('aria-hidden', 'true');
  const paintDeck = liveDeck(deck, spec);
  const bay = element('div', 'patch__bay');
  bay.setAttribute('role', 'group');
  bay.setAttribute('aria-label', 'Patch cables');
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  const g = canvas.getContext('2d');
  bay.append(canvas);
  const footer = element('div', 'patch__footer');
  const status = element('p', 'patch__status');
  status.setAttribute('role', 'status');
  const unplug = button('Unplug', e => act('unplug', null, performance.now(), !e.detail));
  const cancel = button('Cancel', () => act('cancel'));
  const results = button('Results →', showResult);
  results.classList.add('btn--primary');
  const sound = button('', () => {
    settings.sound = !settings.sound;
    updateSettings({ sound: settings.sound });
    setSoundEnabled(settings.sound);
    soundLabel();
    if (!settings.sound) synth.stop();
    else { sfx('ui'); synth.sync(signals, false); }
  });
  function soundLabel() {
    sound.textContent = settings.sound ? 'Sound on' : 'Sound off';
    sound.setAttribute('aria-pressed', String(settings.sound));
  }
  soundLabel();
  footer.append(status, unplug, cancel, results);
  if (synth) footer.append(sound);
  body.append(goal, deck, bay, footer);
  host.append(header, body);
  root.append(host);

  let layout, frame = 0, lastTime = -Infinity, lastStep = 0;
  let selectionTime = null, warning = null, messageTimer, resultTimer;
  let disposed = false, sent = false;
  let signals = board.signals();
  const controls = patchControls(bay, board, act, draw);
  function draw() {
    if (!layout || disposed) return;
    drawPatchBay(g, board, layout, mono, { drag: controls.drag, hover: controls.hover, warning });
  }
  function resize() {
    const w = bay.clientWidth, h = bay.clientHeight;
    if (!w || !h) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    g.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
    layout = patchLayout(spec, w, h);
    controls.resize(layout);
    draw();
  }
  function animate(now) {
    if (disposed) return;
    if (!board.complete) {
      const elapsed = formatMs(clock.elapsed(controls.pendingSince ?? selectionTime));
      if (timer.textContent !== elapsed) timer.textContent = elapsed;
    }
    if (controls.drag) {
      for (let k = 0; k < 4 && lastStep < now; k++) {
        controls.step();
        lastStep += 1000 / 60;
      }
      draw();
    } else lastStep = now;
    if (now - lastTime > 1000 / 20 && !reduced.matches && signals.some(Boolean)) {
      const step = settings.sound && synth ? synth.step() : Math.floor(now / 136) % 16;
      paintDeck(signals, board.complete, now, step);
      lastTime = now;
    }
    frame = requestAnimationFrame(animate);
  }

  function refresh(keyboard, message, failed = false) {
    const { selected, complete, phase } = board;
    const count = phase === 'tray' ? board.clipped.size : board.linked;
    progress.textContent = (phase === 'tray' ? 'CLIP ' : '') + count + '/' + spec.cableCount;
    status.textContent = message || instruction(board);
    status.classList.toggle('patch__status--error', failed);
    status.classList.toggle('patch__status--done', complete);
    unplug.hidden = phase !== 'patch' || selected == null || board.routes[selected] == null;
    cancel.hidden = selected == null;
    sound.hidden = complete;
    reset.disabled = back.disabled = complete;
    results.hidden = !complete;
    controls.refresh(keyboard);
    signals = board.signals();
    paintDeck(signals, complete, 0, 0);
    draw();
    clearTimeout(messageTimer);
    if (message && !complete) {
      messageTimer = setTimeout(() => {
        warning = null;
        status.classList.remove('patch__status--error');
        status.textContent = instruction(board);
        draw();
      }, 1700);
    }
  }

  function act(kind, id, at = performance.now(), keyboard = false) {
    if (disposed || board.complete || controls.pressing) return;
    warning = null;
    if (kind === 'input' && board.phase === 'take') kind = 'take';
    if (kind === 'input' && (board.selected == null || board.phase === 'tray')) {
      const owner = board.owner(id);
      if (owner < 0) return refresh(false, 'Pick the ' + spec.leads[id].out + ' plug first.');
      id = owner;
      kind = 'source';
    }
    if (kind === 'source' || kind === 'cancel') {
      if (kind === 'cancel') board.cancel();
      else if (!board.select(id)) return;
      selectionTime = board.selected == null ? null : at;
      if (selectionTime != null) sfx('pick');
      refresh(keyboard);
      return;
    }
    const selected = board.selected;
    const result = kind === 'input' ? board.connect(id) : kind === 'take' ? board.take(id)
      : kind === 'tray' ? board.clip(id) : board.unplug() ? 'unplugged' : 'idle';
    if (result === 'idle') return;
    if (result === 'occupied') {
      const occupant = board.owner(id);
      sfx('dull');
      return refresh(false, spec.leads[id].input + ' is occupied by ' + spec.leads[occupant].out + '.', true);
    }
    clock.start(selectionTime ?? at);
    selectionTime = null;
    if (result === 'wrong') {
      sfx('reject');
      if (kind === 'input' || kind === 'take') warning = id;
      const hint = kind === 'take' ? 'That is ' + spec.leads[id].out + '. Take ' + spec.leads[spec.take].out + ' instead.'
        : kind === 'tray' ? 'Wrong tray. ' + instruction(board)
        : 'Wrong input. ' + instruction(board);
      return refresh(false, hint, true);
    }
    if (board.complete) {
      clock.stop(at);
      finish();
      return;
    }
    sfx(result === 'unplugged' ? 'pop' : 'click');
    const statusText = result === 'linked' && board.phase === 'patch' && spec.leads[selected].needs.length
      && !board.signals()[selected] ? 'Connected. Waiting for the upstream signal.' : '';
    refresh(keyboard, statusText);
    if (synth) synth.sync(signals, false);
  }

  function finish() {
    const timeMs = Math.round(clock.elapsed());
    const precision = board.precision(mono);
    const stageScore = recordPatch(spec, mono, timeMs, precision.perfect);
    const result = { spec, mode: 'patch', mono, stageScore, precision, challenge, persistent: isProgressPersistent() };
    session.set({ lastResult: { ...result, renderCard() {
      return buildResultCard({ ...result,
        beforeCanvas: patchSnapshot(createPatchBoard(spec), mono), playCanvas: patchSnapshot(board, mono),
      });
    } } });
    timer.textContent = formatMs(timeMs);
    refresh(false, 'NEAT! · ' + formatResult(timeMs));
    results.focus({ preventScroll: true });
    const musicMs = synth?.sync(signals, true);
    if (!musicMs) sfx('chime');
    resultTimer = setTimeout(showResult, musicMs || (reduced.matches ? 450 : 1350));
  }
  function showResult() {
    if (!board.complete || disposed || sent) return;
    sent = true;
    navigate('result');
  }
  function resetBoard() {
    if (board.complete || disposed) return;
    sfx('ui');
    navigate('patch', params);
  }
  function onKey(e) {
    if (e.altKey || e.ctrlKey || e.metaKey || e.repeat || board.complete) return;
    if (e.key === 'Escape') {
      controls.clearGesture();
      act('cancel');
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      act('unplug', null, performance.now(), true);
    } else if (e.key.toLowerCase() === 'r') resetBoard();
  }
  function visibility() {
    if (document.hidden) {
      controls.clearGesture();
      synth?.stop();
    } else if (!board.complete) {
      draw();
      synth?.sync(signals, false);
    }
  }
  const observer = new ResizeObserver(resize);
  observer.observe(bay);
  resize();
  refresh(false);
  window.addEventListener('keydown', onKey);
  document.addEventListener('visibilitychange', visibility);
  frame = requestAnimationFrame(animate);

  return () => {
    disposed = true;
    observer.disconnect();
    cancelAnimationFrame(frame);
    clearTimeout(messageTimer);
    clearTimeout(resultTimer);
    controls.clearGesture();
    synth?.stop();
    window.removeEventListener('keydown', onKey);
    document.removeEventListener('visibilitychange', visibility);
    if (!sent && session.get().lastResult?.spec === spec) session.set({ lastResult: null });
  };
}
