import { chromium } from '@playwright/test';
import { execFileSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

/**
 * PENGUIN MART · 企鹅便利店 - Zero-Teleport Blind Player Video + HUD Overlap Gate
 * ==============================================================================
 * Runs two real-input personas (NEVER calling window.__GAME_DEBUG__.teleport):
 *   1. Mobile Landscape (`844x390`, touch enabled): checks HUD bounding-box overlaps
 *      (including `#btn-hud-interact` vs `#subtitle-box`) and duplicate `[V]` buttons,
 *      plus demonstrates touch camera look.
 *   2. Desktop First-Time Cashier (`1280x720`): watches 3D Manager Intro, physically
 *      turns with Arrow keys and walks with WASD to punch the Wall Time Clock `[E]`,
 *      walks back behind counter, frames 3D CRT (`CAM02`) with CashierHands tucked,
 *      opens Clipboard `[Tab]`, powers POS Register `[E]`, picks up & scans practice
 *      milk bread `[E]`, checks CCTV NV `[C]`, tests UV `[V]` & Louver Cabinet `[H]`,
 *      and completes Customer #1 (`q1_wattan`) 4-step checkout via real inputs.
 */

const BASE_URL = process.argv[2] || 'http://127.0.0.1:4178/';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const OUT_DIR = path.join(ROOT, 'scripts', 'qa', 'out');
const RAW_VID = path.join(OUT_DIR, '_raw_webm');

fs.mkdirSync(OUT_DIR, { recursive: true });
fs.rmSync(RAW_VID, { recursive: true, force: true });
fs.mkdirSync(RAW_VID, { recursive: true });

const findings = [];
const metrics = { baseUrl: BASE_URL };

function record(severity, rule, message) {
  const key = `${rule}|${message.slice(0, 60)}`;
  if (findings.some((f) => `${f.rule}|${f.message.slice(0, 60)}` === key)) return;
  findings.push({ severity, rule, message });
  console.log(`[${severity}][${rule}] ${message}`);
}

function findFirstNonBlankSecond(webmPath) {
  try {
    const w = 64;
    const h = 36;
    const frameBytes = w * h * 3;
    const raw = execFileSync(
      'ffmpeg',
      ['-i', webmPath, '-vf', `fps=10,scale=${w}:${h}`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'],
      { maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] }
    );
    const totalFrames = Math.floor(raw.length / frameBytes);
    for (let f = 0; f < totalFrames; f++) {
      const base = f * frameBytes;
      let minR = 255, maxR = 0, minG = 255, maxG = 0, minB = 255, maxB = 0;
      for (let p = 0; p < frameBytes; p += 12) {
        const r = raw[base + p];
        const g = raw[base + p + 1];
        const b = raw[base + p + 2];
        if (r < minR) minR = r;
        if (r > maxR) maxR = r;
        if (g < minG) minG = g;
        if (g > maxG) maxG = g;
        if (b < minB) minB = b;
        if (b > maxB) maxB = b;
      }
      const range = Math.max(maxR - minR, maxG - minG, maxB - minB);
      if (range > 24) {
        return Math.max(0, Math.round(f * 0.1 * 100) / 100);
      }
    }
  } catch {
    // Fall back to zero trim if probe fails
  }
  return 0;
}

function toMp4(webmPath, mp4Path) {
  if (!webmPath || !fs.existsSync(webmPath)) return false;
  try {
    const trimStart = findFirstNonBlankSecond(webmPath);
    const args = ['-y'];
    if (trimStart > 0.15) {
      args.push('-ss', trimStart.toFixed(2));
    }
    args.push(
      '-i',
      webmPath,
      '-c:v',
      'libx264',
      '-preset',
      'fast',
      '-crf',
      '22',
      '-pix_fmt',
      'yuv420p',
      mp4Path
    );
    execFileSync('ffmpeg', args, { stdio: 'ignore' });
    return fs.existsSync(mp4Path);
  } catch {
    return false;
  }
}

async function launchBestBrowser() {
  const candidates = [
    { channel: 'msedge', args: ['--use-gl=angle', '--use-angle=d3d11', '--enable-webgl'], label: 'msedge-d3d11' },
    { channel: 'chrome', args: ['--use-gl=angle', '--use-angle=d3d11', '--enable-webgl'], label: 'chrome-d3d11' },
    { channel: 'msedge', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl'], label: 'msedge-swiftshader' },
    { channel: 'chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl'], label: 'chrome-swiftshader' },
  ];

  for (const cand of candidates) {
    let b = null;
    try {
      b = await chromium.launch({ channel: cand.channel, headless: true, args: cand.args });
      const ctx = await b.newContext({ viewport: { width: 320, height: 180 } });
      const p = await ctx.newPage();
      const glInfo = await p.evaluate(() => {
        const c = document.createElement('canvas');
        const gl = c.getContext('webgl2') || c.getContext('webgl');
        if (!gl) return { ok: false, renderer: 'none' };
        const dbg = gl.getExtension('WEBGL_debug_renderer_info');
        return {
          ok: true,
          renderer: dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : 'unknown',
        };
      });
      await ctx.close();
      if (glInfo.ok) {
        metrics.browserBackend = cand.label;
        metrics.webglRenderer = glInfo.renderer;
        console.log(`>>> Launched ${cand.label} (${glInfo.renderer})`);
        return b;
      }
      await b.close();
    } catch {
      if (b) await b.close().catch(() => {});
    }
  }
  throw new Error('No Chromium/Edge WebGL browser backend available.');
}

async function auditHudOverlaps(page, labelPrefix) {
  const res = await page.evaluate(() => {
    const selectors = [
      '.hud-box',
      '.hud-toolbar',
      '#pointer-lock-hint',
      '#hud-top-left',
      '#hud-toolbar',
      '#hud-waypoint',
      '#hud-rule-pinboard',
      '#hud-checkout-tracker',
      '.counter-quickbar',
      '.joy-zone',
      '#subtitle-box',
      '.subtitle-bar',
      '#btn-hud-interact',
      '#interact-prompt',
      '#btn-touch-interact',
      '#btn-touch-uv',
      '#btn-touch-drop',
    ];
    const boxes = [];
    for (const sel of selectors) {
      const el = document.querySelector(sel);
      if (!el || boxes.some((b) => b.el === el)) continue;
      const st = getComputedStyle(el);
      if (st.display === 'none' || st.visibility === 'hidden' || parseFloat(st.opacity || '1') < 0.15) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 12 || r.height < 10) continue;
      boxes.push({ sel, el, rect: { left: r.left, top: r.top, right: r.right, bottom: r.bottom, w: r.width, h: r.height } });
    }
    const overlaps = [];
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i];
        const b = boxes[j];
        if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
        const ix = Math.max(0, Math.min(a.rect.right, b.rect.right) - Math.max(a.rect.left, b.rect.left));
        const iy = Math.max(0, Math.min(a.rect.bottom, b.rect.bottom) - Math.max(a.rect.top, b.rect.top));
        const area = Math.round(ix * iy);
        if (area > 60) {
          overlaps.push({ a: a.sel, b: b.sel, area });
        }
      }
    }

    const promptBox = boxes.find((b) => b.sel === '#btn-hud-interact' || b.sel === '#interact-prompt');
    const subBox = boxes.find((b) => b.sel === '#subtitle-box' || b.sel === '.subtitle-bar');
    const promptSubtitleGap =
      promptBox && subBox ? Math.round((subBox.rect.top - promptBox.rect.bottom) * 10) / 10 : null;

    const visibleUvButtons = Array.from(document.querySelectorAll('button'))
      .filter((b) => {
        const s = getComputedStyle(b);
        const r = b.getBoundingClientRect();
        return s.display !== 'none' && s.visibility !== 'hidden' && parseFloat(s.opacity || '1') > 0.2 && r.width > 16 && r.height > 14;
      })
      .map((b) => b.innerText.trim())
      .filter((t) => t.includes('[V]') || t.includes('紫外') || t.includes('UV'));

    return { overlaps, visibleUvButtons, promptSubtitleGap };
  });

  if (labelPrefix.includes('Mobile')) {
    metrics.mobilePromptSubtitleGapPx = res.promptSubtitleGap;
    metrics.mobileVisibleUvButtons = res.visibleUvButtons;
    if (res.promptSubtitleGap === null) {
      record(
        'MAJOR',
        'MOBILE_PROMPT_SUBTITLE_NOT_MEASURED',
        `${labelPrefix}: Could not measure gap between #btn-hud-interact and #subtitle-box simultaneously.`
      );
    }
  }

  for (const ov of res.overlaps) {
    const sev = ov.area > 350 ? 'BLOCKER' : 'MAJOR';
    record(sev, 'HUD_OVERLAP', `${labelPrefix}: Visible HUD elements \`${ov.a}\` and \`${ov.b}\` overlap by ${ov.area} px^2.`);
  }
  if (res.promptSubtitleGap !== null && res.promptSubtitleGap < 8) {
    record(
      'MAJOR',
      'PROMPT_SUBTITLE_GAP_TOO_SMALL',
      `${labelPrefix}: Interact prompt is only ${res.promptSubtitleGap}px above subtitle box (expected >= 8px).`
    );
  }
  if (res.visibleUvButtons.length >= 2) {
    record(
      'MAJOR',
      'DUPLICATE_MOBILE_UV_BUTTONS',
      `${labelPrefix}: Multiple redundant UV [V] buttons visible simultaneously: ${JSON.stringify(res.visibleUvButtons)}`
    );
  }
}

