import { zoneAt, liftedWire } from '../engine/patchLeads.js';

function place(button, { x, y, w, h }) {
  const style = button.style;
  style.left = x + 'px';
  style.top = y + 'px';
  style.width = w + 'px';
  style.height = h + 'px';
}

// Native buttons supply accessible names and keyboard activation. Gestures
// remain previews until release, including a drag from a misplaced plug.
export function patchControls(surface, board, command, redraw) {
  const { spec } = board;
  let layout, press = null, drag = null, hover = null;
  function control(kind, id) {
    const button = surface.ownerDocument.createElement('button');
    button.type = 'button';
    button.className = 'patch__zone';
    button.addEventListener('pointerdown', e => {
      if (press || board.complete || e.button !== 0 || !e.isPrimary) return;
      const owner = kind === 'source' ? id : kind === 'input' ? board.owner(id) : -1;
      press = {
        button, id, kind, pointer: e.pointerId, start: performance.now(),
        x: e.clientX, y: e.clientY, lead: board.eligible(owner) ? owner : -1,
      };
      button.setPointerCapture(e.pointerId);
    });
    button.addEventListener('click', e => {
      if (e.detail === 0 && !press) command(kind, id, performance.now(), true);
    });
    surface.append(button);
    return button;
  }
  const sources = spec.leads.map((_, i) => control('source', i));
  const inputs = [];
  for (const i of spec.inputs) inputs[i] = control('input', i);
  const trays = spec.trays ? ['FIBER', 'COPPER'].map(id => control('tray', id)) : [];

  function refresh(keyboard = false) {
    const { selected, phase, complete } = board;
    for (const [i, lead] of spec.leads.entries()) {
      const port = board.routes[i];
      const at = port == null ? 'loose' : board.correct(i) ? 'connected' : 'misplaced at ' + spec.leads[port].input;
      const fastened = board.clipped.has(i);
      const src = sources[i], dest = inputs[i];
      const occupant = board.owner(i);
      const taking = phase === 'take' && !lead.needs.length;
      src.disabled = !board.eligible(i);
      src.setAttribute('aria-pressed', String(selected === i));
      src.setAttribute('aria-label', 'Plug ' + lead.out + ' · ' + lead.type + ' · ' + (fastened ? 'clipped' : at));
      dest.disabled = complete || (phase === 'take' && !taking) || (phase === 'tray' && fastened);
      dest.setAttribute('aria-label', taking ? 'Take ' + lead.input : 'Input ' + lead.input + ' · ' +
        (occupant < 0 ? lead.type + ' · open' : spec.leads[occupant].out + (occupant === i ? ' · linked' : ' · misplaced')));
    }
    for (const [i, tray] of trays.entries()) {
      tray.hidden = phase !== 'tray';
      tray.setAttribute('aria-label', i ? 'Copper tray' : 'Fiber tray');
    }
    if (layout) position();
    if (!keyboard || complete) return;
    let next;
    if (phase === 'take') next = inputs[spec.inputs[0]];
    else if (selected != null && phase === 'tray') next = trays[0];
    // Move straight down to the same physical column. Players still
    // choose the correct jack with the arrow keys on a crossed board.
    else if (selected != null) next = inputs[spec.inputs[selected]];
    else next = sources.find((s, i) => !s.disabled && (!board.correct(i) || phase === 'tray'));
    next?.focus({ preventScroll: true });
  }

  function position() {
    const clipping = board.phase === 'tray';
    for (let i = 0; i < sources.length; i++) {
      const box = layout.sources[i].box;
      place(sources[i], clipping && !layout.staggered ? { ...box, h: layout.trays[0].y - box.y - 1 } : box);
      const dest = layout.inputs[i];
      place(inputs[i], board.phase === 'take' ? dest.takeBox : dest.box);
    }
    trays.forEach((button, i) => place(button, layout.trays[i]));
  }

  function move(e) {
    if (!press || press.pointer !== e.pointerId) return;
    const threshold = e.pointerType === 'touch' ? 10 : 5;
    if (!drag && Math.hypot(e.clientX - press.x, e.clientY - press.y) < threshold) return;
    if (!drag && press.lead < 0) { press.moved = true; return; }
    const { left, top } = surface.getBoundingClientRect();
    const x = e.clientX - left, y = e.clientY - top;
    if (!drag) {
      drag = { i: press.lead, wire: liftedWire(board, layout, press.lead) };
      surface.classList.add('patch__bay--drag');
    }
    drag.x = Math.max(0, Math.min(layout.w, x));
    drag.y = Math.max(0, Math.min(layout.h, y));
    if (board.phase === 'tray') {
      const tray = zoneAt(layout.trays, x, y);
      hover = layout.trays[tray]?.type ?? null;
    } else {
      const index = zoneAt(layout.inputs.map(p => p.box), x, y);
      hover = index < 0 ? null : index;
    }
    redraw();
  }

  function clearGesture() {
    const current = press;
    press = drag = hover = null;
    surface.classList.remove('patch__bay--drag');
    if (current?.button.hasPointerCapture(current.pointer)) current.button.releasePointerCapture(current.pointer);
  }

  function releasedInside(button, e) {
    const { left, top, right, bottom } = button.getBoundingClientRect();
    return e.clientX >= left && e.clientX < right && e.clientY >= top && e.clientY < bottom;
  }

  function up(e) {
    if (!press || press.pointer !== e.pointerId) return;
    move(e);
    const { button, kind, id, lead, start, moved } = press;
    const dragged = drag != null, target = hover;
    clearGesture();
    // Charge the entire last drag (or press) through pointer release.
    const released = performance.now();
    if (dragged && target != null) {
      if (board.selected !== lead) command('source', lead, start, false);
      command(board.phase === 'tray' ? 'tray' : 'input', target, released, false);
    } else if (!dragged && (!moved || releasedInside(button, e))) {
      // A wobble on a socket, TAKE or a tray can still end on the same control.
      command(kind, id, kind === 'source' ? start : released, false);
    } else redraw();
  }

  function cancel(e) {
    if (!press || press.pointer !== e.pointerId) return;
    clearGesture();
    redraw();
  }

  function arrows(e) {
    if (!e.key.startsWith('Arrow') || press) return;
    const rows = [sources, trays, spec.inputs.map(i => inputs[i])]
      .map(row => row.filter(b => !b.disabled && !b.hidden)).filter(row => row.length);
    const row = rows.findIndex(group => group.includes(e.target));
    if (row === -1) return;
    const i = rows[row].indexOf(e.target);
    e.preventDefault();
    const delta = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      const peers = rows[row];
      peers[(i + delta + peers.length) % peers.length].focus();
    } else {
      const group = rows[(row + delta + rows.length) % rows.length];
      group[Math.min(i, group.length - 1)].focus();
    }
  }

  surface.addEventListener('pointermove', move);
  surface.addEventListener('pointerup', up);
  surface.addEventListener('lostpointercapture', cancel);
  surface.addEventListener('pointercancel', cancel);
  surface.addEventListener('keydown', arrows);
  refresh();

  return {
    refresh,
    resize(value) { clearGesture(); layout = value; position(); },
    step() { drag?.wire.step(drag.x, drag.y); },
    get drag() { return drag; },
    get hover() { return hover; },
    get pressing() { return !!press; },
    get pendingSince() { return drag ? press.start : null; },
    clearGesture,
  };
}
