import { session } from '../game/store.js';

/**
 * Store-driven screen router. Vite splits dynamically imported screens into
 * their own chunks (Whitepaper §2.4 LCP budget).
 * A screen module exports `mount(root, params)` and returns a dispose fn.
 */

const screens = {
  menu: () => import('./screens/menu.js'),
  levelSelect: () => import('./screens/levelSelect.js'),
  runs: () => import('./screens/runs.js'),
  play: () => import('./screens/play.js'),
  routing: () => import('./screens/routing.js'),
  result: () => import('./screens/result.js'),
  settings: () => import('./screens/settings.js'),
};

/** Per-screen document titles (play.js overrides with the stage name). */
const TITLES = {
  menu: 'Neat-Cable | Cable Untangling Puzzle',
  levelSelect: 'Select Level · Neat-Cable',
  runs: 'Time Attack · Neat-Cable',
  play: 'Playing · Neat-Cable',
  routing: 'Cable Tray · Neat-Cable',
  result: 'NEAT! · Neat-Cable',
  settings: 'Settings · Neat-Cable',
};

let root = null;
let currentDispose = null;
let lastRoute = null;
let seq = 0;

/**
 * @param {keyof typeof screens} name
 * @param {Object} [params]
 */
export function navigate(name, params = {}) {
  session.set({ route: { name, params } });
}

/** @param {HTMLElement} rootEl */
export function initRouter(rootEl) {
  root = rootEl;
  session.subscribe(onState);
  onState(session.get());
}

async function onState(state) {
  const route = state.route;
  if (route === lastRoute) return; // new navigation creates a new route object
  lastRoute = route;
  const mySeq = ++seq;
  const loader = screens[route.name] || screens.menu;
  let mod;
  try {
    mod = await loader();
  } catch (e) {
    console.error('router: failed to load screen', route.name, e);
    return;
  }
  if (mySeq !== seq) return; // superseded while loading
  if (currentDispose) {
    try { currentDispose(); } catch (e) { console.error(e); }
    currentDispose = null;
  }
  document.title = TITLES[route.name] || TITLES.menu;
  root.replaceChildren();
  currentDispose = mod.mount(root, route.params) || null;
}
