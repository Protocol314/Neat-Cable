import { version } from '../../../package.json';
import { navigate } from '../router.js';
import { courseProgress } from '../../storage/progress.js';
import { cablePath, strokeCableStack } from '../../render/drawCable.js';
import { CABLE_PALETTE } from '../../config/palette.js';
import { COURSE_LEVELS } from '../../config/levels.js';
import { sfx } from '../../audio/sfx.js';

const WEB_VERSION = 'v' + version;
const introStages = COURSE_LEVELS.filter((level) => level.intro);

/**
 * Main menu with procedural cable art, play, and settings.
 */

/**
 * @param {HTMLElement} root
 * @returns {() => void} dispose
 */
export function mount(root) {
  const screen = document.createElement('div');
  screen.className = 'screen menu';
  root.appendChild(screen);

  const logo = document.createElement('canvas');
  logo.className = 'menu__logo-canvas';
  logo.width = 1120;
  logo.height = 300;
  drawHero(logo);

  const title = document.createElement('h1');
  title.className = 'menu__title';
  const hyphen = document.createElement('em');
  hyphen.textContent = '-';
  title.append('NEAT', hyphen, 'CABLE');

  const tag = document.createElement('p');
  tag.className = 'menu__tag';
  tag.textContent = 'Untangle the cables. Bring every device online.';

  const buttons = document.createElement('div');
  buttons.className = 'menu__buttons';
  const play = btn('PLAY', 'btn btn--primary', () => {
    sfx('ui');
    const current = courseProgress();
    const level = COURSE_LEVELS.find(({ id }) => !current.isCourseCleared(id));
    if (level) navigate('play', { levelId: level.id, mode: 'cleaning' });
    else navigate('levelSelect');
  });
  const levels = btn('LEVELS', 'btn', () => { sfx('ui'); navigate('levelSelect'); });
  buttons.append(play);
  if (introStages.length) {
    buttons.append(btn('PRACTICE', 'btn', () => {
      sfx('ui');
      navigate('play', { levelId: introStages[0].id, mode: 'practice' });
    }));
  }
  const settings = btn('SETTINGS', 'btn', () => { sfx('ui'); navigate('settings'); });
  const runs = btn('TIME ATTACK', 'btn', () => { sfx('ui'); navigate('runs'); });
  const daily = btn('DAILY CHALLENGE', 'btn menu__daily', () => { sfx('ui'); navigate('daily'); });
  const workshops = btn('WORKSHOPS', 'btn menu__workshops', () => { sfx('ui'); navigate('workshops'); });
  buttons.append(levels, runs, daily, workshops, settings);

  const prog = document.createElement('div');
  prog.className = 'menu__progress';
  const progress = courseProgress();
  const cleared = COURSE_LEVELS.filter(({ id }) => progress.isCourseCleared(id)).length;
  prog.textContent = `COURSE ${cleared} / ${COURSE_LEVELS.length} CLEARED`;

  screen.append(logo, title, tag, buttons, prog, buildFooter());
  play.focus();
  return () => {};
}

/** Copyright, release notes, and the developer's GitHub profile. */
function buildFooter() {
  const footer = document.createElement('footer');
  footer.className = 'menu__footer';

  const copy = document.createElement('span');
  copy.textContent = '© Neat-Cable 2026';

  const release = document.createElement('a');
  release.className = 'menu__version';
  release.href = `https://github.com/Protocol314/Neat-Cable/releases/tag/${WEB_VERSION}`;
  release.textContent = WEB_VERSION;
  release.setAttribute('aria-label', `${WEB_VERSION} release notes`);

  const gh = document.createElement('a');
  gh.className = 'menu__gh';
  gh.href = 'https://github.com/Protocol314';
  gh.setAttribute('aria-label', 'Protocol314 on GitHub');
  gh.title = 'Protocol314';
  const svgNamespace = 'http://www.w3.org/2000/svg';
  const icon = document.createElementNS(svgNamespace, 'svg');
  icon.setAttribute('viewBox', '0 0 16 16');
  icon.setAttribute('width', '16');
  icon.setAttribute('height', '16');
  icon.setAttribute('aria-hidden', 'true');
  const mark = document.createElementNS(svgNamespace, 'path');
  mark.setAttribute('fill', 'currentColor');
  mark.setAttribute('d', 'M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.012 8.012 0 0 0 16 8c0-4.42-3.58-8-8-8z');
  icon.appendChild(mark);
  gh.appendChild(icon);
  gh.addEventListener('click', (e) => {
    // Only plain left clicks use the veil. New tabs use native behavior.
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    sfx('ui');
    leaveTo(gh.href);
  });

  footer.append(copy, release, gh);
  return footer;
}

/** Short veil fade, then navigate. */
function leaveTo(url) {
  const veil = document.createElement('div');
  veil.className = 'page-leave';
  document.body.appendChild(veil);
  requestAnimationFrame(() => veil.classList.add('on'));
  setTimeout(() => { window.location.href = url; }, 230);
  // if navigation never happens (offline, blocked), don't stay veiled
  setTimeout(() => veil.remove(), 4000);
}

// Remove the opaque veil when the browser restores the page from its cache.
window.addEventListener('pageshow', (e) => {
  if (e.persisted) {
    document.querySelectorAll('.page-leave').forEach((n) => n.remove());
  }
});

function btn(text, cls, onClick) {
  const b = document.createElement('button');
  b.className = cls;
  b.textContent = text;
  b.addEventListener('click', onClick);
  return b;
}

/** Three crossing cables drawn with the in-game stroke stack. */
function drawHero(canvas) {
  const g = canvas.getContext('2d');
  const W = canvas.width / 2, H = canvas.height / 2;
  g.scale(2, 2);
  g.clearRect(0, 0, W, H);

  const specs = [
    { color: CABLE_PALETTE[1], amp: 34, phase: 0.4, yc: H * 0.36, gauge: 9 },
    { color: CABLE_PALETTE[4], amp: 46, phase: 2.6, yc: H * 0.55, gauge: 8 },
    { color: CABLE_PALETTE[3], amp: 30, phase: 4.4, yc: H * 0.68, gauge: 7 },
  ];
  for (const s of specs) {
    const pts = [];
    const n = 26;
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      const x = 30 + t * (W - 60);
      const y = s.yc
        + Math.sin(t * Math.PI * 2.2 + s.phase) * s.amp
        + Math.sin(t * Math.PI * 5.1 + s.phase * 2) * s.amp * 0.22;
      pts.push({ x, y });
    }
    strokeCableStack(g, cablePath(pts), s.gauge, s.color);
  }
}
