# PlayGround

<!-- omgithub:readme:start -->
## 🚀 Build, play, and remix with OMGithub

**Created using [OMGithub.com](https://go.ondev.store/).**

[![OMGithub](https://img.shields.io/badge/OMGithub-Open%20project-orange?style=for-the-badge)](https://go.ondev.store/marraadolfostudio-arch/PlayGround)
[![GitHub](https://img.shields.io/badge/GitHub-Source-181717?logo=github&style=for-the-badge)](https://github.com/marraadolfostudio-arch/PlayGround)

- 🎮 [Open the project](https://go.ondev.store/marraadolfostudio-arch/PlayGround).
- ✨ [Remix this project](https://go.ondev.store/marraadolfostudio-arch/PlayGround?remix=1).
- 💻 [Explore the source](https://github.com/marraadolfostudio-arch/PlayGround).
- 🛠️ [Check build runs](https://github.com/marraadolfostudio-arch/PlayGround/actions).
- 🐛 [Report an issue](https://github.com/marraadolfostudio-arch/PlayGround/issues).
- 👤 [Explore the creator's projects](https://go.ondev.store/marraadolfostudio-arch).
- 🌍 [Create with OMGithub](https://go.ondev.store/).
<!-- omgithub:readme:end -->

---

## Minecraft 3D

A complete, self-contained voxel sandbox that runs entirely in the browser with Three.js. No textures, images, audio files or network services are fetched at runtime — the block atlas, icons, cracks, water and sound effects are all generated procedurally.

### Play

Serve this folder over HTTP (ES modules require a web server) and open `index.html`:

```bash
python3 -m http.server 3002
# then visit http://localhost:3002/
```

Or use the project's existing start script / preview server.

### Features

- **Seeded island worlds** with hills, mountains, snow peaks, deserts, beaches, oak forests, caves with coal/iron/gold/diamond ores, flowers, tall grass and pumpkins.
- **Mining and building** with 27 placeable blocks, 5-step block cracking, break particles, block highlight, middle-click pick-block and 6-block reach.
- **Hotbar and block library** — choose a slot (keys `1`–`9`, scroll wheel or click), then open the library with `E` to load any block.
- **Survival-style movement** — walking, sprinting, jumping, swimming and buoyancy, plus a creative fly mode (`F` or double-tap Space).
- **Dynamic sky** — 10-minute day/night cycle, moving sun and moon, stars, drifting voxel clouds, fog, golden-hour lighting and night-time moonlight. `T` cycles time of day.
- **Passive mobs** — pigs, sheep and chickens that wander, avoid water and look around.
- **Save & continue** — worlds, edits, position, time, hotbar and stats auto-save to `localStorage`; pause with `P`/`Esc` to resume, quit or adjust volume, sensitivity and time.
- **Desktop and touch controls** — pointer-lock mouse look, WASD + keyboard, and on-screen joystick, drag-to-look, Mine/Place/Jump/Fly/Blocks buttons with responsive phone and landscape layouts.

### Controls

| Action | Desktop |
| --- | --- |
| Move / Look | `WASD` or arrows / mouse |
| Jump / Fly up | `Space` (double-tap toggles fly, `F` also toggles) |
| Sprint / Fly down | `Shift` |
| Mine / Place / Pick block | Left click (hold) / Right click (hold) / Middle click |
| Hotbar | `1`–`9`, scroll wheel or click a slot |
| Block library | `E` (or `Esc` to close) |
| Pause | `P` or `Esc` |
| Cycle time of day | `T` |
| Mute sound | `M` |
| Debug overlay | `F3` |

### Saving

- State is stored under `minecraft3d.save.v1` (world seed, block edits, player, time, stats, hotbar) and `minecraft3d.settings.v1` (volume, mute, sensitivity).
- First Play creates a default island; entering a seed and starting New World (or `Enter` in the seed field) generates a fresh world.
- Starting a new world while a save exists asks for confirmation from the title screen.

### Project layout

| File | Purpose |
| --- | --- |
| `index.html` | Menu, HUD, pause/inventory dialogs, touch controls and styles |
| `src/main.js` | Game loop, player physics, input, interaction, saves and UI |
| `src/world.js` | Seeded terrain generation, chunk meshes, edits and persistence |
| `src/mesher.js` | Voxel chunk meshing, baked ambient occlusion, plants, water, held item |
| `src/textures.js` | Procedural block atlas, icons, crack stages and water texture |
| `src/blocks.js` | Block registry and inventory order |
| `src/sky.js` | Sky dome, sun/moon, stars, clouds, fog and lighting |
| `src/mobs.js` | Passive animals and wandering AI |
| `src/audio.js` | Procedural WebAudio sound effects and ambience |
| `src/noise.js` | Noise, hashing and math helpers |
| `vendor/three.module.js` | Local Three.js module |
