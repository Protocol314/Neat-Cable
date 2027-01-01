import { CONNECTORS } from '../config/connectors.js';
import { isEndCorrect } from '../game/winCheck.js';
import { connectorButton } from './looseHandles.js';
import { pendingPage, plugTrayLayout } from './plugTrayLayout.js';
import '../styles/plug-tray.css';

/** In Plugging either end can take either socket. Keep both controls in the
 * same place while the physical cable uncoils, even when a plug moves offscreen. */
export function createPlugTray(host, game, camera, input, tags) {
  const picker = host.querySelector('.connection-picker');
  const summary = picker.querySelector('summary');
  const listLabel = summary.textContent;
  const tray = document.createElement('div');
  tray.className = 'plug-tray';
  tray.setAttribute('role', 'group');
  tray.setAttribute('aria-label', 'Cable ends');
  host.appendChild(tray);
  const cables = game.level.cables;
  const hiddenTags = new Set(cables.flatMap(cable => cable.ends));
  const pairs = cables.map((cable, index) => {
    const pair = document.createElement('div');
    pair.className = 'plug-pair';
    const heading = document.createElement('div');
    const number = document.createElement('b');
    number.textContent = 'C' + (index + 1);
    const label = document.createElement('span');
    heading.append(number, label);
    const buttons = cable.ends.map((_, end) => connectorButton(input, cable, end));
    pair.append(heading, ...buttons);
    tray.appendChild(pair);
    return { pair, label, buttons };
  });

  let layout, lastMono;
  let page = 0;
  let lastCable = null;
  let dirty = true;
  const navigation = document.createElement('div');
  navigation.className = 'plug-pair plug-pages';
  const counter = document.createElement('div');
  counter.setAttribute('aria-live', 'polite');
  navigation.appendChild(counter);
  for (const step of [-1, 1]) {
    const button = document.createElement('button');
    button.type = 'button';
    button.setAttribute('aria-label', step < 0 ? 'Previous cables' : 'Next cables');
    button.textContent = step < 0 ? '‹' : '›';
    button.addEventListener('click', () => {
      page = (page + step + layout.pages) % layout.pages;
      renderPage();
    });
    navigation.appendChild(button);
  }
  tray.appendChild(navigation);

  function resize(compact, zoomTop) {
    if (!compact) {
      layout = null;
      summary.textContent = listLabel;
      summary.setAttribute('aria-label', listLabel);
      host.classList.remove('play-root--stack-zoom');
      return;
    }
    const anchor = input.state.selected?.cable ?? input.state.grabbed?.cable;
    const first = page * (layout?.size ?? 0);
    const recent = cables.indexOf(anchor ?? lastCable);
    const keep = anchor || (layout && recent >= first && recent < first + layout.size);
    layout = plugTrayLayout(camera.vw, camera.vh, cables.length, zoomTop);
    host.classList.toggle('play-root--stack-zoom', layout.stackZoom);
    const { inline, left, top, columns, rows, size, pages, pairWidth, pairHeight, gap } = layout;
    page = Math.floor((keep ? recent : first) / size);
    summary.textContent = inline ? 'List' : listLabel;
    summary.setAttribute('aria-label', inline ? 'List · ' + listLabel : listLabel);
    tray.style.left = left + 'px';
    tray.style.top = top + 'px';
    tray.style.gridTemplateColumns = `repeat(${columns}, ${pairWidth}px)`;
    tray.style.gridTemplateRows = `repeat(${rows}, ${pairHeight}px)`;
    tray.style.gap = gap + 'px';
    navigation.hidden = pages === 1;
    dirty = true;
    return layout;
  }

  function renderPage() {
    const first = page * layout.size;
    counter.textContent = 'PAGE ' + (page + 1) + '/' + layout.pages;
    pairs.forEach(({ pair, label, buttons }, i) => {
      pair.hidden = i < first || i >= first + layout.size;
      if (pair.hidden) return;
      const cable = cables[i];
      const type = CONNECTORS[cable.type].label;
      const targets = tags ? game.remainingTargets(cable).map(port => port.label) : [];
      pair.style.setProperty('--wire', lastMono ? '#abb4c0' : cable.color);
      label.textContent = targets.length === 1 ? '→ ' + targets[0] : targets.join('·') || type;
      buttons.forEach((button, end) => {
        const seated = game.portsById.get(cable.ends[end].seatedPortId);
        const correct = isEndCorrect(cable, end, game.portsById);
        button.disabled = !!seated;
        button.classList.toggle('is-wrong', !!seated && !correct);
        button.textContent = seated ? (correct ? '✓ ' : '× ') + seated.label : String(end + 1);
        const detail = seated ? (correct ? ', connected to ' : ', misplaced at ') + seated.label
          : targets.length ? ', target ' + targets.join(' or ') : '';
        button.setAttribute('aria-label', `Cable ${i + 1}, ${type}, end ${end + 1}${detail}`);
      });
    });
  }

  return {
    resize,
    invalidate() { dirty = true; },
    update(visible, mono) {
      tray.hidden = !layout || !visible || picker.open;
      if (!layout) return null;
      lastCable = input.state.selected?.cable ?? input.state.grabbed?.cable ?? lastCable;
      if (tray.hidden) return hiddenTags;
      if (dirty || lastMono !== mono) {
        const solved = cables.map(cable => cable.ends.every((_, end) => isEndCorrect(cable, end, game.portsById)));
        page = pendingPage(layout, page, solved);
        lastMono = mono;
        renderPage();
        dirty = false;
      }
      return hiddenTags;
    },
  };
}
