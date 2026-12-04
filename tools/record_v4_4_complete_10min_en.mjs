import { chromium } from '@playwright/test';
import { spawn, execFileSync } from 'child_process';
import fs from 'fs';
import path from 'path';

const ROOT = process.cwd();
const AUDIO_DIR = path.join(ROOT, 'public', 'audio');
const TMP_DIR = path.join(ROOT, 'tests', 'e2e', 'video_frames_v4_4_en');
const WAV_PATH = path.join(TMP_DIR, 'complete_10min_audio.wav');
const OUT_MP4 = path.join(ROOT, 'PENGUIN_MART_V4_5_Complete_EN.mp4');

fs.rmSync(TMP_DIR, { recursive: true, force: true });
fs.mkdirSync(TMP_DIR, { recursive: true });

const server = spawn('npm.cmd run preview -- --port 4176', {
  cwd: ROOT,
  stdio: 'ignore',
  shell: true,
});

async function waitForServer(url, timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const r = await fetch(url);
      if (r.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error('Preview server did not start in time');
}

function decodeOggStereo44k(oggFileName) {
  const fullPath = path.join(AUDIO_DIR, oggFileName);
  const raw = execFileSync(
    'ffmpeg',
    ['-v', 'error', '-i', fullPath, '-f', 's16le', '-ac', '2', '-ar', '44100', 'pipe:1'],
    { maxBuffer: 64 * 1024 * 1024 }
  );
  const frames = Math.floor(raw.length / 4);
  const l = new Float32Array(frames);
  const r = new Float32Array(frames);
  for (let i = 0; i < frames; i++) {
    l[i] = raw.readInt16LE(i * 4) / 32768;
    r[i] = raw.readInt16LE(i * 4 + 2) / 32768;
  }
  return { l, r, frames };
}

function buildCompleteStereoWav(totalSec, cues, outPath) {
  const sr = 44100;
  const totalSamples = Math.max(sr, Math.ceil(totalSec * sr));
  const left = new Float32Array(totalSamples);
  const right = new Float32Array(totalSamples);

  const bank = {
    bgm: decodeOggStereo44k('bgm_penguin_mart_loop.ogg'),
    rain: decodeOggStereo44k('amb_rain_storm_glass_loop.ogg'),
    hum: decodeOggStereo44k('amb_store_fluorescent_fridge_loop.ogg'),
    thunder: decodeOggStereo44k('sfx_thunder_lightning_crack.ogg'),
    door: decodeOggStereo44k('sfx_door_chime_enter.ogg'),
    beep: decodeOggStereo44k('sfx_barcode_beep_crisp.ogg'),
    bag: decodeOggStereo44k('sfx_plastic_bag_rustle.ogg'),
    drawer: decodeOggStereo44k('sfx_cash_drawer_open.ogg'),
    radio: decodeOggStereo44k('sfx_radio_cursed_static.ogg'),
    steps: decodeOggStereo44k('sfx_wet_footsteps_slow.ogg'),
    sting: decodeOggStereo44k('sfx_anomaly_jumpscare_sting.ogg'),
    drone: decodeOggStereo44k('sfx_03am_blackout_drone.ogg'),
    voIntro: decodeOggStereo44k('vo_en_intro_narrator.ogg'),
    voBrief: decodeOggStereo44k('vo_en_phone_briefing.ogg'),
    vo2am: decodeOggStereo44k('vo_en_phone_2am_trap.ogg'),
    vo3am: decodeOggStereo44k('vo_en_pa_3am_warning.ogg'),
    voPolite: decodeOggStereo44k('vo_en_polite_excuse.ogg'),
    whisper1: decodeOggStereo44k('vo_anomaly_whisper_1.ogg'),
    whisper2: decodeOggStereo44k('vo_anomaly_whisper_2.ogg'),
    boss1: decodeOggStereo44k('vo_boss_double_layer_1.ogg'),
    boss2: decodeOggStereo44k('vo_boss_double_layer_2.ogg'),
  };

  const mixLoop = (clip, gain) => {
    for (let i = 0; i < totalSamples; i++) {
      const idx = i % clip.frames;
      left[i] += clip.l[idx] * gain;
      right[i] += clip.r[idx] * gain;
    }
  };

  mixLoop(bank.bgm, 0.24);
  mixLoop(bank.rain, 0.22);
  mixLoop(bank.hum, 0.14);

  const mixOneShot = (clip, startSec, gain, maxDurSec) => {
    const startIdx = Math.max(0, Math.floor(startSec * sr));
    const len = maxDurSec ? Math.min(clip.frames, Math.floor(maxDurSec * sr)) : clip.frames;
    for (let i = 0; i < len && startIdx + i < totalSamples; i++) {
      const fade = i > len - 2205 ? (len - i) / 2205 : 1.0;
      left[startIdx + i] += clip.l[i] * gain * fade;
      right[startIdx + i] += clip.r[i] * gain * fade;
    }
  };

  for (const c of cues) {
    const clip = bank[c.key];
    if (clip) mixOneShot(clip, c.t, c.gain ?? 0.85, c.maxDur);
  }

  for (let i = 0; i < totalSamples; i++) {
    left[i] = Math.tanh(left[i] * 0.92);
    right[i] = Math.tanh(right[i] * 0.92);
  }

  const dataBytes = totalSamples * 4;
  const buf = Buffer.alloc(44 + dataBytes);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + dataBytes, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(sr, 24);
  buf.writeUInt32LE(sr * 4, 28);
  buf.writeUInt16LE(4, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(dataBytes, 40);

  let o = 44;
  for (let i = 0; i < totalSamples; i++) {
    buf.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(left[i] * 32767))), o);
    buf.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(right[i] * 32767))), o + 2);
    o += 4;
  }
  fs.writeFileSync(outPath, buf);
}

