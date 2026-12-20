FLASK / ROGER-ZAT — M1911 weapon patch

Files in this patch:
- game.js, play.html, style.css, weapon.js: weapon controller, HUD, and controls.
- player.js: preserves GLTFLoader's correct per-texture color-space settings.
- models/colt_m1911_a1.glb: supplied rigged M1911 A1 model.
- models/m1911_round.glb: one reusable round mesh extracted from the earlier Colt model.

Install by overlaying the files onto the FLASK repository root. Put both GLB files inside the existing models/ directory.

Controls:
Desktop: WASD move, mouse look, left click fire, right click aim, R reload, F inspect, Shift sprint.
Touch: FIRE, AIM, RELOAD, CHECK, RUN buttons. Camera switching remains on the camera button.

Notes:
- Magazine capacity is 9; reserve starts at 45.
- Partial reload is supported.
- Reload/inspect are stylized game-only presentation animations, not a mechanical firearm simulation.
- The previous GLB's Bullet mesh is a complete round, not a separate empty casing. The casing effect is therefore a lightweight visual approximation.
- The M1911 A1 model credit is shown in play.html: lokeig (Sketchfab), CC BY-NC 4.0. This license is non-commercial; obtain separate permission before commercial use.
- JavaScript syntax and GLB container integrity were checked. Full visual/runtime testing on a real phone and GitHub Pages deployment have not yet been completed.
