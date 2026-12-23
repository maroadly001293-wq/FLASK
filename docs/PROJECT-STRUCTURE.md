# FLASK — Project Structure

This reorganization keeps the existing classic-script runtime. It does not convert files to ES modules or alter gameplay logic.

## Layout

- `index.html` — existing entry redirect.
- `play.html` — game page and ordered classic-script loader.
- `styles/style.css` — game interface styles.
- `vendor/three.min.js` — Three.js runtime.
- `vendor/GLTFLoader.js` — GLTF loader plugin; must load after Three.js.
- `src/core/game.js` — scene setup, camera, player loop, input, and startup. Loaded last.
- `src/player/player.js` — Bill model, skeleton, anchors, and pose/IK helpers.
- `src/weapons/weapon.js` — M1911 implementation.
- `src/weapons/melee.js` — knife and Arsenal/swap system.
- `src/weapons/vss.js` — VSS implementation.
- `src/world/world.js` — map loading, collision, raycasts, and movement support.
- `src/audio/audio.js` — sound asset decoding and movement audio.
- `src/combat/ballistics.js` — projectile and impact-mark logic.
- `assets/models/` — all original GLB models.
- `assets/sounds/` — all original audio files.
- `docs/characters/` — Bill character profile.
- `docs/weapons/` — historical M1911 patch notes.

## Required script order

`play.html` deliberately preserves the original dependency order:

1. Three.js
2. GLTFLoader
3. Player
4. M1911 / Weapon
5. World
6. Audio (extends `Weapon.sound`)
7. Melee (creates `Arsenal`)
8. VSS (registers with `Arsenal`)
9. Ballistics
10. Game (starts and connects the systems)

These files still share browser globals (`THREE`, `Player`, `Weapon`, `World`, `Sounds`, `Melee`, `Arsenal`, `VSS`, `Ballistics`, and `GAME`). Do not add `type="module"`, reorder these script tags, or rename those globals without a separate migration plan.

## Change boundary

Only file locations and references to those locations were changed. Model/audio bytes, gameplay source logic, HTML UI, CSS rules, and existing version query strings were preserved.
