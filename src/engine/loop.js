/**
 * Fixed-timestep game loop (Technical Whitepaper §4.2).
 * Physics steps at exactly 60 Hz regardless of display refresh; rendering
 * happens once per animation frame. The 100 ms accumulator clamp prevents a
 * spiral of catch-up steps when the tab regains visibility.
 */

const STEP = 1000 / 60;
const MAX_CATCHUP_STEPS = 8;

/**
 * @param {(dt: number) => void} stepFn physics step, dt in seconds (1/60)
 * @param {(now: number) => void} renderFn
 */
export function createLoop(stepFn, renderFn) {
  let acc = 0, last = 0, raf = 0, running = false;

  function frame(now) {
    if (!running) return;
    acc += Math.min(now - last, 100); // 100ms clamp: no runaway after tab return
    last = now;
    let n = 0;
    while (acc >= STEP && n < MAX_CATCHUP_STEPS) {
      stepFn(STEP / 1000);
      acc -= STEP;
      n++;
    }
    if (n === MAX_CATCHUP_STEPS) acc = 0; // shed the backlog instead of spiraling
    renderFn(now);
    raf = requestAnimationFrame(frame);
  }

  function onVisibility() {
    if (!running) return;
    if (document.hidden) {
      cancelAnimationFrame(raf);
    } else {
      last = performance.now();
      raf = requestAnimationFrame(frame);
    }
  }

  return {
    start() {
      if (running) return;
      running = true;
      last = performance.now();
      acc = 0;
      document.addEventListener('visibilitychange', onVisibility);
      raf = requestAnimationFrame(frame);
    },
    stop() {
      if (!running) return;
      running = false;
      cancelAnimationFrame(raf);
      document.removeEventListener('visibilitychange', onVisibility);
    },
    get running() { return running; },
  };
}