let browser = null;

async function run() {
  await waitForServer('http://127.0.0.1:4176');
  browser = await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: ['--use-gl=angle', '--use-angle=d3d11', '--ignore-gpu-blocklist'],
  });

  const context = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    recordVideo: { dir: TMP_DIR, size: { width: 1280, height: 720 } },
  });
  const page = await context.newPage();
  const videoObj = page.video();
  const startWall = Date.now();
  const curSec = () => (Date.now() - startWall) / 1000;
  const cues = [];
  let protectSanity = false;

  async function waitSec(seconds) {
    const stepMs = 500;
    const end = Date.now() + seconds * 1000;
    while (Date.now() < end) {
      if (protectSanity) {
        await page.evaluate(() => window.__GAME_DEBUG__?.setVars?.({ sanity: 96, strikes: 0 })).catch(() => {});
      }
      await page.waitForTimeout(Math.min(stepMs, Math.max(20, end - Date.now())));
    }
  }

  async function glide(fromX, fromZ, fromYaw, toX, toZ, toYaw, seconds, fromPitch = -0.05, toPitch = -0.05) {
    const steps = Math.max(10, Math.round(seconds * 25));
    const stepMs = Math.max(16, Math.round((seconds * 1000) / steps));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const s = t * t * (3 - 2 * t);
      const x = fromX + (toX - fromX) * s;
      const z = fromZ + (toZ - fromZ) * s;
      const y = fromYaw + (toYaw - fromYaw) * s;
      const p = fromPitch + (toPitch - fromPitch) * s;
      await page.evaluate(([px, pz, py, pp]) => window.__GAME_DEBUG__.teleport(px, pz, py, pp), [x, z, y, p]);
      await page.waitForTimeout(stepMs);
    }
  }

  // 1. Title Screen (English Primary) + Settings (~26s)
  console.log('[10-Min EN] 1/11 Title Screen & Settings...');
  await page.goto('http://127.0.0.1:4176', { waitUntil: 'networkidle' });
  await waitSec(2.0);
  await page.locator('#btn-title-quick-lang').click(); // Switch immediately to English
  await waitSec(9.0);
  await page.locator('#btn-settings').click();
  await waitSec(8.0);
  await page.locator('#btn-close-settings').click();
  await waitSec(4.0);

  // 2. Full 18.5s Real-Time In-Engine 3D Supervisor Handover Opening Cutscene + English VO (~21s)
  console.log('[10-Min EN] 2/11 Full In-Engine 3D Supervisor Handover Cutscene...');
  cues.push({ t: curSec(), key: 'voIntro', gain: 0.94 });
  cues.push({ t: curSec() + 1.6, key: 'door', gain: 0.78 });
  cues.push({ t: curSec() + 12.6, key: 'door', gain: 0.78 });
  await page.locator('#btn-play').click();
  await waitSec(19.2); // Let the entire live 3D handover & exit play out naturally!
  if (await page.locator('#btn-begin-shift').isVisible()) {
    await page.locator('#btn-begin-shift').click();
  }
  await waitSec(2.0);

  // 3. Complete 8-Step Guided Pre-Midnight Tutorial (~95s)
  console.log('[10-Min EN] 3/11 Complete 8-Step Guided Tutorial...');
  protectSanity = true;
  cues.push({ t: curSec(), key: 'voBrief', gain: 0.92 });
  await waitSec(7.0); // Show relaxed idle hands + $0.00 POS display + storefront

  // Step 1: Walk to Green Wall Time Clock & Punch In
  await glide(-5.0, 1.65, Math.PI, -7.2, 2.25, Math.PI * 0.52, 4.5);
  await waitSec(3.5);
  await page.evaluate(() => window.__GAME_DEBUG__.setVars({ clockedIn: true }));
  await waitSec(3.5);

  // Step 2: Walk back to counter, open [Tab] Diegetic Shift Clipboard
  await glide(-7.2, 2.25, Math.PI * 0.52, -5.0, 1.65, Math.PI, 4.0);
  await waitSec(2.5);
  await page.keyboard.press('Tab');
  await waitSec(11.0); // Let viewer read all 4 rules + Clerk #13 note cleanly
  await page.locator('#btn-close-rulebook').click();
  await waitSec(3.5);

  // Step 3-5: Power on POS, walk out of counter to glowing Milk Bread on Aisle 1, pick up, scan on Barcode Scanner
  await page.evaluate(() => window.__GAME_DEBUG__.setVars({ registerOn: true }));
  await waitSec(2.5);
  await glide(-5.0, 1.65, Math.PI, -2.2, 1.65, Math.PI * 1.45, 3.5);
  await glide(-2.2, 1.65, Math.PI * 1.45, -2.0, 0.35, -Math.PI * 0.48, 3.5);
  await waitSec(3.0);
  await page.evaluate(() => window.__GAME_DEBUG__.pickUpItem('item_bread'));
  await waitSec(3.0);
  await glide(-2.0, 0.35, -Math.PI * 0.48, -5.0, 1.65, Math.PI, 4.5);
  cues.push({ t: curSec(), key: 'beep', gain: 0.8 });
  await waitSec(4.0);
  await page.evaluate(() => window.__GAME_DEBUG__.completePracticeScan());
  await waitSec(3.0);

  // Step 6-7: Check all 4 CCTV Cameras (including Clerk Lin Mo on CAM02!) + Night Vision + UV Penlight
  await page.locator('#btn-hud-cctv').click();
  await waitSec(3.5);
  for (const cam of ['0', '1', '2', '3']) {
    await page.locator(`[data-cam="${cam}"]`).click();
    await waitSec(4.0);
  }
  await page.locator('#btn-cctv-nv').click();
  await page.locator('[data-cam="1"]').click();
  await waitSec(4.5);
  await page.locator('#btn-close-cctv').click();
  await waitSec(2.0);
  await page.locator('#btn-uv-light').click();
  await waitSec(5.0);
  await page.locator('#btn-uv-light').click();
  await waitSec(2.0);

  // Step 8: Test Under-Counter Louver Cabinet [H] + Hold Breath [Space]
  await page.locator('#btn-toggle-hide').click();
  await page.keyboard.down('Space');
  await waitSec(6.5);
  await page.keyboard.up('Space');
  await page.locator('#btn-toggle-hide').click();
  await waitSec(3.5);

  // 4. Customer 1 (q1_wattan - Human): Natural walk-in, full scan/UV/bag, AND natural walk-out! (~70s)
  console.log('[10-Min EN] 4/11 Customer 1: Wattan (Natural Walk-In, Checkout & Walk-Out)...');
  cues.push({ t: curSec() + 1.5, key: 'door', gain: 0.82 });
  await page.evaluate(() => window.__GAME_DEBUG__.spawnQueueIndex(0));
  await waitSec(16.0); // Watch Wattan walk in from rainy sidewalk through sliding doors, browse, and arrive at counter!
  await page.evaluate(() => {
    window.__GAME_DEBUG__.fastArriveCounter();
    window.__GAME_DEBUG__.teleport(-5.0, 1.65, Math.PI, -0.05);
  });
  await waitSec(7.0);
  // Step-by-step tactile checkout with Magnetic [E] Smart-Assist + Explicit Change Math!
  // Item 1: Pick up -> Scan -> Bag
  await page.keyboard.press('KeyE'); // Magnetic smart-assist picks up Item 1!
  await waitSec(2.2);
  cues.push({ t: curSec(), key: 'beep', gain: 0.8 });
  await page.keyboard.press('KeyE'); // Magnetic smart-assist scans Item 1!
  await waitSec(2.2);
  cues.push({ t: curSec(), key: 'bag', gain: 0.75 });
  await page.keyboard.press('KeyE'); // Magnetic smart-assist bags Item 1!
  await waitSec(2.2);
  // Item 2: Pick up -> Scan -> Bag
  await page.keyboard.press('KeyE');
  await waitSec(2.0);
  cues.push({ t: curSec(), key: 'beep', gain: 0.8 });
  await page.keyboard.press('KeyE');
  await waitSec(2.0);
  cues.push({ t: curSec(), key: 'bag', gain: 0.75 });
  await page.keyboard.press('KeyE');
  await waitSec(2.5);
  // Step 3: Shine [V] UV Penlight on real cyan-penguin bill, then [E] Take Cash -> reveals explicit Total/Paid/Change Due!
  await page.locator('#btn-uv-light').click();
  await waitSec(4.0);
  await page.keyboard.press('KeyE'); // Inspects cash tray -> opens explicit Change Due strip!
  await waitSec(5.5); // Let viewer clearly read Total: $10.00 · Paid: $20.00 · Change Due: $10.00!
  await page.locator('#btn-uv-light').click();
  cues.push({ t: curSec(), key: 'drawer', gain: 0.78 });
  if (await page.locator('[data-chg="10"]').isVisible()) {
    await page.locator('[data-chg="10"]').click();
    await waitSec(2.5);
    cues.push({ t: curSec(), key: 'bag', gain: 0.75 });
    await page.keyboard.press('KeyE'); // Hand over packed bag!
  } else {
    await page.evaluate(() => window.__GAME_DEBUG__.serveCurrentHumanCleanly());
  }
  cues.push({ t: curSec() + 2.4, key: 'door', gain: 0.8 });
  await waitSec(18.0); // Watch Wattan physically walk back out through the sliding glass doors!

  // 5. Customer 2 (q2_nv_student - CCTV Invisible Ghost): Check CAM02 Normal vs NV -> Stay Calm & Serve (+$25) (~78s)
  console.log('[10-Min EN] 5/11 Customer 2: NV Student (CCTV Normal vs NV + Calm Serve)...');
  cues.push({ t: curSec() + 1.5, key: 'door', gain: 0.8 });
  await page.evaluate(() => window.__GAME_DEBUG__.spawnQueueIndex(1));
  await waitSec(16.0);
  await page.evaluate(() => window.__GAME_DEBUG__.fastArriveCounter());
  await waitSec(8.0);
  await page.locator('#btn-hud-cctv').click();
  await page.locator('[data-cam="1"]').click();
  await waitSec(5.0); // Visible in normal CCTV with Clerk Lin Mo
  await page.locator('#btn-cctv-nv').click();
  await waitSec(6.5); // VANISHES in Night Vision!
  await page.locator('#btn-cctv-nv').click();
  await page.locator('#btn-close-cctv').click();
  await waitSec(5.0);
  cues.push({ t: curSec(), key: 'beep', gain: 0.78 });
  cues.push({ t: curSec() + 0.7, key: 'bag', gain: 0.75 });
  await page.evaluate(() => window.__GAME_DEBUG__.serveCurrentHumanCleanly());
  cues.push({ t: curSec() + 2.4, key: 'door', gain: 0.8 });
  await waitSec(11.0);

  // Stroll through store aisles & cold chillers (~18s)
  await glide(-5.0, 1.65, Math.PI, -1.8, 4.2, -0.6, 5.0);
  await glide(-1.8, 4.2, -0.6, 3.2, 2.2, -1.2, 5.5);
  await waitSec(3.0);
  await glide(3.2, 2.2, -1.2, -5.0, 1.65, Math.PI, 5.0);

  // 6. Customer 3 (q3_delivery - Night Courier) (~55s)
  console.log('[10-Min EN] 6/11 Customer 3: Night Delivery Courier...');
  cues.push({ t: curSec() + 1.5, key: 'door', gain: 0.8 });
  await page.evaluate(() => window.__GAME_DEBUG__.spawnQueueIndex(2));
  await waitSec(13.0);
  await page.evaluate(() => window.__GAME_DEBUG__.fastArriveCounter());
  await waitSec(9.0);
  cues.push({ t: curSec(), key: 'beep', gain: 0.78 });
  cues.push({ t: curSec() + 0.6, key: 'drawer', gain: 0.75 });
  await page.evaluate(() => window.__GAME_DEBUG__.serveCurrentHumanCleanly());
  cues.push({ t: curSec() + 2.4, key: 'door', gain: 0.8 });
  await waitSec(11.0);

  // 7. Customer 4 (q4_polite_leaf - 02:00 AM Trap Call + Fake Rule #6 + [R] Polite Refusal) (~68s)
  console.log('[10-Min EN] 7/11 Customer 4: Polite Leaf + 02:00 AM Fake Rule #6 + [R] Polite Refusal...');
  cues.push({ t: curSec(), key: 'vo2am', gain: 0.92 });
  await page.evaluate(() => window.__GAME_DEBUG__.spawnQueueIndex(3));
  await waitSec(12.0);
  await page.evaluate(() => {
    window.__GAME_DEBUG__.fastArriveCounter();
    window.__GAME_DEBUG__.teleport(-5.0, 1.65, Math.PI, -0.05);
  });
  await waitSec(8.0);
  await page.locator('#btn-uv-light').click();
  await waitSec(9.0); // Expose crimson blood veins & Clerk #13 UV warning on Fake Rule #6
  if (await page.locator('#pinboard-fake-rule-6').isVisible()) {
    await page.locator('#pinboard-fake-rule-6').click();
  }
  await waitSec(5.5);
  cues.push({ t: curSec(), key: 'voPolite', gain: 0.96 });
  await page.locator('#btn-polite-refusal').click();
  cues.push({ t: curSec() + 2.4, key: 'door', gain: 0.8 });
  await waitSec(12.0); // Watch Polite Leaf turn & walk out through the glass doors!
  await page.locator('#btn-uv-light').click();

  // 8. Customer 5 (q5_mother_phantom_child - 03:00 AM Witching Hour) (~62s)
  console.log('[10-Min EN] 8/11 Customer 5: Mother & Phantom Child + 03:00 AM PA Warning...');
  cues.push({ t: curSec(), key: 'drone', gain: 0.52, maxDur: 10.0 });
  cues.push({ t: curSec() + 0.5, key: 'vo3am', gain: 0.92 });
  await page.evaluate(() => window.__GAME_DEBUG__.spawnQueueIndex(4));
  await waitSec(14.0);
  await page.evaluate(() => window.__GAME_DEBUG__.fastArriveCounter());
  await waitSec(7.0);
  // Verify child is invisible on CCTV CAM02!
  await page.locator('#btn-hud-cctv').click();
  await page.locator('[data-cam="1"]').click();
  await waitSec(6.5);
  await page.locator('#btn-close-cctv').click();
  await waitSec(4.0);
  cues.push({ t: curSec(), key: 'voPolite', gain: 0.95 });
  await page.locator('#btn-polite-refusal').click();
  cues.push({ t: curSec() + 2.4, key: 'door', gain: 0.8 });
  await waitSec(11.0);

  // 9. Customer 6 (q6_red_guest_lure - Full Name Call + Crimson Lights -> Louver Cabinet Hide!) (~58s)
  console.log('[10-Min EN] 9/11 Customer 6: Red Guest Name Lure -> Louver Cabinet Stealth...');
  cues.push({ t: curSec(), key: 'whisper1', gain: 0.88 });
  cues.push({ t: curSec() + 1.2, key: 'radio', gain: 0.35, maxDur: 6.0 });
  await page.evaluate(() => window.__GAME_DEBUG__.spawnQueueIndex(5));
  await waitSec(11.0);
  await page.evaluate(() => window.__GAME_DEBUG__.fastArriveCounter());
  await waitSec(6.5);
  await page.locator('#btn-toggle-hide').click();
  cues.push({ t: curSec(), key: 'steps', gain: 0.82, maxDur: 6.0 });
  await page.keyboard.down('Space');
  await waitSec(12.0);
  await page.keyboard.up('Space');
  await page.locator('#btn-toggle-hide').click();
  await waitSec(8.0);

  // 10. Customer 8 (q8_back_head_clerk - Duplicate Clerk Lin Mo) + Rainy Exterior Lightning Watcher (~52s)
  console.log('[10-Min EN] 10/11 Customer 8: Duplicate Clerk + Rainy Exterior Lightning Watcher...');
  cues.push({ t: curSec(), key: 'whisper2', gain: 0.85 });
  await page.evaluate(() => window.__GAME_DEBUG__.spawnQueueIndex(7));
  await waitSec(11.0);
  await page.evaluate(() => window.__GAME_DEBUG__.fastArriveCounter());
  await waitSec(7.0);
  cues.push({ t: curSec(), key: 'voPolite', gain: 0.95 });
  await page.locator('#btn-polite-refusal').click();
  await waitSec(9.0);

  // Exterior rainy street + lightning flash!
  await page.evaluate(() => window.__GAME_DEBUG__.teleport(0.0, 15.2, 0.0, 0.02));
  await waitSec(5.0);
  cues.push({ t: curSec(), key: 'thunder', gain: 0.9 });
  await page.evaluate(() => window.__GAME_DEBUG__.triggerLightning());
  await waitSec(8.0);

  // 11. Boss Lockdown Finale, Ending E10 Perfect Inspector & 10/10 Endings Gallery (~75s)
  console.log('[10-Min EN] 11/11 Boss Lockdown Finale, Ending E10 & 10/10 Endings Gallery...');
  protectSanity = false;
  cues.push({ t: curSec(), key: 'boss1', gain: 0.88 });
  await page.evaluate(() => {
    window.__GAME_DEBUG__.jumpToChapter('boss_lockdown');
    window.__GAME_DEBUG__.teleport(0.0, 2.5, Math.PI, -0.02);
  });
  await waitSec(20.0);

  cues.push({ t: curSec(), key: 'boss2', gain: 0.85, maxDur: 4.5 });
  for (const code of ['E01', 'E02', 'E03', 'E04', 'E05', 'E06', 'E07', 'E08', 'E09', 'E10']) {
    await page.evaluate((c) => window.__GAME_DEBUG__.triggerV2Ending(c), code);
  }
  await waitSec(20.0); // Ending E10: Perfect Inspector!

  await page.locator('#btn-end-title').click();
  await page.locator('#btn-endings-gallery').click();
  await waitSec(22.0); // Full 10/10 Collectible Endings Gallery!

  const totalSec = curSec();
  await context.close();
  const webmPath = await videoObj.path();
  await browser.close();
  browser = null;

  console.log(`[10-Min EN] Mixing stereo WAV (${totalSec.toFixed(1)}s)...`);
  buildCompleteStereoWav(totalSec, cues, WAV_PATH);

  console.log('[10-Min EN] Encoding 720p H.264 MP4...');
  execFileSync(
    'ffmpeg',
    [
      '-y',
      '-i', webmPath,
      '-i', WAV_PATH,
      '-c:v', 'libx264',
      '-pix_fmt', 'yuv420p',
      '-crf', '24',
      '-preset', 'fast',
      '-c:a', 'aac',
      '-b:a', '128k',
      '-shortest',
      '-movflags', '+faststart',
      OUT_MP4,
    ],
    { stdio: 'inherit' }
  );

  const mb = (fs.statSync(OUT_MP4).size / 1024 / 1024).toFixed(2);
  console.log(`DONE: ${OUT_MP4} (${totalSec.toFixed(1)}s, ${mb} MB)`);
}

run()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(async () => {
    try {
      if (browser) await browser.close();
    } catch {}
    try {
      server.kill();
    } catch {}
    fs.rmSync(TMP_DIR, { recursive: true, force: true });
    process.exit(process.exitCode ?? 0);
  });
