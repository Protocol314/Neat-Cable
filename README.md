# Neat-Cable

[![GitHub stars](https://img.shields.io/github/stars/Protocol314/Neat-Cable?style=flat&logo=github)](https://github.com/Protocol314/Neat-Cable/stargazers)
[![GitHub last commit](https://img.shields.io/github/last-commit/Protocol314/Neat-Cable/main?style=flat&logo=github)](https://github.com/Protocol314/Neat-Cable/commits/main/)

**A Game About Organizing Complex Wiring 🔌** Untangle an absurdly messy server room in this physics puzzle. Every port has exactly one right cable. Put the cables in order and share your "NEAT!" result.

**[Play Neat-Cable in your browser](https://neat-cable.jtech-co.workers.dev/)** · [Run locally](#running-it)

![Neat-Cable game preview](public/og.jpg)

[한국어](README-KR.md) · [V1 legacy source](https://github.com/Protocol314/Neat-Cable/tree/legacy-v1.0.0)

- **Static browser game** — progress and settings live in `localStorage`.
- **Zero runtime dependencies** — physics, rendering, state, audio and sharing are all standard Web APIs. The only dev dependency is Vite.
- **Zero art assets** — every device, socket, connector and cable is procedurally rendered on Canvas 2D with extreme skeuomorphism (brushed metal, recessed sockets, glossy PVC, blinking LEDs).
- **Deterministic content engine** — each `LevelSpec` combines a seed, scene template, and cable count. Retrying regenerates the same layout.

## Gameplay

**Play** starts the 12-stage course and resumes the next uncleared course stage on return. **Practice** offers the three introductory stages without a timer or records. **Levels** opens the course list and the 50-stage archive. The first three stages appear in both lists, for 59 distinct stages.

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

### Archive tiers

| Tier | Cables | Scenes & devices |
|---|---|---|
| Easy | 1–10 | Desk setups — mini PC, displays, NAS, power strip |
| Middle | 11–20 | Maker labs — Arduino boards, 3D printers, line-tracer robots, wall network gear |
| Hard | 21–30 | Pi-cluster farms (incl. Pi-only compact stages), robot arm cells, ASIC miner corners |
| Insane | 31–40 | Electron microscopes (SEM/TEM), humanoid robots, tube amps, dense racks |
| **What The** | 41–100 | Electric cars, quantum cryostats, weather supercomputers, full server rooms |

The archive has 10 stages per tier. What The ranges from 41 to 100 cables. Clearing 6 stages in a tier unlocks the next one, and **View** opens any archive tier for inspection.

Connector realism scales with the tier: video/USB runs source → sink (a PC feeds an Arduino, never Arduino-to-Arduino), power always runs PDU → device, and fiber/SFP appear from Hard/Insane up.

### Controls

| Input | Action |
|---|---|
| Drag a connector (either end of a cable) | Grab / route that end |
| Release near a compatible port | Seat (snap + magnetic easing) |
| Tap a connector and then a port / open Choose connections | Select and route by pointer or keyboard |
| Drag empty space / Space + drag / right-drag | Pan camera |
| Mouse wheel / pinch | Zoom (to cursor) |
| `R` | Reset level |
| Minimap click (large tiers) | Jump the camera |

Touch is fully supported via Pointer Events (bigger grab radius, 1-finger pan, pinch zoom). Dragging against a screen edge auto-pans, and a held cable is "lifted" — it can never wedge between the desk and the equipment.

## Running it

Use Node 22.12 or later to build locally.

```bash
npm ci
npm start          # dev server → http://localhost:5173  (alias: npm run dev)
npm test           # 59 distinct stages in both modes, plus gameplay and regression tests
npm run build      # production build → dist/
npm run preview    # serve the production build locally
```

## Deploying

`vite build` emits a fully static `dist/` folder. `base: './'` is preset in `vite.config.js`, so the bundle is relocatable to any origin **or sub-path** with no config changes:

- **Cloudflare Workers** — use `wrangler.jsonc` to publish the verified `dist/` bundle. Run `npm run build`, `node scripts/validate-dist.mjs`, then `npx wrangler@4.151.2 deploy` from an authenticated Wrangler session. [Workers Static Assets](https://developers.cloudflare.com/workers/static-assets/)
- **GitHub Actions** — `.github/workflows/ci.yml` runs tests, the build and a `dist/` check on pushes to `main` and on pull requests targeting it.
- **Any static file server** — copy `dist/` and serve it. Nothing else is needed.

The game serves its assets from the same origin and uses system fonts. The production page's Content Security Policy permits scripts and connections from that origin. Vite's development server separately allows WebSocket connections for hot reload.

### Progress and sharing

The game keeps progress, best times, and settings in the browser on the current site. It imports compatible clears, records, and preferences from the older storage format without editing it. **Settings → Reset** clears the current version's progress and keeps preferences. The game uses no account, advertising cookies, or analytics scripts.

Cloudflare serves the game and handles the network requests needed to deliver it. [Cloudflare privacy information](https://www.cloudflare.com/privacypolicy/)

The result card is created on the device. **Save PNG** downloads the card, **Copy Result & Link** copies the result text and public game link, and **Share Image** opens the system share sheet on supported browsers. Choosing a destination in that sheet transfers the result to that app.

### SEO / meta

The bundle ships with OG/Twitter cards, JSON-LD (`VideoGame`), `og.jpg` (1200×630, rendered by the game itself), a noscript description, `404.html`, `robots.txt`, `sitemap.xml`, and `site.webmanifest`. When setting the public hostname, update `index.html`, `public/sitemap.xml`, `public/robots.txt`, `src/share/share.js`, and `scripts/test-share.mjs` together.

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

- **Verlet cable physics** — each cable is a particle chain (8–24 particles, tier-clamped); gravity + 8 constraint iterations at a fixed 60 Hz timestep produce natural sag and dangle. Cables behave like **wire, not rubber**: a hard per-segment stretch cap, a particle speed limit, and release-time energy damping keep a yanked cable from catapulting. NaN/blow-up guards keep it stable.
- **Sleep/bake** — quiet cables leave the simulation and their smoothed path (Catmull-Rom → bezier `Path2D`) is baked onto a cached static layer.
- **Seat state machine** — grab → drag (snap-candidate highlight + magnetic easing) → release: reject / correct-seat / wrong-seat-then-pop-out, exactly per spec.
- **Deterministic generation** — `levelGen(spec)` seeds mulberry32 with `spec.seed`, builds the scene template, pairs same-type ports across devices, and adds slack to keep ports reachable. Cleaning starts some ends seated and others unplugged. Plugging starts with loose ends.
- **Layered rendering** — room+devices and sleeping cables are cached canvases redrawn only on camera change or sleep/wake; the per-frame active layer draws only awake cables, overlays and LEDs, with view culling.

## Verification

`npm test` runs the headless suites:

- `scripts/validate-levels.mjs` — 59 distinct stages in both modes, covering manifest consistency, port pairing, reachability, initial state, determinism, and world bounds.
- `scripts/test-gameplay.mjs` — end-to-end runtime: pre-settle dormancy, solving a Cleaning level through the public seat API (including derangement cycles and re-grabbing seated ends), solving a Plugging level by plugging both ends, orientation-free seating, wrong-seat → pop-out ejection, and sleep/bake after winning.
- `scripts/test-input.mjs`, `scripts/test-intro.mjs`, `scripts/test-storage.mjs`, and `scripts/test-share.mjs` — input handling, course progression, legacy data and concurrent best times, and share and download behavior.

## License

© Neat-Cable 2026, JTech-CO. All rights reserved. No open-source license is granted; the source is published for playing and reference only.
