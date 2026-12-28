<p align="center"><img src="assets/wordmark.svg" alt="VORTEX" width="320"></p>

# VORTEX: Interactive Physics Playground

*Manipulate the invisible.*

A real-time particle sandbox built with HTML, CSS, vanilla JavaScript and Canvas 2D. No frameworks, no build step, no network requests beyond its own files.

## Features

- Fixed-timestep engine with spatial-grid collisions, walls and four boundary modes
- 12 interaction tools and a particle inspector, for mouse, touch, pen and keyboard
- 6 customisable materials and 10 environments with simulation-rendered previews
- 7 colour modes, 3 performance modes and automatic quality reduction
- 6 challenges measured from live simulation state, with local best times
- Save, load, JSON export and validated import, PNG screenshots
- Presentation mode, cinematic intro, reduced-motion support

## Physics engine

Each step (1/60 s) accumulates forces, integrates with semi-implicit Euler, resolves particle pairs through a uniform grid, then walls (swept, to prevent tunnelling) and boundaries. Frame time is clamped, acceleration and speed are capped, and non-finite values are reset.

**These are simplified approximations, not a scientific model.** Gravity is a softened inverse-square pull that fades at its radius. "Magnetic" sources are point poles that attract or repel charged particles and rotate their velocity. Vortices steer particles toward a target swirl velocity.

## Tools

| Tool | What it does |
| --- | --- |
| Gravity Well | Places a draggable attractor with adjustable mass and radius |
| Black Hole | Softened singularity; particles vanish at the event horizon |
| Repulsor | Hold to push particles away |
| Magnetic Field | Positive or negative pole with field lines |
| Vortex | Clockwise or counterclockwise swirl with inward pull |
| Particle Cannon | Drag to aim, release to fire |
| Explosion | Radial impulse, shockwave and sparks |
| Particle Brush | Paint particles with chosen material, colour, mass and charge |
| Eraser | Removes particles, fields and walls |
| Wind Stream | Drag to set direction; persistent or temporary |
| Freeze Field | Temporarily immobilises a region |
| Boundary Builder | Draws walls with thickness and elasticity |
| Inspector | Select particles, fields and walls; edit or delete them |

## Environments

Singularity, Neon Galaxy, Magnetic Storm, Plasma Reactor, Quantum Chaos, Gravity Chamber, Cosmic Collision, Vortex Tunnel, Zero Gravity, Empty Laboratory.

## Screenshots

![Main laboratory](assets/screenshot-main.png)
![Environment selector](assets/screenshot-environments.png)

## Stack and architecture

HTML5, CSS3, ES modules, Canvas 2D, inline SVG, localStorage. Web Workers are not used: the physics step is small enough to run on the main thread.

```mermaid
flowchart LR
  UI[UI and shortcuts] --> App[app.js loop]
  Tools[Pointer and keyboard tools] --> World
  App --> World[World: fixed-step simulation]
  World --> Forces & Collisions & Grid[Spatial grid]
  App --> Renderer[Canvas renderer]
  World --> Challenges
  World <--> Storage[Scenes and JSON]
```

```
index.html
assets/        logo, favicon, wordmark, social preview, screenshots
css/           variables, reset, layout, components, animations, responsive
js/app.js      wiring and main loop
js/config.js   palette, materials, limits, defaults
js/engine/     simulation, physics, particles, forces, collisions, spatial grid, renderer
js/tools/      tool definitions and pointer handling
js/presets/    environments
js/ui/         controls, panels, inspector, shortcuts, notifications, intro
js/storage/    saved scenes, import and export
js/challenges/ challenge rules
tests/         Node tests
```

## Run locally

ES modules need a server; opening `index.html` directly will not work.

```bash
python -m http.server 8000     # then open http://localhost:8000
```

Or use **Open with Live Server** in VS Code. Run tests with `npm test` (Node 18 or newer, no install needed).

## Deploy to GitHub Pages

1. Create a repository named `VORTEX` at https://github.com/sagnic05.
2. From this folder:
   ```bash
   git init
   git add .
   git commit -m "Add VORTEX"
   git branch -M main
   git remote add origin https://github.com/sagnic05/VORTEX.git
   git push -u origin main
   ```
3. In **Settings → Pages**, choose *Deploy from a branch*, `main`, `/ (root)`.

Expected repository: https://github.com/sagnic05/VORTEX. Expected site: https://sagnic05.github.io/VORTEX/. Neither exists until you create it.

## Keyboard shortcuts

| Key | Action |
| --- | --- |
| `Space` | Play / pause |
| `.` | Single step |
| `R` | Reset scene |
| `G` | Gravity Well |
| `B` | Black Hole |
| `Q` | Repulsor |
| `M` | Magnetic Field |
| `V` | Vortex |
| `C` | Particle Cannon |
| `E` | Explosion |
| `P` | Particle Brush |
| `X` | Eraser |
| `W` | Wind Stream |
| `Z` | Freeze Field |
| `L` | Boundary Builder |
| `I` | Particle Inspector |
| `S` | Save scene |
| `F` | Fullscreen |
| `H` | Toggle interface |
| `Delete` | Delete selected |
| `Arrows + Enter` | Use the tool from the keyboard (canvas focused) |
| `Esc` | Close or cancel |
| `?` | Shortcut guide |

## Performance

On integrated graphics, use **Balanced**, or **Performance** if the frame rate drops. Trails and glow cost the most. High particle counts need **Cinematic** mode (Ultra is disabled on phones and devices reporting 4 or fewer cores or 4 GB or less). Frame rate depends on your hardware.

## Limitations

- Offline use after loading relies on the open tab; there is no service worker, so reloading offline depends on the browser cache.
- Fullscreen is unavailable in some mobile browsers, notably on iPhone.
- There is no pinch gesture, to avoid conflicts with tools.
- The social preview is SVG; many social sites require a PNG.

## Future improvements

Service worker for offline reloads, undo and redo, shareable scene links.

## Licence

[MIT](LICENSE)

## Author

**Sagnic Bhattacharyya**: https://github.com/sagnic05
