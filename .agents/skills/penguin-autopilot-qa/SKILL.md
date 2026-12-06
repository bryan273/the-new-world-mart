---
name: penguin-autopilot-qa
description: >-
  Zero-typing 4-slice execution, zero-teleport blind player video QA, adversarial
  visual critique, and craft.qq.com compliance pipeline for PENGUIN MART · 企鹅便利店
  (C:\Users\bryan\Documents\WebGames\the-new-world-mart). Use whenever the user runs
  /teamwork, /swarm, /plan, or /grill-me on Penguin Mart / New 3D Browser Game Plan.
---

# PENGUIN MART · 企鹅便利店 - 4-Slice Autopilot & Blind Video QA Skill

Always read root [AGENTS.md](../../../AGENTS.md) first. Do NOT interrupt Bryan mid-run with minor technical questions, and NEVER use em-dashes or self-award fake scores.

---

## `/teamwork` (`/swarm`) Closed-Loop Execution Protocol

### Step 1: Coordinator Setup & Automatic Carbon / Neon Model Routing
1. Load `swarm_pane` (`C:\Users\bryan\.gemini\antigravity\builtin\skills\swarm_pane\SKILL.md`) before adding workers.
2. Call `swarm(action="title", title="Penguin Mart 3D Final Visual & UX Polish")`.
3. Call `swarm(action="models")` once to inspect available models:
   - **Carbon / Pro-tier model (default):** Assign to `builder` (Three.js, Blender `.glb` props/animations, CSS/HUD) and `blind-critic` (strict visual & video frame auditor).
   - **Neon / Flash-tier model (if listed):** Assign to `qa-runner` (executes `python scripts/qa/run_all_penguin_gates.py`).
   - Use `swarm(action="model", ...)` automatically if any worker hits quota/capacity.
4. Maintain a `1800s` watchdog (`schedule(DurationSeconds=1800, TimerCondition="any")`) whenever workers run in the background, and cancel all active timers once 100% finished.

### Step 2: Spawn Focused Workers Across the 4 Slices
Execute strictly one slice at a time (**Slice 1 -> Slice 2 -> Slice 3 -> Slice 4** from `AGENTS.md` Section 2):
1. **`builder`** (`workspace: "share"`, Carbon/Pro model):
   - **Slice 1:** Fix Store Manager stiff A-pose + protruding black chest block in the live 3D opening handover scene (`02_intro_in_engine.png`).
   - **Slice 2:** Replace untextured black `BoxGeometry` counter block with a textured receipt-printer/dispenser prop, vary/texture shelf items, and lower/tuck resting `CashierHands` when viewing the 3D CRT monitor (`03c`) or POS register so hands never block screens.
   - **Slice 3:** Remove duplicate `[V]` buttons on Mobile Landscape (`844x390`) and add clean spacing between `#interact-prompt` and `#subtitle-box` (`16_mobile_landscape.png`).
   - **Slice 4:** Verify smooth zero-teleport first-time player navigation & full shift loop (`>= 50 FPS`, `dist/ <= 32 MB`, `base: './'`, `0` external URLs, `0` em-dashes).
2. **`qa-runner`** (`workspace: "inherit"`, Neon/Flash model):
   - Runs `python scripts/qa/run_all_penguin_gates.py` (Gate 1 build + `craft.qq` hygiene + 4/4 Playwright E2E + Gate 2 zero-teleport `penguin_blind_user_video_qa.mjs` producing `penguin_desktop_journey.mp4`, `penguin_mobile_landscape.mp4`, and `blind_playtest_report.json`).
   - Sends any failure directly back to `@builder`. Once `0 BLOCKER, 0 MAJOR`, pings `@blind-critic`.
3. **`blind-critic`** (`workspace: "inherit"`, Carbon/Pro model, strictly read-only):
   - Inspects every screenshot in `tests/e2e/screenshots/` and `scripts/qa/out/blind_*.png` plus frames from `penguin_desktop_journey.mp4` and `penguin_mobile_landscape.mp4`.
   - Rejects (`VERDICT: REJECT`) back to `@builder` if ANY stiff A-pose, chest artifact, raw untextured counter box, screen-blocking hand, or mobile button overlap/duplication remains.

### Step 3: Video-First Handoff to Bryan
- Only notify Bryan once all 4 slices pass Gates 1-4 and `blind-critic` outputs `VERDICT: APPROVE`.
- Present a concise **Defect-First Summary** (`dist/` MB size, `craft.qq` compliance status, and links to `scripts/qa/out/penguin_desktop_journey.mp4` and `scripts/qa/out/penguin_mobile_landscape.mp4`) so Bryan can review by video first before playing or uploading to `craft.qq.com`.
