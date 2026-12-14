import { navigate } from '../router.js';
import { CABLE_COLORS, segControl } from '../segControl.js';
import { session, setMonochrome } from '../../game/store.js';
import { RUNS, startRun } from '../../game/runs.js';
import { getRunBest } from '../../storage/progress.js';
import { formatResult } from '../../game/timer.js';
import { sfx } from '../../audio/sfx.js';
import '../../styles/runs.css';

export function mount(root, { focusRun } = {}) {
  const screen = document.createElement('div');
  screen.className = 'screen';
  const panel = document.createElement('div');
  panel.className = 'runs';
  const top = document.createElement('div');
  top.className = 'lvsel__top';
  const menu = document.createElement('button');
  menu.className = 'btn btn--ghost btn--small';
  menu.textContent = '← MENU';
  menu.addEventListener('click', () => { sfx('ui'); navigate('menu'); });
  const heading = document.createElement('h1');
  heading.className = 'lvsel__heading';
  heading.textContent = 'TIME ATTACK';
  const palette = segControl('Cable Color', CABLE_COLORS, session.get().monochrome ? 'mono' : 'color', (v) => {
    setMonochrome(v === 'mono');
    refresh();
  });
  top.append(menu, heading, palette);

  const hint = document.createElement('p');
  hint.textContent = 'Play consecutive Cleaning stages. Only time from your first move to the last connection counts on each stage.';
  const list = document.createElement('div');
  list.className = 'runs__list';
  const note = document.createElement('p');
  note.textContent = 'Cable color stays fixed for the run. RESTART returns to the first stage of the run.';
  panel.append(top, hint, list, note);
  screen.append(panel);
  root.append(screen);

  function refresh() {
    const mono = session.get().monochrome;
    list.replaceChildren();
    for (const course of RUNS) {
      const button = document.createElement('button');
      button.className = 'run-entry';
      button.dataset.run = course.id;
      const name = document.createElement('b');
      name.textContent = course.title;
      const range = document.createElement('span');
      range.textContent = 'COURSE ' + course.range;
      const track = document.createElement('div');
      track.className = 'run-entry__track';
      track.setAttribute('aria-hidden', 'true');
      for (const section of RUNS.slice(0, 4)) {
        const segment = document.createElement('i');
        if (course.levels.includes(section.levels[0])) segment.className = 'active';
        track.append(segment);
      }
      const score = document.createElement('span');
      score.className = 'run-entry__score';
      const best = getRunBest(course, mono);
      score.textContent = best == null ? 'START ›' : 'BEST ' + formatResult(best);
      button.append(name, range, score, track);
      button.addEventListener('click', () => {
        sfx('ui');
        navigate('play', { run: startRun(course, mono) });
      });
      list.append(button);
    }
  }
  refresh();
  const focus = [...list.children].find(b => b.dataset.run === focusRun);
  (focus || menu).focus();
  return () => {};
}
