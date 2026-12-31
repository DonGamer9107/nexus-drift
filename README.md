# Nexus Drift - Open Worlds Ahead

**A 100% procedural open-world driving exploration game running entirely in your browser.** Zero external assets, zero login, zero paid APIs — everything is generated client-side with Three.js.

![Nexus Drift Screenshot](dist/assets/index-Do_qgbMQ.js)

---

## Quick Start

```bash
npm install        # installs dependencies (three, vite)
npm run dev        # starts dev server at http://localhost:5173
npm run build      # produces self-contained dist/ bundle
npm run preview    # serve dist/ locally to verify
```

## Controls

| Key | Action |
|-----|--------|
| `W` / `↑` | Accelerate / Throttle |
| `S` / `↓` | Brake / Reverse |
| `A` / `←` | Steer Left |
| `D` / `→` | Steer Right |
| `Space` | Handbrake / Drift |
| `Shift` | Boost / Afterburner |
| `C` | Cycle Camera Mode (chase → orbit) |
| `T` | Advance Time +3 hours |
| `H` | Honk horn → nearby NPCs party-jump (silly feature!) |
| `Q` | Cycle Quality preset (High ↔ Medium ↔ Low) |
| `M` | Mute / Unmute Audio |
| `R` | Reset car to last passed gate |
| `Esc` / `P` | Pause / Open Settings |
| `Enter` / `Start` | Begin / Resume from menu |

## Quality Presets

| Preset | Shadow Maps | Bloom | Pixel Ratio | Prop Density | Fog Distance |
|--------|-------------|-------|-------------|--------------|--------------|
| **High** (default) | 2048×2048 | Enabled | min(dpr, 2.0) | 1.0 (full) | 900 units |
| **Medium** | 1024×1024 | Disabled | min(dpr, 1.5) | 0.6 (reduced) | 650 units |
| **Low** | Disabled | Disabled | 1.0 | 0.35 (sparse) | 450 units |

Press `Q` or click the quality pill in the HUD to cycle presets. Changes apply live — no reload needed. Settings auto-save.

## Save System

All progress persists via `localStorage` (key: `nexus_drift_save_v1`):
- Collected orbs remain collected across sessions
- Best mission time persists
- Quality, mute, volume, camera mode saved
- Mission progress (gates completed)

## Features

- **Open-world city + coastal district**: 1200×1200 units, dynamic day/night cycle, procedurally generated buildings
- **Drivable vehicle**: Arcade physics with weight transfer, drifting, boost, skid marks
- **Human NPCs**: Recognizable humanoids on sidewalks; honk horn → they party-jump (unique silly feature)
- **30 collectible orbs**: Scattered across city and coast; persistent per save
- **Mission "Nexus Rush"**: 8 checkpoint gates with timer + confetti on completion
- **6 quality tiers**: Live switching with auto-save
- **Audio engine**: Engine rev, boost whoosh, drift noise, honk, chimes, ambient wind
- **Minimap**: Bottom-left — shows city layout, water, collected orbs, next gate
- **100% self-contained**: No external GLB/models, no CDNs, no login required

## Deployed

- **GitHub**: `https://github.com/DonGamer9107/nexus-drift` (repo auto-created on push)
- **Vercel**: URL pending auto-deployment after repo push
- **GitHub Pages fallback**: `https://dongamer9107.github.io/nexus-drift/`

---

*Built with Three.js r188, Vite 8.4.6 — 100% procedural, zero external assets.*