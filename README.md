# Neat-Cable

[![Web release v2.0.0](https://img.shields.io/badge/release-v2.0.0-238636?style=flat&logo=github)](https://github.com/Protocol314/Neat-Cable/releases/tag/v2.0.0)
[![GitHub stars](https://img.shields.io/github/stars/Protocol314/Neat-Cable?style=flat&logo=github)](https://github.com/Protocol314/Neat-Cable/stargazers)
[![GitHub last commit](https://img.shields.io/github/last-commit/Protocol314/Neat-Cable/main?style=flat&logo=github)](https://github.com/Protocol314/Neat-Cable/commits/main/)

**Untangle the cables. Match every port.** Start at a cluttered desk and work your way to a quantum lab in this browser physics puzzle. Clear each stage and share your "NEAT!" result.

**[Play Neat-Cable in your browser](https://neat-cable.jtech-co.workers.dev/)** · [Run locally](#running-it)

![Neat-Cable cover: a tangled bundle of colored cables and a plug lining up with its matching port](public/og.jpg)

[한국어](README-KR.md) · [V1 legacy source](https://github.com/Protocol314/Neat-Cable/tree/legacy-v1.0.0)

- **Static browser game** · progress and settings live in `localStorage`.
- **Zero runtime dependencies** · physics, rendering, state, audio and sharing are all standard Web APIs. The only dev dependency is Vite.
- **Procedural game visuals** · Canvas 2D renders the devices, recessed sockets, glossy cables and indicator LEDs.
- **Deterministic content engine** · each `LevelSpec` combines a seed, scene template, and cable count. Retrying regenerates the same layout.

## Gameplay

**Play** starts the 24-stage course and resumes at the next uncleared stage. **Practice** offers the first three stages without a timer or records. **Levels** lists the 24 course stages.

Every cable joins **two designated ports on two different devices**, and both of its
ends are grabbable (orientation-free · either end fits either port). Two modes per
stage share the same topology but start very differently:

| Mode | Start state | Timer |
|---|---|---|
| **Cleaning** | Cables hang off the equipment: one end seated, the other misplugged into a wrong port or dangling loose | **Timed** · best times per stage |
| **Plugging** | Brand-new cables coiled on the floor; plug **both ends** of every cable | **Untimed** · a zen wiring session |
| **View** | Pan and zoom around any course stage | None |

Seating rules (the "annoyingly precise" part):

- **Correct port** → satisfying click, latch LED lights up, cable locks in.
- **Right type, wrong port** → seats for a moment, shakes, flashes red, then **pops out** and dangles.
- **Wrong connector type** → won't plug at all (bounces off).

Realism is enforced by the generator: a cable never loops back into its own device,
power always runs PDU-outlet → device-inlet, and video/USB runs source → sink
(a display can never feed another display).

Reading a dense wall is part of the game, so the renderer helps:

- **Link LEDs** on every occupied socket · solid green = correct cable, blinking red = misplug.
- Hovering or holding a connector **highlights the whole cable** and outlines the port(s) it still needs.
- The snap candidate shows a **zoomed label readout**; loose connectors carry destination tag flags.

From the main menu, open **SETTINGS → Cable Color** to switch between **COLOR** and **MONO**. The game remembers your choice after a page reload.

An optional **Monochrome** palette removes all color cues for a much harder run · tracked as a separate best-time bucket and stamped on the result card.

### The 24-stage course

| Stages | Setting | What to expect |
|---|---|---|
| 01-06 | Desk | Find the matching ports, read labels, and free occupied sockets. |
| 07-12 | Maker bench | Mix signal and power connections across compact boards and tools. |
| 13-18 | Server rack | Trace patch cables, distinguish neighboring ports, and move between rack panels. |
| 19-24 | Research lab | Route denser bundles between instruments as the layouts grow. |

### Controls

| Input | Action |
|---|---|
| Drag a connector (either end of a cable) | Grab / route that end |
| Release near a compatible port | Seat (snap + magnetic easing) |
| Tap a connector or its separated tag, then a port / open Choose connections | Select and route by pointer or keyboard |
| Drag empty space / Space + drag / right-drag | Pan camera |
| Mouse wheel / pinch / mobile `+` and `−` | Zoom the board |
| `R` | Reset level |
| Minimap click (large tiers) | Jump the camera |

Touch is fully supported via Pointer Events (bigger grab radius, 1-finger pan, pinch zoom). Dragging against a screen edge auto-pans, and a held cable is "lifted" · it can never wedge between the desk and the equipment.

## Running it

Use Node 22.12 or later to build locally.

```bash
npm ci
npm start          # dev server → http://localhost:5173  (alias: npm run dev)
npm test           # course solvability, generator, gameplay and regression tests
npm run build      # production build → dist/
npm run preview    # serve the production build locally
```

## Deploying

`vite build` emits a fully static `dist/` folder. `base: './'` is preset in `vite.config.js`, so the bundle is relocatable to any origin **or sub-path** with no config changes:

- **Cloudflare Workers** · use `wrangler.jsonc` to publish the verified `dist/` bundle. Run `npm run build`, `node scripts/validate-dist.mjs`, then `npx wrangler@4.151.2 deploy` from an authenticated Wrangler session. [Workers Static Assets](https://developers.cloudflare.com/workers/static-assets/)
- **GitHub Actions** · `.github/workflows/ci.yml` runs tests, the build and a `dist/` check on pushes to `main` and on pull requests targeting it.
- **Any static file server** · copy `dist/` and serve it. Nothing else is needed.

The game serves its assets from the same origin and uses system fonts. The production page's Content Security Policy permits scripts and connections from that origin. Vite's development server separately allows WebSocket connections for hot reload.

### Progress and sharing

The game keeps progress, best times, and settings in the browser on the current site. It imports compatible clears, records, and preferences from the older storage format without editing it. When a stage's layout changes, its existing clear still counts and the revised layout tracks a separate personal best. **Settings → Reset** clears the current version's progress and keeps preferences. The game uses no account, advertising cookies, or analytics scripts.

Cloudflare serves the game and handles the network requests needed to deliver it. [Cloudflare privacy information](https://www.cloudflare.com/privacypolicy/)

The result card is created on the device. **Save PNG** downloads the card, **Copy Result & Link** copies the result text and public game link, and **Share Image** opens the system share sheet on supported browsers. Choosing a destination in that sheet transfers the result to that app.

### SEO / meta

The README and social previews use the same 1200×630 cover at `public/og.jpg`. The bundle also includes JSON-LD (`VideoGame`), a noscript description, `404.html`, `robots.txt`, `sitemap.xml`, and `site.webmanifest`. When setting the public hostname, update `index.html`, `public/sitemap.xml`, `public/robots.txt`, `src/share/share.js`, and `scripts/test-share.mjs` together.

## Architecture

```text
src/
├── config/          connectors, palette, tier params, LevelSpec manifest (the ONLY hand-authored content)
├── engine/          fixed-timestep loop, camera (pan/zoom/minimap), pointer FSM + seat state machine,
│   └── physics/     Verlet integration, distance/surface constraints, sleep/bake
├── gen/             mulberry32 RNG, scene templates, deterministic level builder, mess/staging init
├── render/          layered canvases (scene/static/active), procedural device sprites, port sockets,
│                    connector housings, 5-layer skeuomorphic cable stroke stack, lighting/texture utils
├── game/            session store (pub/sub), level runtime glue, win check, timer, mode metadata
├── ui/              router (code-split screens), menu / level select / play / result / settings, HUD, share card
├── share/           focused scene capture, Web Share, text copy and PNG download
├── audio/           synthesized SFX (Web Audio, no audio files)
└── storage/         localStorage progress + settings
```

Key mechanisms:

- **Verlet cable physics** · each cable is a particle chain (8–24 particles, tier-clamped); gravity + 8 constraint iterations at a fixed 60 Hz timestep produce natural sag and dangle. Cables behave like **wire, not rubber**: a hard per-segment stretch cap, a particle speed limit, and release-time energy damping keep a yanked cable from catapulting. NaN/blow-up guards keep it stable.
- **Sleep/bake** · quiet cables leave the simulation and their smoothed path (Catmull-Rom → bezier `Path2D`) is baked onto a cached static layer.
- **Seat state machine** · grab → drag (snap-candidate highlight + magnetic easing) → release: reject / correct-seat / wrong-seat-then-pop-out, exactly per spec.
- **Deterministic generation** · `levelGen(spec)` seeds mulberry32 with `spec.seed`, builds the scene template, pairs same-type ports across devices, and adds slack to keep ports reachable. Cleaning starts some ends seated and others unplugged. Plugging starts with loose ends.
- **Layered rendering** · room+devices and sleeping cables are cached canvases redrawn only on camera change or sleep/wake; the per-frame active layer draws only awake cables, overlays and LEDs, with view culling.

## Verification

`npm test` runs the headless suites:

- `scripts/validate-levels.mjs` · Checks manifest consistency, port pairing, reachability, initial state, determinism, and world bounds in both modes.
- `scripts/test-gameplay.mjs` · end-to-end runtime: pre-settle dormancy, solving a Cleaning level through the public seat API (including derangement cycles and re-grabbing seated ends), solving a Plugging level by plugging both ends, orientation-free seating, wrong-seat → pop-out ejection, and sleep/bake after winning.
- `scripts/test-input.mjs`, `scripts/test-intro.mjs`, `scripts/test-storage.mjs`, and `scripts/test-share.mjs` · input handling, course progression, legacy data and concurrent best times, and share and download behavior.

## License

© Neat-Cable 2026, JTechWorks. All rights reserved. No open-source license is granted; the source is published for playing and reference only.
