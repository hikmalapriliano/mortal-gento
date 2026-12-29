# Kaizan vs Shura (3D Mode)

A 3D browser fighting game set in a rain-soaked ancient temple courtyard, powered by **Three.js** and animated **glTF 2.0 (`.glb`)** models.

## 3D Assets (GLB)

- `assets/models/kaizan.glb`: Articulated 3D Kaizan fighter with 13 embedded glTF animations
- `assets/models/shura.glb`: Articulated 3D Shura fighter with 13 embedded glTF animations
- `assets/models/arena.glb`: Full 3D temple courtyard with wet flagstones, left pavilion, stone statues, right arched gatehouse, fire braziers, and mountain pagoda backdrop

You can regenerate all `.glb` files anytime with:

```bash
node scripts/generate-glb.mjs
```

Or replace any `.glb` in `assets/models/` with custom Blender/Mixamo models (standard glTF `+Z` forward, `Y` up).

## Features

- Full 3D Three.js renderer with soft shadows, flickering brazier firelights, thunder flashes, 3D rain, and additive hit/ember particle bursts
- Frame-data combat (startup, active, recovery) at fixed 60 Hz
- Blocking, combo canceling (`J -> K -> L`), 4-bar super meter, 3D elemental projectiles
- Real-time 3D cinematic Ultimate cutscene, best-of-3 rounds, CPU opponent
- Toggleable camera mode (`C`): Classic 2.5D or Dynamic 3D
- Synthesized Web Audio sound effects and rain/thunder/taiko ambience
- Keyboard and responsive mobile touch controls

## Controls

| Action | Key |
| --- | --- |
| Move / block | `A`, `D` (hold back to block) |
| Jump / crouch | `W` / `S` |
| Punch / kick | `J` / `K` |
| Special (1 bar) | `L` |
| Ultimate 3D (4 bars) | `I` |
| Toggle camera (2.5D / 3D) | `C` |
| Mute audio | `M` |

## Run Locally

Because browsers block loading `.glb` files over `file://`, start a local HTTP server in this folder:

```bash
python -m http.server 8000
```

Then open `http://localhost:8000` in your browser (or double-click `start-local.bat` on Windows).
