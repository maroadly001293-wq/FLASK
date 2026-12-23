FLASK / ROGER-ZAT — M1911 patch v2 (branch feature/m1911-gameplay)
Date: 2026-12-20

FILES CHANGED IN THIS PATCH
- weapon.js   : rewritten (bone animation, reload, inspect, casing, sounds, hold-to-fire).
- game.js     : ONE small change — camera FOV narrows slightly while aiming (Weapon.aimBlend).
- play.html   : only cache-busting version strings (?v=...-m1911-2).
- style.css   : touch-button layout/sizes; RUN moved above the joystick; look hint moved to the top-right.
- player.js, three.min.js, GLTFLoader.js, models/ : NOT changed.

WHAT NOW WORKS (tested in headless Chromium with software WebGL — see "NOT TESTED")
- Bones found by name at runtime (slide, trigger, hammer, bolt_catch, mag_ejection_button; the 8th joint is the auto-created GLTF_created_0_rootJoint and is not animated).
  Movement axes are derived from the model itself, nothing is hard-coded.
- Fire: slide goes back and returns, trigger is pulled, hammer falls and is re-cocked, muzzle flash, spring recoil, casing ejected.
- Last round: slide stays locked back, bolt_catch rises, further trigger pulls only "click" (EMPTY).
- Reload (works after even ONE shot): mag-release button pressed -> magazine drops to the floor as a separate object ->
  new magazine rises into the grip -> ammo filled (capacity 9, reserve reduced by the amount actually loaded) ->
  if the slide was locked back, it is released and snaps forward. Cannot fire during reload, cannot start a second reload,
  "MAG FULL" when full, "NO RESERVE" when reserve is 0.
- Inspect/CHECK: shows both sides of the gun and pulls the slide part-way back (chamber check), then returns on its own. Firing cancels it.
- Aim / Sprint / Inspect / Reload are mutually exclusive in a clean way (aim wins over run; reload/inspect hide the sprint pose; firing briefly lowers the sprint pose).
- Sprint: gun held in ONE hand beside the head, muzzle raised.
- Touch: FIRE can be held for repeated shots (shot cooldown respected); AIM/RUN are hold buttons; RELOAD/CHECK are taps. Each button only reacts to its own finger.
- Desktop: left mouse (hold) fires, right mouse aims, Shift runs, R reload, F inspect (as before).
- Casing: small brass cylinder (m1911_round.glb is a FULL round and is not used as a casing). Falls, bounces, then rests on the floor.
- Sounds: synthesized with WebAudio (no audio files): shot, dry click, slide, magazine out/in, casing tick. They start after the first tap/click.
- The metal parts got a tiny generated environment map so the gun no longer renders almost black.

KNOWN LIMITS
- safety_grip is not animated (no visible need).
- No hands/arms: the magazine simply rises into the grip.
- Sounds are synthetic placeholders; real audio files can replace Snd.* later.
- Casing and magazine physics only collide with the floor (y = 0).

NOT TESTED
- On a real phone / real GPU. Frame rate on a real device is unknown.
- Real pointer lock on desktop (its request was stubbed in the automated test).
- Real audio output (no speakers in the test environment; code only checked for errors).
- Not merged into main. Not published to GitHub Pages.

LICENSE NOTE
- The GLB's own metadata says: "Colt M1911 A1 - GAME READY & RIGGED" by Peanut_Butcher, CC-BY-4.0.
  play.html credits "lokeig, CC BY-NC 4.0". Please check which one is correct for the file you downloaded and fix the credit line.


==================== PATCH v3 (2026-12-21) — hand + magazine fix ====================
FILES: weapon.js, game.js, player.js, play.html (version strings), README-M1911-PATCH.txt

1) FLOATING MAGAZINE — FIXED
   The node "Magazine_LOW_0" inside colt_m1911_a1.glb is a SPARE magazine that the model author placed 17.7 cm to the side of
   the gun. It was being drawn there. It is now seated in the grip (position measured from the model, not guessed) and is the
   magazine used by the reload animation.

2) CHARACTER'S RIGHT HAND NOW HOLDS THE GUN
   - player.js: new Player.holdGun() = two-bone IK for Bill's right arm (upper arm + forearm) so the hand follows a target,
     plus Player.curlFingers() that closes the four fingers around the grip. Right-finger bones are collected on load.
   - weapon.js: a "grip" frame (Weapon.grip) is attached to the gun; Weapon.holdHand() feeds it to the IK every frame.
     Weapon.keepInReach() pulls the gun back toward the shoulder when a pose would be further than the arm can reach, so the
     gun can never separate from the hand. The gun base pose is closer to the body for the same reason.
   - game.js: calls Weapon.holdHand(dt) right after Weapon.update(dt).
   - The left arm keeps its normal walking swing. Walking no longer swings the right arm (it holds the gun).
   Tunables if you want to adjust the grip: Weapon.gripPos, Weapon.gripTiltDeg, Weapon.gripYawDeg (weapon.js top),
   Player.gripCurl (player.js).

3) player.js — IMPORTANT CORRECTION to the "Correct player anchor bounds" edit
   That edit replaced the head bounding boxes with Box3.setFromObject(), which adds the mesh node's transform. Result: in HELMET
   and EYES views the camera ended up more than 1 metre away from the body (chest view was fine). The bounds are computed from
   the geometry again, exactly as before; all the new safety checks / error handling from that edit are kept.

TESTED (headless Chromium, software WebGL): hand and arm in chest / helmet / eyes views, ready / aim / sprint / reload / inspect poses,
fire, empty, dry fire, reload from locked slide, touch buttons, keyboard, no console errors.
NOT TESTED: a real phone, real GPU speed, real audio output, real pointer lock.
Known: in the CHEST view the camera is in front of the shoulder, so while aiming the arm is seen crossing the lower-right of the screen.
