# NeonRoll

An original endless 3D runner for the browser. Steer a glowing orb down a never-ending neon slope: jump gaps, dodge blocks, ride curves and sliding platforms while the speed keeps climbing.

Static site: HTML, CSS and plain JavaScript ES modules, with a self-hosted copy of Three.js. No build step, no backend, no tracking.

## Pages

| URL | What it is |
| --- | --- |
| `/` | Home: intro and Play Now |
| `/play/` | The game |
| `/how-to-play/` | Controls, hazards, scoring, tips |
| `/leaderboard/` | Your top 10 runs (stored in this browser) |
| `/settings/` | Graphics quality, volume, steering sensitivity, player name, FPS counter |
| `/about/` | About the project and credits |

Every page lives in its own folder as `index.html`, so URLs are clean (`/play/`). All links and asset paths are relative, so the site works at a domain root or in any GitHub Pages project subfolder.

## Controls

- **A / D** or **← / →**: steer
- **Space / Enter**: start, or play again
- **Esc / P**: pause and resume (the game also pauses when the tab is hidden)
- **Touch**: hold the left or right half of the game, or swipe sideways

## Run locally

ES modules and the import map need a real HTTP server (opening the file directly with `file://` will not work).

```bash
cd NeonRoll
python3 -m http.server 8000
```

Then open <http://localhost:8000/>.

To check it works under a subfolder the way GitHub Pages serves a project site, serve the parent folder instead and open `http://localhost:8000/NeonRoll/`:

```bash
cd .. && python3 -m http.server 8000
```

Add `?debug` to the play URL (for example `/play/?debug&seed=42`) to get a deterministic track, track validation warnings in the console and a `window.__neonroll` object for testing.

## Deploy to GitHub Pages

1. Create a new GitHub repository (for example `NeonRoll`) and push this folder to its `main` branch.
2. In the repository, open **Settings → Pages**.
3. Under **Build and deployment**, choose **Deploy from a branch**, pick `main` and `/ (root)`, then **Save**.
4. After a minute the site is live at `https://<your-username>.github.io/NeonRoll/`.

The `.nojekyll` file tells GitHub Pages to serve the files as they are, without a Jekyll build.

## Project structure

```
NeonRoll/
├── index.html              Home
├── play/ how-to-play/ leaderboard/ settings/ about/   (each has index.html)
├── css/
│   ├── style.css           Site styles, grid backdrop, nav, forms
│   └── game.css            Game stage, HUD, overlays, touch zones
├── js/
│   ├── site.js             Mobile menu, footer year
│   ├── storage.js          Settings + leaderboard (localStorage), quality presets
│   ├── home.js  leaderboard.js  settings.js  toast.js
│   └── game/               Game modules (entry: main.js)
├── audio/sfx.js            Web Audio synthesised sound effects (no audio files)
├── assets/                 logo.svg, favicon.svg
└── vendor/three/           Three.js r170 (three.module.min.js, MIT licence)
```

## Settings and storage

Settings are saved in `localStorage` under `neonroll.settings.v1` and the leaderboard under `neonroll.leaderboard.v1`. Graphics quality presets (defined in `js/storage.js`):

| Preset | Pixel ratio cap | Antialias | Shadows | Track drawn ahead | Glow / trail | Particles |
| --- | --- | --- | --- | --- | --- | --- |
| Low | 1 | off | off | 140 m | off | 0 |
| Medium | 1.5 | on | off | 220 m | on | 120 |
| High | 2 | on | on | 320 m | on | 260 |

## Licence and credits

Game, website, logo and sounds are original work for this project. Three.js is © three.js authors, MIT licence (see `vendor/three/LICENSE`).
