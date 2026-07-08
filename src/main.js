import './styles/variables.css';
import './styles/global.css';
import { initRouter } from './ui/router.js';
import { getSettings } from './storage/progress.js';
import { setSoundEnabled } from './audio/sfx.js';

/**
 * Boot (Technical Whitepaper §4.2 step 1):
 * load persisted settings → apply → hand the app root to the router.
 * No backend, no accounts — everything runs client-side.
 */

setSoundEnabled(getSettings().sound);

const app = document.getElementById('app');
initRouter(app);
