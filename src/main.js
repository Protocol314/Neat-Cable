import './styles/variables.css';
import './styles/global.css';
import { initRouter } from './ui/router.js';
import { getSettings } from './storage/progress.js';
import { setSoundEnabled } from './audio/sfx.js';
import { session } from './game/store.js';

/**
 * Boot (Technical Whitepaper §4.2 step 1):
 * load persisted settings → apply → hand the app root to the router.
 * Everything runs client-side without a backend or accounts.
 */

const settings = getSettings();
setSoundEnabled(settings.sound);
session.set({ monochrome: settings.monochrome });

const app = document.getElementById('app');
initRouter(app);
