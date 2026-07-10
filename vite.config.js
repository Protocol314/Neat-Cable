import { defineConfig } from 'vite';

// Static SPA build. `base: './'` makes the bundle relocatable to any
// sub-path host (GitHub Pages, Netlify sub-dir, file://-like CDNs).
// Screens are loaded through dynamic import() in src/ui/router.js which
// gives us route-level code splitting for free.

/**
 * Dev-only: the production CSP meta blocks Vite's HMR WebSocket
 * (`'self'` does not cover the ws: scheme in all browsers). Widen
 * connect-src for `vite dev` / `vite preview` ONLY — the built
 * index.html ships the strict policy untouched.
 */
const devRelaxCsp = {
  name: 'dev-relax-csp',
  apply: 'serve',
  transformIndexHtml(html) {
    return html.replace('connect-src', 'connect-src ws: wss:');
  },
};

export default defineConfig({
  base: './',
  plugins: [devRelaxCsp],
  build: {
    target: 'es2020',
    sourcemap: false,
    chunkSizeWarningLimit: 900,
  },
});
