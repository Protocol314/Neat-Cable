# Neat-Cable

**A server cable management physics puzzle.** Untangle an absurdly messy server room — every port has exactly one right cable — and turn chaos into a satisfying, shareable "NEAT!" shot.

**▶ Play it: [jtech-co.github.io/Neat-Cable](https://jtech-co.github.io/Neat-Cable/)**

- **Pure client-side static SPA** — no backend, no accounts, no cookies. Progress lives in `localStorage`.
- **Zero runtime dependencies** — physics, rendering, state, audio and sharing are all standard Web APIs. The only dev dependency is Vite.
- **Zero art assets** — every device, socket, connector and cable is procedurally rendered on Canvas 2D with extreme skeuomorphism (brushed metal, recessed sockets, glossy PVC, blinking LEDs).
- **Deterministic content engine** — all 50 stages are generated from a tiny `LevelSpec` manifest (`seed + sceneTemplateId + cableCount`). The same seed always builds the same level.

## Gameplay

Every cable joins **two designated ports on two different devices**, and both of its
ends are grabbable (orientation-free — either end fits either port). Two modes per
stage share the same topology but start very differently:

| Mode | Start state | Timer |
|---|---|---|
| **Cleaning** | Cables hang off the equipment: one end seated, the other misplugged into a wrong port or dangling loose | **Timed** — best times per stage |
| **Plugging** | Brand-new cables coiled on the floor; plug **both ends** of every cable | **Untimed** — a zen wiring session |
| **View** | Spectator mode: pan/zoom around any stage of any tier — no unlock required, no interaction | — |

Seating rules (the "annoyingly precise" part):

- **Correct port** → satisfying click, latch LED lights up, cable locks in.
- **Right type, wrong port** → seats for a moment, shakes, flashes red, then **pops out** and dangles.
- **Wrong connector type** → won't plug at all (bounces off).

Realism is enforced by the generator: a cable never loops back into its own device,
power always runs PDU-outlet → device-inlet, and video/USB runs source → sink
(a display can never feed another display).

Reading a dense wall is part of the game, so the renderer helps:

- **Link LEDs** on every occupied socket — solid green = correct cable, blinking red = misplug.
- Hovering or holding a connector **highlights the whole cable** and outlines the port(s) it still needs.
- The snap candidate shows a **zoomed label readout**; loose connectors carry destination tag flags.

An optional **Monochrome** palette removes all color cues for a much harder run — tracked as a separate best-time bucket and stamped on the result card.

### Tiers

| Tier | Cables | Scenes & devices |
|---|---|---|
| Easy | 1–10 | Desk setups — mini PC, displays, NAS, power strip |
| Middle | 11–20 | Maker labs — Arduino boards, 3D printers, line-tracer robots, wall network gear |
| Hard | 21–30 | Pi-cluster farms (incl. Pi-only compact stages), robot arm cells, ASIC miner corners |
| Insane | 31–40 | Electron microscopes (SEM/TEM), humanoid robots, tube amps, dense racks |
| **What The** | 41–100 | Electric cars, quantum cryostats, weather supercomputers, full server rooms |

10 stages per tier, 50 total. What The's cable counts follow a fixed ramp: 41/44/47/50 · 53/58 · 63/68 · **88** · **100**. Tiers unlock progressively for play (clear 6 stages of the previous tier) — **View mode ignores locks** so you can always scout what's ahead. Every stage in the manifest has a **globally unique seed, scene template and cable count** — no two levels are alike.

Connector realism scales with the tier: video/USB runs source → sink (a PC feeds an Arduino, never Arduino-to-Arduino), power always runs PDU → device, and fiber/SFP appear from Hard/Insane up.

### Controls

| Input | Action |
|---|---|
| Drag a connector (either end of a cable) | Grab / route that end |
| Release near a compatible port | Seat (snap + magnetic easing) |
| Drag empty space / Space + drag / right-drag | Pan camera |
| Mouse wheel / pinch | Zoom (to cursor) |
| `R` | Reset level |
| Minimap click (large tiers) | Jump the camera |

Touch is fully supported via Pointer Events (bigger grab radius, 1-finger pan, pinch zoom). Dragging against a screen edge auto-pans, and a held cable is "lifted" — it can never wedge between the desk and the equipment.

## Running it

Requires Node 18+.

```bash
npm install
npm start          # dev server → http://localhost:5173  (alias: npm run dev)
npm test           # headless validation: all 50 levels × 2 modes + gameplay integration
npm run build      # production build → dist/
npm run preview    # serve the production build locally
```

## Deploying

`vite build` emits a fully static `dist/` folder. `base: './'` is preset in `vite.config.js`, so the bundle is relocatable to any origin **or sub-path** with no config changes:

- **GitHub Pages (this repo)** — `.github/workflows/deploy.yml` builds, tests and deploys to Pages on every push to `main`. Live at [jtech-co.github.io/Neat-Cable](https://jtech-co.github.io/Neat-Cable/).
- **Netlify / Vercel / Cloudflare Pages** — build command `npm run build`, output directory `dist`.
- **Any static file server** — copy `dist/` and serve it. Nothing else is needed.

No environment variables, no server code, no third-party requests (fonts fall back through system stacks: JetBrains Mono → ui-monospace, Inter → system-ui).

### SEO / meta

The bundle ships with OG/Twitter cards, JSON-LD (`VideoGame`), `og.jpg` (1200×630, rendered by the game itself), a noscript description, `404.html`, `robots.txt`, `sitemap.xml`, and `site.webmanifest` — all pointing at the canonical `https://jtech-co.github.io/Neat-Cable/`. If the game moves to a custom domain, update the canonical/OG URLs in `index.html`, `public/sitemap.xml`, and `public/robots.txt`.

**Analytics & CSP.** GA4 (`G-22R90BEVZT`) is wired via `public/init-ga.js` — external (no inline scripts) and self-disabled off the production host, so localhost runs never pollute the property. The `<head>` ships a strict `Content-Security-Policy` meta (`script-src 'self' + googletagmanager` only); when adding another tracker, extend `script-src`/`connect-src`/`img-src` in the same commit. Dev HMR gets `ws:` in connect-src through a serve-only Vite plugin — the built policy is untouched.

## Architecture

```text
src/
├── config/          connectors, palette, tier params, LevelSpec manifest (the ONLY hand-authored content)
├── engine/          fixed-timestep loop, camera (pan/zoom/minimap), pointer FSM + seat state machine,
│   └── physics/     Verlet integration, distance/surface constraints, sleep/bake
├── gen/             mulberry32 RNG, 50 scene templates, deterministic level builder, mess/staging init
├── render/          layered canvases (scene/static/active), procedural device sprites, port sockets,
│                    connector housings, 5-layer skeuomorphic cable stroke stack, lighting/texture utils
├── game/            session store (pub/sub), level runtime glue, win check, timer, mode metadata
├── ui/              router (code-split screens), menu / level select / play / result / settings, HUD, share card
├── share/           full-scene capture, Web Share → Clipboard → download fallbacks
├── audio/           synthesized SFX (Web Audio, no audio files)
└── storage/         localStorage progress + settings
```

Key mechanisms:

- **Verlet cable physics** — each cable is a particle chain (8–24 particles, tier-clamped); gravity + 8 constraint iterations at a fixed 60 Hz timestep produce natural sag and dangle. Cables behave like **wire, not rubber**: a hard per-segment stretch cap, a particle speed limit, and release-time energy damping keep a yanked cable from catapulting. NaN/blow-up guards keep it stable.
- **Sleep/bake** — quiet cables leave the simulation and their smoothed path (Catmull-Rom → bezier `Path2D`) is baked onto a cached static layer. On The F (220 cables) only the cables you're actually disturbing simulate, holding 60 fps.
- **Seat state machine** — grab → drag (snap-candidate highlight + magnetic easing) → release: reject / correct-seat / wrong-seat-then-pop-out, exactly per spec.
- **Deterministic generation** — `levelGen(spec)` seeds mulberry32 with `spec.seed`, builds the scene template, pairs same-type ports across devices into cables (with reachability guaranteed: `restLength ≥ dist × 1.35`), then derranges seats (Cleaning) or scatters tips (Plugging). Colors cycle a high-contrast palette by source position.
- **Layered rendering** — room+devices and sleeping cables are cached canvases redrawn only on camera change or sleep/wake; the per-frame active layer draws only awake cables, overlays and LEDs, with view culling.

## Verification

`npm test` runs two headless suites (no browser needed):

- `scripts/validate-levels.mjs` — for all 50 levels × both modes: manifest uniqueness, template capacity (generated cable count = manifest count), realism rules (no self-connected devices, PDU↔device power, src↔sink video/USB), reachability, mode initial-state contracts (Cleaning never starts pre-solved; Plugging starts fully loose), determinism, world bounds.
- `scripts/test-gameplay.mjs` — end-to-end runtime: pre-settle dormancy, solving a Cleaning level through the public seat API (including derangement cycles and re-grabbing seated ends), solving a Plugging level by plugging both ends, orientation-free seating, wrong-seat → pop-out ejection, and sleep/bake after winning.

## License

© Neat-Cable 2026, JTech-CO. All rights reserved. No open-source license is granted; the source is published for playing and reference only.
