import { sfx } from '../audio/sfx.js';

export const CABLE_COLORS = [{ id: 'color', label: 'COLOR' }, { id: 'mono', label: 'MONO' }];

export function segControl(label, options, active, onPick) {
  const seg = document.createElement('div');
  seg.className = 'seg';
  seg.setAttribute('role', 'group');
  seg.setAttribute('aria-label', label);

  function sync(selected) {
    for (const button of seg.querySelectorAll('button')) {
      const pressed = button.value === selected;
      button.classList.toggle('on', pressed);
      button.setAttribute('aria-pressed', String(pressed));
    }
  }

  for (const option of options) {
    const button = document.createElement('button');
    button.type = 'button';
    button.value = option.id;
    button.textContent = option.label;
    button.addEventListener('click', () => {
      sfx('ui');
      sync(option.id);
      onPick(option.id);
    });
    seg.appendChild(button);
  }
  sync(active);
  return seg;
}