async function turnCameraToYaw(page, targetYaw, tol = 0.08, maxMs = 4500) {
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  const t0 = Date.now();
  let heldKey = null;
  try {
    while (Date.now() - t0 < maxMs) {
      const curYaw = await page.evaluate(() => window.__GAME_DEBUG__?.getState?.()?.playerYaw ?? null);
      if (curYaw === null) break;
      const diff = wrap(targetYaw - curYaw);
      if (Math.abs(diff) <= tol) break;
      const desiredKey = diff < 0 ? 'ArrowRight' : 'ArrowLeft';
      if (heldKey !== desiredKey) {
        if (heldKey) await page.keyboard.up(heldKey);
        heldKey = desiredKey;
        await page.keyboard.down(heldKey);
      }
      await page.waitForTimeout(30);
    }
  } finally {
    if (heldKey) await page.keyboard.up(heldKey);
  }
}

async function setCameraPitch(page, targetPitch, tol = 0.04, maxMs = 2500) {
  const t0 = Date.now();
  let heldKey = null;
  try {
    while (Date.now() - t0 < maxMs) {
      const curPitch = await page.evaluate(() => window.__GAME_DEBUG__?.getState?.()?.playerPitch ?? null);
      if (curPitch === null) break;
      const diff = targetPitch - curPitch;
      if (Math.abs(diff) <= tol) break;
      const desiredKey = diff > 0 ? 'ArrowUp' : 'ArrowDown';
      if (heldKey !== desiredKey) {
        if (heldKey) await page.keyboard.up(heldKey);
        heldKey = desiredKey;
        await page.keyboard.down(heldKey);
      }
      await page.waitForTimeout(30);
    }
  } finally {
    if (heldKey) await page.keyboard.up(heldKey);
  }
}

