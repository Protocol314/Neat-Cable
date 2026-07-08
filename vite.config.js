import { defineConfig } from 'vite';

// Static SPA build. `base: './'` makes the bundle relocatable to any
// sub-path host (GitHub Pages, Netlify sub-dir, file://-like CDNs).
// Screens are loaded through dynamic import() in src/ui/router.js which
// gives us route-level code splitting for free.
export default defineConfig({
  base: './',
  build: {
    target: 'es2020',
    sourcemap: false,
    chunkSizeWarningLimit: 900,
  },
});
