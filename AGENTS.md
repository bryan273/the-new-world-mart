# PENGUIN MART · 企鹅便利店 - Mandatory Quality, Immersion & Craft.qq Contract

Every agent, subagent, and `/teamwork` worker operating in `C:\Users\bryan\Documents\WebGames\the-new-world-mart` MUST obey these rules without exception.

## 1. Zero-Typing Autonomy & Locked Competition Requirements
- **Store Identity**: `PENGUIN MART · 企鹅便利店` (`24小时营业 · 04号分店`).
- **Bilingual & Voiceover Law**: Default locale MUST be Simplified Chinese (`zh`) with instant 1-click `简体中文 | EN` toggle on Title Screen and HUD, single-language title per locale, and synchronized Mandarin (`vo_zh_*.ogg`) + English (`vo_en_*.ogg`) voiceovers.
- **100% `craft.qq.com` (`js3d` / `lightgame`) Compliance**:
  - `vite.config.ts` MUST keep `base: './'`.
  - `dist/` total size MUST stay `<= 32 MB`.
  - **ZERO external HTTP/HTTPS requests** (no Google Fonts, no external CDNs; inline SVG `xmlns` only).
  - **ZERO em-dashes** and **ZERO HUD emojis** across `src/`.
- **Zero Mid-Run Questions & Ban Fake Scores**: Do NOT interrupt Bryan mid-run with minor technical questions, and NEVER self-assign fake scores ("9.9/10" or "Gold Master") without passing all 4 Gates below.

## 2. Known V4.5 Visual & Gameplay Defects (Fix All Before Final Video)
1. **Slice 1 - Opening 3D Handover Rig, Animation & Mesh Cleanup (`02_intro_in_engine.png`)**:
   - In the live in-engine 3D opening scene, the Store Manager (`店长`) stands in a stiff diagonal **mannequin A-pose** AND has a **black rectangular block protruding from his chest/neck**. Bind proper natural `idle` / `talk` / `walk` skeletal animations on the Store Manager and remove/fix the protruding chest block mesh.
2. **Slice 2 - Counter Props, Shelf Realism & Non-Blocking Cashier Hands (`03b`, `03c`)**:
   - Replace the untextured matte-black `BoxGeometry` block + flat white slab sitting left of the POS register with a textured diegetic convenience-store receipt printer / tissue dispenser prop, and vary/texture repetitive neon cubes on store shelves.
   - When looking closely at the 3D Countertop CRT monitor (`03c_counter_crt_fullscreen.png`) or POS LCD, automatically tuck/lower empty resting `CashierHands` so the left hand NEVER clips across or blocks the CRT screen.
3. **Slice 3 - Clean Mobile Landscape HUD & Non-Overlapping Subtitles (`16_mobile_landscape.png`)**:
   - Eliminate duplicate `[V]` buttons on mobile landscape (currently both `紫外验钞笔 [V]` in `.counter-quickbar` and `UV [V]` touch button render simultaneously).
   - Add clean vertical spacing so center interaction pill (`[E] 收银机`) NEVER touches or overlaps `#subtitle-box` (`韦尔先生 (电话)`).
4. **Slice 4 - True Zero-Teleport First-Time Player Flow & Smooth Gameplay Video**:
   - Ensure a real player using only mouse-look, `WASD`, `[E]`, `[V]`, `[R]`, `[H]`, `[Tab]`, and `[C]` (ZERO `window.__GAME_DEBUG__.teleport` cheats!) can smoothly complete: Intro -> Wall Time Clock `[E]` -> Clipboard `[Tab]` -> Customer #1 full 4-step checkout (Scan -> Pack Bag -> UV Cash -> Change/Handover) -> Anomaly encounter (Fake Rule #6 UV reveal / Louver Cabinet stealth breath hold) at `>= 50 FPS`.

## 3. Mandatory 4-Gate Pipeline (Builder Never Grades Its Own Work)

### Gate 1: Build, Size & Craft.qq Hygiene (`exit code 0`)
Run via unified runner:
```powershell
python scripts/qa/run_all_penguin_gates.py
```
Enforces: `npm.cmd run build` (`0` TypeScript/Vite errors), `dist/ <= 32.0 MB`, `0` em-dashes in `src/`, `0` external `http(s)://` URLs in `src/` & `index.html`, and `4/4` Playwright E2E suite (`npm.cmd run test:e2e`).