async function aimAtPoint(page, tx, ty, tz, yawTol = 0.07, pitchTol = 0.04) {
  const st = await page.evaluate(() => window.__GAME_DEBUG__?.getState?.());
  if (!st?.playerPos) return;
  const dx = tx - st.playerPos.x;
  const dy = ty - st.playerPos.y;
  const dz = tz - st.playerPos.z;
  const horiz = Math.max(0.05, Math.hypot(dx, dz));
  const yaw = Math.atan2(-dx, -dz);
  const pitch = Math.atan2(dy, horiz);
  await turnCameraToYaw(page, yaw, yawTol);
  await setCameraPitch(page, pitch, pitchTol);
}

async function walkTowardXZ(page, tx, tz, stopDist = 0.35, maxMs = 9000) {
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  const t0 = Date.now();
  let walking = false;
  let turning = null;
  try {
    while (Date.now() - t0 < maxMs) {
      const st = await page.evaluate(() => window.__GAME_DEBUG__?.getState?.());
      if (!st?.playerPos) break;
      const dx = tx - st.playerPos.x;
      const dz = tz - st.playerPos.z;
      const dist = Math.hypot(dx, dz);
      if (dist <= stopDist) {
        if (walking) await page.keyboard.up('KeyW');
        if (turning) await page.keyboard.up(turning);
        return { reached: true, dist, pos: st.playerPos };
      }

      const desiredYaw = Math.atan2(-dx, -dz);
      const yawDiff = wrap(desiredYaw - (st.playerYaw ?? desiredYaw));
      if (Math.abs(yawDiff) > 0.24) {
        if (walking) {
          await page.keyboard.up('KeyW');
          walking = false;
        }
        const needTurn = yawDiff < 0 ? 'ArrowRight' : 'ArrowLeft';
        if (turning !== needTurn) {
          if (turning) await page.keyboard.up(turning);
          turning = needTurn;
          await page.keyboard.down(turning);
        }
      } else {
        if (turning && Math.abs(yawDiff) < 0.08) {
          await page.keyboard.up(turning);
          turning = null;
        } else if (Math.abs(yawDiff) > 0.12) {
          const needTurn = yawDiff < 0 ? 'ArrowRight' : 'ArrowLeft';
          if (turning !== needTurn) {
            if (turning) await page.keyboard.up(turning);
            turning = needTurn;
            await page.keyboard.down(turning);
          }
        }
        if (!walking) {
          walking = true;
          await page.keyboard.down('KeyW');
        }
      }
      await page.waitForTimeout(45);
    }
  } finally {
    if (walking) await page.keyboard.up('KeyW');
    if (turning) await page.keyboard.up(turning);
  }
  const endSt = await page.evaluate(() => window.__GAME_DEBUG__?.getState?.());
  const finalDist = endSt?.playerPos ? Math.hypot(tx - endSt.playerPos.x, tz - endSt.playerPos.z) : 999;
  return { reached: finalDist <= stopDist + 0.35, dist: finalDist, pos: endSt?.playerPos };
}

