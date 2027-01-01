import { WORKSHOPS } from '../../config/workshops.js';
import { navigate } from '../router.js';
import { session, setMonochrome } from '../../game/store.js';
import { formatResult } from '../../game/timer.js';
import { patchBest, patchPerfect } from '../../storage/progress.js';
import { CABLE_COLORS, segControl } from '../segControl.js';
import { sfx } from '../../audio/sfx.js';
import { deckStill, DECK_W, DECK_H } from '../../render/workshopDeck.js';
import '../../styles/workshops.css';

let scrollTop = 0;

function element(tag, cls, text) {
  const node = document.createElement(tag);
  node.className = cls;
  if (text != null) node.textContent = text;
  return node;
}

function cover(spec) {
  const canvas = element('canvas', 'shop__cover');
  canvas.width = DECK_W;
  canvas.height = DECK_H;
  canvas.setAttribute('aria-hidden', 'true');
  deckStill(canvas.getContext('2d'), spec, spec.leads.map(() => true), true);
  return canvas;
}

export function mount(root, { focusId } = {}) {
  const screen = element('div', 'screen shops');
  const inner = element('div', 'screen__inner');
  const head = element('header', 'shops__head');
  const back = element('button', 'btn btn--ghost btn--small', '← MENU');
  back.addEventListener('click', () => { sfx('ui'); navigate('menu'); });
  const title = element('h1', 'lvsel__heading', 'WORKSHOPS');
  const count = element('span', 'shops__count');
  const palette = segControl('Cable Color', CABLE_COLORS, session.get().monochrome ? 'mono' : 'color', value => {
    setMonochrome(value === 'mono');
    refresh();
  });
  head.append(back, title, count, palette);
  inner.append(head);
  const entries = [];
  for (const room of WORKSHOPS) {
    const row = element('section', 'shop');
    row.style.setProperty('--room', room.accent);
    const info = element('div', 'shop__info');
    const boards = element('div', 'shop__boards');
    for (const spec of room.boards) {
      const button = element('button', 'shop__start');
      const code = element('span', 'shop__code', spec.code);
      const label = element('span', 'shop__label', spec.title);
      const score = element('span', 'shop__best');
      button.append(code, label, score);
      button.addEventListener('click', () => {
        sfx('ui');
        navigate('patch', { id: spec.id, mono: session.get().monochrome });
      });
      entries.push({ spec, button, score, code });
      boards.append(button);
    }
    info.append(element('h2', '', room.title), element('p', '', room.description), boards);
    row.append(cover(room.boards[1]), info);
    inner.append(row);
  }
  inner.append(element('p', 'shops__note', 'Timed separately from the course. For ★ PERFECT NEAT, use MONO and finish in the fewest moves without a mistake.'));
  screen.append(inner);
  root.append(screen);
  refresh();

  function refresh() {
    const { monochrome } = session.get();
    let cleared = 0;
    for (const { spec, button, score, code } of entries) {
      const best = patchBest(spec, monochrome);
      const done = best != null || patchBest(spec, !monochrome) != null;
      if (done) cleared++;
      const perfect = monochrome && patchPerfect(spec);
      code.textContent = spec.code + (perfect ? ' ★' : done ? ' ✓' : '');
      score.textContent = best == null ? spec.cableCount + ' CABLES ›' : formatResult(best);
      button.classList.toggle('shop__start--done', best != null);
    }
    count.textContent = cleared + ' / ' + entries.length + ' CLEARED';
  }

  const focused = entries.find(({ spec }) => spec.id === focusId);
  if (focused) {
    screen.scrollTop = scrollTop;
    focused.button.focus({ preventScroll: true });
    focused.button.scrollIntoView({ block: 'nearest' });
  } else back.focus({ preventScroll: true });
  return () => { scrollTop = screen.scrollTop; };
}