### Gate 2: Real-Input Zero-Teleport Blind Player Bot + HUD Overlap & Video Recorder (`exit code 0`)
Executed automatically inside `run_all_penguin_gates.py` (`node scripts/qa/penguin_blind_user_video_qa.mjs`):
- Drives the cashier from Title Screen -> In-Engine Intro -> Walking (`WASD` + smooth mouse yaw/pitch, **ZERO `teleport()` calls**) -> Time Clock punch-in -> Clipboard -> Customer #1 checkout -> CCTV check, on both Desktop (`1280x720`) and Mobile Landscape (`844x390`).
- Automatically fails (`exit code 1`) on ANY of:
  1. Console error, uncaught pageerror, or failed asset request (`404`).
  2. Geometric HUD bounding-box overlap (`> 120 px^2`) between visible HUD panels, prompts, quickbars, touch controls, and `#subtitle-box` on Desktop or Mobile Landscape.
  3. Duplicate `[V]` / action buttons simultaneously visible on Mobile Landscape.
  4. Locomotion or objective stall (player unable to reach and punch the Time Clock via real `WASD` + `[E]`).
- Outputs `scripts/qa/out/blind_playtest_report.json` plus smooth recorded `.mp4` videos (`penguin_desktop_journey.mp4` and `penguin_mobile_landscape.mp4`) and high-res frame contact sheets.

### Gate 3: Independent Fresh-Context Blind Critic (`VERDICT: APPROVE`)
- A separate read-only `blind-critic` worker/subagent inspects all screenshots in `tests/e2e/screenshots/` and `scripts/qa/out/` plus extracted frames from the recorded `.mp4` videos.
- Rejects by default (`VERDICT: REJECT`) if ANY A-pose character, chest block artifact, raw untextured counter box, hand blocking CRT/POS, or UI overlap remains.

### Gate 4: Video-First Smooth Playthrough Deliverable (`.mp4`)
- Bryan reviews via smooth `.mp4` video first before playing manually.
- Deliver `scripts/qa/out/penguin_desktop_journey.mp4` (and updated master gameplay showcase `.mp4` if full shift changed), audited and approved by `blind-critic`, before reporting completion to Bryan.

## 4. V5 Auto-Learned Technical Guardrails
- **Close-Up `face_lunge` Framing (`JumpscareDirector.ts`)**: Always call `alignHeadToEyeLevel()` every frame during `SNAP_AND_LUNGE` and `PEAK_STRIKE` while holding `face_lunge` in its upright claw-apex micro-spasm (`0.468s +- 0.022s`) at `LUNGE_DIST_M = 0.84` (`SpotLight` intensity `<= 4.2`), preventing forward spine bow from dropping the entity's face below the camera lens or blowing out pale skin textures.
- **Viewmodel Socket Roll (`CashierHands.ts`)**: `RightPalmGripSocket` in `cashier_viewmodel_hands.glb` carries a `180 deg` Z-roll (`r = [0, 0, 1, 0]`); attach base-origin held items with socket-local offset `(-0.088, 0.052, -0.098)` and quaternion `(-0.2941, -0.2218, -0.8945, 0.2532)` so items stay upright in front of the right fingers clear of the forearm cuff and never block the POS LCD or 3D CRT (`isLookingAtCounterScreen` `dot > 0.962`).
- **Look Comfort & Top-Bar Clearance (`InputManager.ts`, `UIManager.ts`, `styles.css`)**: Keep pointer-lock base sensitivity at `0.00172` H / `0.00152` V (`0.0024` / `0.0021` trackpad drag) with `softCompressLookPx` spike knee compression (`190px` recenter-glitch guard), `[` / `]` live hotkeys, and Pause/Settings `0.25x..2.50x` slider; keep `.pointer-lock-hint` compact (`left: 48%`, `max-width: min(300px, calc(100vw - 920px))`) and call `updatePointerLockHint()` inside every `open*()` modal method so it never collides with `.hud-toolbar` or leaks behind modals.
- **All-Shift Counter Magnet (`GameEngine.ts`)**: Keep `preferredTargetId` active on Shift 2+ during checkout while hiding only the floating `#hud-waypoint` tutorial arrow (`!showCheckoutWaypoints`), and suppress `#hud-waypoint` / `#btn-hud-interact` during `awaiting_change` so the 3D POS LCD stays unobstructed.