(async () => {
  const browser = await launchBestBrowser();

  // =========================================================================
  // PERSONA 1: Mobile Landscape Touch Player (`844x390`)
  // =========================================================================
  console.log('>>> Running Persona 1: Mobile Landscape Player (844x390) ...');
  const mobDir = path.join(RAW_VID, 'mobile');
  fs.mkdirSync(mobDir, { recursive: true });
  const mobCtx = await browser.newContext({
    viewport: { width: 844, height: 390 },
    hasTouch: true,
    isMobile: true,
    recordVideo: { dir: mobDir, size: { width: 844, height: 390 } },
  });
  const mob = await mobCtx.newPage();
  mob.on('pageerror', (e) => record('BLOCKER', 'MOBILE_PAGE_ERROR', String(e).slice(0, 200)));
  mob.on('console', (m) => {
    if (m.type() === 'error') record('BLOCKER', 'MOBILE_CONSOLE_ERROR', m.text().slice(0, 200));
  });

  await mob.goto(BASE_URL, { waitUntil: 'domcontentloaded' });
  await mob.waitForSelector('#title-screen', { timeout: 20000 });
  await mob.waitForTimeout(700);
  await mob.locator('#btn-play').click();
  await mob.waitForSelector('#btn-begin-shift', { timeout: 15000 });
  await mob.waitForTimeout(1600);
  if (await mob.locator('#btn-begin-shift').isVisible()) {
    await mob.locator('#btn-begin-shift').click({ force: true, timeout: 5000 }).catch(() => {});
  }
  await mob.waitForSelector('#subtitle-box:not(.hidden)', { timeout: 5000 }).catch(() => {});
  await mob.waitForSelector('#btn-hud-interact:not(.hidden)', { timeout: 5000 }).catch(() => {});
  await mob.screenshot({ path: path.join(OUT_DIR, 'blind_01_mobile_landscape_hud.png') });
  await auditHudOverlaps(mob, 'Mobile Landscape (844x390)');

  // Demonstrate live touch look & joystick walk in mobile video
  await mob.mouse.move(540, 180);
  await mob.mouse.down();
  await mob.mouse.move(460, 190, { steps: 10 });
  await mob.mouse.up();
  await mob.waitForTimeout(400);
  await mob.mouse.move(460, 190);
  await mob.mouse.down();
  await mob.mouse.move(560, 180, { steps: 10 });
  await mob.mouse.up();
  await mob.waitForTimeout(500);

  const mobVideo = mob.video();
  await mobCtx.close();
  if (mobVideo) {
    const mobWebm = await mobVideo.path();
    const mobMp4 = path.join(OUT_DIR, 'penguin_mobile_landscape.mp4');
    if (toMp4(mobWebm, mobMp4)) metrics.mobileVideoMp4 = mobMp4;
  }

  // =========================================================================
  // PERSONA 2: Desktop Zero-Teleport First-Time Cashier (`1280x720`)
  // =========================================================================
  console.log('>>> Running Persona 2: Desktop Zero-Teleport Cashier (1280x720) ...');
  const deskDir = path.join(RAW_VID, 'desktop');
  fs.mkdirSync(deskDir, { recursive: true });
  const deskCtx = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    recordVideo: { dir: deskDir, size: { width: 1280, height: 720 } },
  });
  const page = await deskCtx.newPage();
  page.on('pageerror', (e) => record('BLOCKER', 'DESKTOP_PAGE_ERROR', String(e).slice(0, 200)));
  page.on('console', (m) => {
    if (m.type() === 'error') record('BLOCKER', 'DESKTOP_CONSOLE_ERROR', m.text().slice(0, 200));
  });
  page.on('response', (r) => {
    if (r.status() >= 400) record('BLOCKER', 'ASSET_HTTP_ERROR', `HTTP ${r.status()} on ${r.url()}`);
  });

  await page.goto(BASE_URL, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#title-screen', { timeout: 20000 });
  await page.waitForTimeout(700);
  await page.locator('#btn-play').click();

  // Watch In-Engine 3D Supervisor Handover & capture Beat 2 frame (Store Manager behind counter)
  await page.waitForSelector('#opening-cinematic', { timeout: 15000 });
  await page.waitForTimeout(6800);
  await page.screenshot({ path: path.join(OUT_DIR, 'blind_02_intro_supervisor_3d.png') });
  if (await page.locator('#btn-begin-shift').isVisible()) {
    await page.locator('#btn-begin-shift').click({ force: true, timeout: 5000 }).catch(() => {});
  }
  await page.waitForTimeout(1100);

  await page.screenshot({ path: path.join(OUT_DIR, 'blind_03_counter_spawn_pov.png') });
  await auditHudOverlaps(page, 'Desktop Counter Spawn (1280x720)');

  // Focus canvas for real keyboard movement (ZERO teleport!)
  await page.locator('#game-canvas').click({ position: { x: 640, y: 360 } });
  await page.waitForTimeout(200);

  // Step 1: Physically walk around counter corner (-6.9, 1.85) -> (-7.35, 2.35) to West Wall Time Clock (-8.68, 2.55) & press [E]
  await walkTowardXZ(page, -6.9, 1.85, 0.35, 5000);
  await walkTowardXZ(page, -7.35, 2.35, 0.35, 5000);
  await aimAtPoint(page, -8.68, 1.50, 2.55, 0.08, 0.05);
  await page.waitForTimeout(250);
  await page.screenshot({ path: path.join(OUT_DIR, 'blind_04_walked_to_time_clock.png') });

  const preClock = await page.evaluate(() => window.__GAME_DEBUG__?.getState?.());
  if (!preClock?.playerPos || preClock.playerPos.x > -6.8) {
    record(
      'MAJOR',
      'TIME_CLOCK_WALK_INCOMPLETE',
      `Player stopped at x=${preClock?.playerPos?.x} (expected x <= -6.8 near Time Clock).`
    );
  }

  await page.keyboard.press('KeyE');
  await page.waitForTimeout(550);
  const afterClock = await page.evaluate(() => window.__GAME_DEBUG__?.getState?.());
  metrics.clockedInZeroTeleport = Boolean(afterClock?.clockedIn);
  metrics.posAtTimeClock = afterClock?.playerPos;
  metrics.yawAtTimeClock = afterClock?.playerYaw;
  if (!afterClock?.clockedIn) {
    record(
      'BLOCKER',
      'ZERO_TELEPORT_TIMECLOCK_FAILED',
      `First-time player walked to ${JSON.stringify(afterClock?.playerPos)} and pressed [E], but clockedIn remained false.`
    );
  }

  // Step 2: Walk back behind counter (-4.25, 1.78) & frame 3D Countertop CRT (-3.38, 1.28, 2.86) with CashierHands tucked
  await walkTowardXZ(page, -6.8, 1.80, 0.35, 4500);
  await walkTowardXZ(page, -4.25, 1.78, 0.32, 6500);
  await aimAtPoint(page, -3.38, 1.28, 2.86, 0.06, 0.04);
  await page.waitForTimeout(650);
  await page.screenshot({ path: path.join(OUT_DIR, 'blind_05_counter_crt_natural_pov.png') });

  // Step 3: Walk behind center counter (-5.2, 1.70), open Clipboard [Tab], power POS Register [E], pick & scan Milk Bread [E], CCTV [C] NV
  await walkTowardXZ(page, -5.20, 1.70, 0.32, 4500);
  await aimAtPoint(page, -4.75, 1.24, 2.88, 0.08, 0.05);

  await page.keyboard.press('Tab');
  await page.waitForTimeout(550);
  await page.screenshot({ path: path.join(OUT_DIR, 'blind_06_clipboard_zh.png') });
  await page.keyboard.press('Tab');
  await page.waitForTimeout(350);

  // Power on POS register
  await aimAtPoint(page, -4.75, 1.22, 2.88, 0.08, 0.05);
  await page.keyboard.press('KeyE');
  await page.waitForTimeout(450);

  // Pick up & scan practice Milk Bread (-5.65, 1.03, 3.05) -> Scanner (-5.55, 1.08, 2.85)
  await aimAtPoint(page, -5.65, 1.04, 3.05, 0.08, 0.05);
  await page.keyboard.press('KeyE');
  await page.waitForTimeout(450);
  await aimAtPoint(page, -5.55, 1.08, 2.85, 0.08, 0.05);
  await page.keyboard.press('KeyE');
  await page.waitForTimeout(500);
  await page.keyboard.press('KeyQ');
  await page.waitForTimeout(250);

  // Open CCTV [C] + Night Vision
  await page.keyboard.press('KeyC');
  await page.waitForTimeout(500);
  if (await page.locator('#btn-cctv-nv').isVisible()) {
    await page.locator('#btn-cctv-nv').click();
    await page.waitForTimeout(450);
  }
  await page.screenshot({ path: path.join(OUT_DIR, 'blind_07_cctv_nv.png') });
  await page.keyboard.press('KeyC');
  await page.waitForTimeout(350);

  // Step 4: Test UV [V] + Louver Cabinet [H] + Space -> automatically advances tutorial into Customer #1!
  await turnCameraToYaw(page, Math.PI, 0.08);
  await setCameraPitch(page, -0.18, 0.05);
  await page.keyboard.press('KeyV');
  await page.waitForTimeout(400);
  await page.keyboard.press('KeyV');
  await page.waitForTimeout(200);

  await page.keyboard.press('KeyH');
  await page.waitForTimeout(200);
  await page.keyboard.down('Space');
  await page.waitForTimeout(650);
  await page.keyboard.up('Space');
  await page.keyboard.press('KeyH');
  await page.waitForTimeout(350);

  // Face entrance & wait smoothly for Customer #1 (q1_wattan) to arrive at counter
  await turnCameraToYaw(page, Math.PI, 0.08);
  await setCameraPitch(page, -0.10, 0.05);
  await page
    .waitForFunction(
      () => window.__GAME_DEBUG__?.getState?.()?.checkoutPhase === 'scanning_and_bagging',
      { timeout: 18000 }
    )
    .catch(() => {});
  await page.waitForTimeout(500);

  // Capture UV Penlight active on counter with Customer #1 standing across the counter!
  await aimAtPoint(page, -5.12, 1.15, 3.25, 0.08, 0.05);
  await page.keyboard.press('KeyV');
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(OUT_DIR, 'blind_08_uv_penlight_active.png') });
  await page.keyboard.press('KeyV');
  await page.waitForTimeout(250);

  // Complete Customer #1 (q1_wattan: 2 items -> $10 cash -> $0 change -> hand bag) using real [E] & [1] inputs!
  for (let i = 0; i < 2; i++) {
    const phase = await page.evaluate(() => window.__GAME_DEBUG__?.getState?.()?.checkoutPhase);
    if (phase !== 'scanning_and_bagging') break;
    await aimAtPoint(page, -5.58 + i * 0.28, 1.05, 3.16, 0.09, 0.05);
    await page.keyboard.press('KeyE'); // Pick up item
    await page.waitForTimeout(350);
    await aimAtPoint(page, -5.55, 1.08, 2.85, 0.09, 0.05);
    await page.keyboard.press('KeyE'); // Scan item
    await page.waitForTimeout(400);
    await aimAtPoint(page, -6.68, 1.10, 2.95, 0.10, 0.05);
    await page.keyboard.press('KeyE'); // Put in bag
    await page.waitForTimeout(400);
  }
  await aimAtPoint(page, -5.12, 1.08, 3.25, 0.09, 0.05);
  await page.keyboard.press('KeyE'); // Inspect cash tray
  await page.waitForTimeout(450);
  await page.keyboard.press('Digit1'); // Exact $0 change for q1_wattan
  await page.waitForTimeout(450);
  await aimAtPoint(page, -5.0, 1.45, 4.15, 0.12, 0.06);
  await page.keyboard.press('KeyE'); // Hand bag to Customer #1
  await page.waitForTimeout(1200);

  const endState = await page.evaluate(() => window.__GAME_DEBUG__?.getState?.());
  metrics.desktopFps = endState?.fps ?? null;
  metrics.desktopSwiftShaderFps = endState?.fps ?? null;
  metrics.tutorialCompletedZeroTeleport = endState?.chapter === 'kopdes_queue';
  metrics.customersServedZeroTeleport = endState?.customersServed ?? 0;
  metrics.wagesEarnedZeroTeleport = endState?.wagesEarned ?? 0;

  if ((endState?.customersServed ?? 0) < 1) {
    record(
      'MAJOR',
      'CUSTOMER1_CHECKOUT_INCOMPLETE',
      `Zero-teleport player ended with customersServed=${endState?.customersServed}, phase=${endState?.checkoutPhase}, chapter=${endState?.chapter}.`
    );
  }

  const deskVideo = page.video();
  await deskCtx.close();
  if (deskVideo) {
    const deskWebm = await deskVideo.path();
    const deskMp4 = path.join(OUT_DIR, 'penguin_desktop_journey.mp4');
    if (toMp4(deskWebm, deskMp4)) metrics.desktopVideoMp4 = deskMp4;
  }

  await browser.close();

  const blockers = findings.filter((f) => f.severity === 'BLOCKER');
  const majors = findings.filter((f) => f.severity === 'MAJOR');
  const report = {
    passed: blockers.length === 0 && majors.length === 0,
    blocker_count: blockers.length,
    major_count: majors.length,
    metrics,
    findings,
  };
  const reportPath = path.join(OUT_DIR, 'blind_playtest_report.json');
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2), 'utf-8');

  console.log('\n=== PENGUIN MART ZERO-TELEPORT BLIND PLAYER SUMMARY ===');
  console.log(`BLOCKERS: ${blockers.length} | MAJORS: ${majors.length}`);
  console.log(`FPS: ${metrics.desktopFps} (${metrics.webglRenderer})`);
  console.log(`Customers Served: ${metrics.customersServedZeroTeleport} | Wages: $${metrics.wagesEarnedZeroTeleport}`);
  console.log(`Report:   ${reportPath}`);

  process.exit(blockers.length > 0 || majors.length > 0 ? 1 : 0);
})();
