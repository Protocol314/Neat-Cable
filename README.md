# Neat-Cable

[![Web release v3.0.0](https://img.shields.io/badge/release-v3.0.0-238636?style=flat&logo=github)](https://github.com/Protocol314/Neat-Cable/releases/tag/v3.0.0)
[![GitHub stars](https://img.shields.io/github/stars/Protocol314/Neat-Cable?style=flat&logo=github)](https://github.com/Protocol314/Neat-Cable/stargazers)
[![GitHub last commit](https://img.shields.io/github/last-commit/Protocol314/Neat-Cable/main?style=flat&logo=github)](https://github.com/Protocol314/Neat-Cable/commits/main/)

**Untangle the cables. Match every port.** Work your way from a cluttered desk to a quantum lab in this browser physics puzzle. Patch a synth, restore a broadcast or send a friend a time to beat.

**[Play Neat-Cable in your browser](https://neat-cable.jtech-co.workers.dev/)** · [Run locally](#running-it)

![Neat-Cable cover: a tangled bundle of colored cables and a plug lining up with its matching port](public/og.jpg)

[한국어](README-KR.md) · [V1 legacy source](https://github.com/Protocol314/Neat-Cable/tree/legacy-v1.0.0)

- **Static browser game** · progress and settings live in `localStorage`.
- **Zero runtime dependencies** · physics, rendering, state, audio and sharing are all standard Web APIs. The only dev dependency is Vite.
- **Procedural game visuals** · Canvas 2D renders the devices, recessed sockets, glossy cables and indicator LEDs.
- **Deterministic content engine** · each `LevelSpec` combines a seed, scene template, and cable count. Retrying regenerates the same layout.

## Gameplay

**PLAY** starts the first uncleared stage. **PRACTICE** lets you learn on stages 01-03 without a clock or saved records. Open **LEVELS** to choose any of the 24 stages, or select **TIME ATTACK** to race through a sequence.

| Mode in LEVELS | What to do | Timing |
|---|---|---|
| **Cleaning** | Fix misplaced plugs and connect loose ends. | Personal best per stage |
| **Plugging** | Pick up coiled cables and connect both ends. | Untimed |
| **View** | Pan and zoom to inspect the equipment. | No interactions or records |

In the main course, each cable connects two devices. Either end can go into either designated socket. A correct plug clicks into place. A plug in the wrong socket of the right shape flashes red and pops out. Incompatible, occupied and offline sockets reject the plug.

Watch the devices as you work. The switch shows each active link, the display boots, and the microscope brings its sample into focus. In the research lab, the **POWER**, **CONTROL** and **DATA** counters suggest what to connect next. You can finish them in any order.

### Workshops

Open **WORKSHOPS** for **10 timed puzzles** across five rooms. Each puzzle has **8 cables**. On each room’s first board, follow the open sockets. On the second, unplug one lead to break a loop. All boards are available from the start. [Try Night Shift on the modular synth](https://neat-cable.jtech-co.workers.dev/#challenge/v1/workshop/night-shift/2/patch/color/-).

| Room | Boards | What to do |
|---|---|---|
| Audio Studio | A1 Stereo Check · A2 Cue Mix | Follow the left and right channels through the mixer to the amp. Watch the meters respond. |
| Broadcast Room | B1 First Take · B2 Remote Feed | Restore the video feeds and press **TAKE** on the requested input to put it on air. |
| Retro Computing | R1 Cold Boot · R2 Print Queue | Find the VGA and PS/2 sockets, boot the CRT desktop and connect the printer. |
| Modular Synth | S1 Night Shift · S2 Orbit Clock | Add a beat, bass and melody one lead at a time. Finish to hear a short ending. **Sound off** keeps the visual cues. |
| Data Center | D1 Rack Pair · D2 Spine Link | Connect four racks, then clip each LC lead into **FIBER** and each RJ45 lead into **COPPER**. |

Each output has a fixed lead. Drag the plug to an input or tap the output and then the input. A **!** marks a misplaced plug. If the input you need is occupied, **MOVE** marks the plug to move first. When several plugs form a closed loop, use the highlighted **Unplug** button to free one. On a keyboard, use the arrow keys to move between controls, `Enter` to choose, `Delete` to unplug and `Esc` to cancel.

Choose **COLOR** or **MONO** before starting. The timer stops at the last required action, including a live cut or the final tray clip. The synth ending adds no time. Each board has separate best times per palette. The eight-cable boards use fresh records and badges. Scores from the earlier layouts stay in local storage. Finish in MONO with no mistakes and the fewest moves for **★ PERFECT NEAT**. Workshop clears leave the 24-stage course, runs and daily streak unchanged.

### Daily Challenge

Open **DAILY CHALLENGE**, pick **COLOR** or **MONO** and select **PLAY DAILY**. Everyone gets the same timed Cleaning puzzle each day. The board changes at **00:00 UTC (09:00 KST)**.

- Your best time is saved separately for each date and palette. Daily clears are independent of the 24 stages.
- The first clear of the day in either palette extends your **Streak**. Try again to improve your time. If you miss a day, your streak ends at the next reset.
- Past puzzle links and attempts finished after the daily reset count as **DAILY REPLAY**. You still see your time, but your records and streak stay unchanged.

### Time Attack

Choose **COLOR** or **MONO** before starting a run. The palette stays fixed until you finish or leave.

| Run | Stages | What to expect |
|---|---|---|
| **Desk Run** | 01-06 | Read tags and free occupied sockets. |
| **Maker Run** | 07-12 | Work through chains of misplaced plugs and two-way swaps. |
| **Rack Run** | 13-18 | Trace rack connections and use a spare socket when a port goes offline. |
| **Research Run** | 19-24 | Bring instruments online across several groups of connections. |
| **Full Run** | 01-24 | Complete all four sections in order. |

Each Cleaning stage is timed from the first press on a cable through the last correct connection. A canceled first gesture or a pinch to zoom does not start the clock. The run total adds only those times. Loading, equipment startup and time spent on results are excluded. Select **Continue** between stages. After the finish, expand **Stage times** to review individual times and challenges.

**RESTART** starts the whole run over. Leaving early keeps completed stage records. A run gets its own record only when you finish it.

### Personal bests and Perfect Neat

The live clock shows tenths of a second. Results show milliseconds. A first clear, a tie and a new best have different labels. Beat your best to see your previous time and how much you saved. The share card shows the improvement too.

Use **SETTINGS → Cable Color** to switch between **COLOR** and **MONO**. Your choice survives a reload. Times are compared on the same layout and palette. Changing colors during an individual Cleaning stage still counts as a clear, but the time is unranked.

Earn **★ PERFECT NEAT** by meeting every applicable goal in one attempt. These goals are optional. You can always advance after a clear.

| Goal | How to earn it |
|---|---|
| **NO MISTAKES** | Avoid wrong insertions, wrong tray choices and incorrect broadcast cuts. |
| **MINIMAL MOVES** | Use the fewest moves. A closed swap allows one extra move to unplug the first connector. |
| **CLEAN CHAIN** | Move each plug in a chain directly to its socket on Cleaning stages 08, 12, 15, 20, 23 and 24 and on daily boards with chains. |
| **PERFECT ROUTING** | Lock all four clips on the bonus board. |
| **MONO CLEAR** | Keep MONO on from start to finish. |

**LEVELS → BONUS → Cable Tray** is a separate untimed puzzle. Route the four cable tags to the DATA and POWER trays. Drag a tag or select it and then its tray. **Undo clip** releases the most recent clip.

### Challenge links and result cards

Select **Copy Challenge Link** on the results screen. Your friend can preview the puzzle and choose **ACCEPT CHALLENGE** to play the same layout, mode and palette. The game compares their finish time with your target without importing it into their records.

- Share a stage, a workshop, a practice board, Cable Tray or a daily puzzle. During Time Attack the link covers the stage you just cleared. Finish the run to share the whole course and your total time.
- Switching palettes mid-puzzle leaves only the public game link. Invalid links, future dates and incompatible layout revisions show **CHALLENGE UNAVAILABLE**.

The game creates a 1200×900 card on your device with **BEFORE** and **AFTER** views side by side. A completed run shows the last board and total time. Daily cards include the date and streak or a replay label. Use **Save PNG** to download the card, **Copy Result & Link** to copy the text and link, or **Share Image** to choose an app on supported devices.

### Course controls

| Input | Action |
|---|---|
| Drag a plug or its mobile tag to a compatible port | Release to snap the plug into place. |
| Tap a plug or tag, then a port | Tap the socket or its label. An arrow points to offscreen ports. |
| **Plugging** on mobile | Tap **1** or **2** under a cable number, then choose either matching port. The other end stays in place. Use **‹** and **›** to browse cables. Completing a page opens the next unfinished one. |
| **Move !** or **Unplug !** | The number after **!** identifies the misplaced plug to move or unplug first. |
| **Other end**, **Unplug**, **Cancel** | Change the selected end, detach it or clear the selection |
| **Choose connections** (**List** on short screens in Plugging) | Select a cable and socket by keyboard or pointer |
| Drag empty space, hold Space and drag, or right-drag | Pan the board |
| Wheel, pinch or mobile `+` / `−` | Zoom |
| `R` | Reset the stage or restart the entire Time Attack run |
| Select a point on the minimap | Center the camera there |

## Running it

Use Node 22.12 or later to build locally.

```bash
npm ci
npm start          # dev server → http://localhost:5173  (alias: npm run dev)
npm test           # course solvability, generator, gameplay and regression tests
npm run build      # production build → dist/
node scripts/validate-dist.mjs  # check the bundle and release version
npm run preview    # serve the production build locally
```

## Deploying

Vite builds the static site in `dist/`. Relative asset paths support both root and subdirectory hosting.

- **Cloudflare Workers** · use `wrangler.jsonc` to publish the verified `dist/` bundle. Run `npm run build`, `node scripts/validate-dist.mjs`, then `npx wrangler@4.151.2 deploy` from an authenticated Wrangler session. [Workers Static Assets](https://developers.cloudflare.com/workers/static-assets/)
- **GitHub Actions** · `.github/workflows/ci.yml` runs tests, the build and a `dist/` check on pushes to `main` and on pull requests targeting it.
- **Any static file server** · copy `dist/` and serve it. Nothing else is needed.

The game serves its assets from the same origin and uses system fonts. The production page's Content Security Policy permits scripts and connections from that origin. Vite's development server separately allows WebSocket connections for hot reload.

### Saved progress

This browser stores your progress, badges, preferences and records for stages, runs, daily puzzles and workshops for this site. If storage fails, new progress stays in the current tab. **SETTINGS → Reset Progress** clears progress, records, streaks and badges while keeping preferences.

The game preserves compatible older records and settings during migration. A revised layout keeps your clear and starts a separate best time for that stage and any runs containing it. The game uses no accounts, advertising cookies or analytics scripts.

Cloudflare serves the game and handles the network requests needed to deliver it. [Cloudflare privacy information](https://www.cloudflare.com/privacypolicy/)

### SEO / meta

The README and social previews use the same 1200×630 cover at `public/og.jpg`. The bundle also includes JSON-LD (`VideoGame`), a noscript description, `404.html`, `robots.txt`, `sitemap.xml`, and `site.webmanifest`. When setting the public hostname, update `index.html`, `public/sitemap.xml`, `public/robots.txt`, `worker.js`, `src/share/share.js`, `scripts/test-share.mjs` and `scripts/test-challenge.mjs` together.

## Architecture

```text
src/
├── config/          connectors, palette, tier settings, stage layouts, workshop signal paths and puzzle rules
├── engine/          fixed-timestep loop, camera (pan/zoom/minimap), pointer FSM + seat state machine,
│   └── physics/     Verlet integration, distance/surface constraints, sleep/bake
├── gen/             seeded level builder, scene templates, cable layouts and daily rotation
├── render/          canvas layers, equipment startup, workshop panels, cables, sockets and trays
├── game/            session, device status, workshop connections, win and challenge checks, timer, run splits
├── ui/              router, selectors, challenge previews, connection picker, tray, HUD, result card
├── share/           challenge links, before/after capture, Web Share, text copy and PNG download
├── audio/           sound effects and the modular synth sequencer (Web Audio, no audio files)
└── storage/         local progress, badges, stage, run, daily and workshop records, streaks, preferences
```

### How it works

- **Cable physics** · Verlet integration runs at a fixed 60 Hz. Segment length and speed limits damp sudden movement on release. Sleeping cables are drawn from cached paths.
- **Device status** · Each device starts when its required links are complete. The course clock stops on the last connection before the startup sequence plays.
- **Retries** · The seed reproduces each layout. Records distinguish layout revisions and the ordered stages in a run.

## Verification

Run `npm test` to check gameplay and storage without a browser.

- `scripts/validate-levels.mjs` · Checks manifest consistency, port pairing, reachability, initial state, determinism, and world bounds in both modes.
- `scripts/test-gameplay.mjs` and `scripts/test-input.mjs` · Check seating, unplugging, wrong insertions, canceled gestures and timer boundaries.
- `scripts/test-intro.mjs` · Solve all 24 stages in both modes and check minimum moves, device startup, chains, spare sockets and tray clips.
- `scripts/test-daily.mjs` · Checks UTC rollover and verifies that all 128 daily boards are distinct, solvable and selectable on small screens.
- `scripts/test-workshops.mjs` · Solves all ten workshops, including signal dependencies, switcher cuts, tray routing, touch targets and challenge links.
- `scripts/test-patch-audio.mjs` · Checks instrument layers, muting, cleanup, timing and silent play without an audio device.
- `scripts/test-storage.mjs` · Checks stage, run, daily and workshop records, streaks, badges, migration, resets and concurrent saves.
- `scripts/test-challenge.mjs`, `scripts/test-share.mjs` and `scripts/test-card.mjs` · Check link parsing, target times, sharing, downloads and before/after cards.
- After building, `node scripts/validate-dist.mjs` checks assets and headers and compares the package version with both README release badges, the game menu and structured data.

## License

© Neat-Cable 2026, JTechWorks. All rights reserved. No open-source license is granted; the source is published for playing and reference only.
