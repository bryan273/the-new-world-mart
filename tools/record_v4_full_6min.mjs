import { chromium } from '@playwright/test';
import { spawn, execFileSync } from 'child_process';
import fs from 'fs';
import path from 'path';

const ROOT = process.cwd();
const AUDIO_DIR = path.join(ROOT, 'public', 'audio');
const FRAME_DIR = path.join(ROOT, 'tests', 'e2e', 'video_frames_v4_full');
const WAV_PATH = path.join(FRAME_DIR, 'full_gameplay_audio.wav');
const OUT_MP4 = path.join(ROOT, 'PENGUIN_MART_V4_Full_Gameplay_5min.mp4');

fs.rmSync(FRAME_DIR, { recursive: true, force: true });
fs.mkdirSync(FRAME_DIR, { recursive: true });

const server = spawn('npm.cmd run preview', {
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

function buildFullStereoMixWav(totalSec, cues, outPath) {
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
    voIntro: decodeOggStereo44k('vo_zh_intro_narrator.ogg'),
    voBrief: decodeOggStereo44k('vo_zh_phone_briefing.ogg'),
    vo2am: decodeOggStereo44k('vo_zh_phone_2am_trap.ogg'),
    vo3am: decodeOggStereo44k('vo_zh_pa_3am_warning.ogg'),
    voPolite: decodeOggStereo44k('vo_zh_polite_excuse.ogg'),
    whisper1: decodeOggStereo44k('vo_anomaly_whisper_1.ogg'),
    whisper2: decodeOggStereo44k('vo_anomaly_whisper_2.ogg'),
    boss1: decodeOggStereo44k('vo_boss_double_layer_1.ogg'),
    boss2: decodeOggStereo44k('vo_boss_double_layer_2.ogg'),
  };

  for (let i = 0; i < totalSamples; i++) {
    const bi = i % bank.bgm.frames;
    const ri = i % bank.rain.frames;
    const hi = i % bank.hum.frames;
    left[i] += bank.bgm.l[bi] * 0.25 + bank.rain.l[ri] * 0.22 + bank.hum.l[hi] * 0.16;
    right[i] += bank.bgm.r[bi] * 0.25 + bank.rain.r[ri] * 0.22 + bank.hum.r[hi] * 0.16;
  }

  const stamp = (clip, startSec, gain = 0.88, maxDurSec = null) => {
    const i0 = Math.max(0, Math.floor(startSec * sr));
    const limit = maxDurSec ? Math.min(clip.frames, Math.floor(maxDurSec * sr)) : clip.frames;
    for (let k = 0; k < limit && i0 + k < totalSamples; k++) {
      left[i0 + k] += clip.l[k] * gain;
      right[i0 + k] += clip.r[k] * gain;
    }
  };

  for (const c of cues) {
    const clip = bank[c.key];
    if (clip) stamp(clip, c.t, c.gain ?? 0.88, c.maxDur ?? null);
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

  for (let i = 0; i < totalSamples; i++) {
    const lv = Math.max(-0.98, Math.min(0.98, Math.tanh(left[i])));
    const rv = Math.max(-0.98, Math.min(0.98, Math.tanh(right[i])));
    buf.writeInt16LE(Math.round(lv * 32767), 44 + i * 4);
    buf.writeInt16LE(Math.round(rv * 32767), 44 + i * 4 + 2);
  }
  fs.writeFileSync(outPath, buf);
}

let browser = null;

async function run() {
  await waitForServer('http://127.0.0.1:4173');
  browser = await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: ['--use-gl=angle', '--use-angle=d3d11', '--ignore-gpu-blocklist'],
  });

  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const fps = 12; // 12 fps -> 3600+ frames = 5.0+ minutes smooth, fast capture!
  let frameIdx = 0;
  let protectSanity = false;
  const cues = [];
  const curSec = () => frameIdx / fps;

  async function hold(seconds, tickMs = 25) {
    const count = Math.max(1, Math.round(seconds * fps));
    for (let i = 0; i < count; i++) {
      if (protectSanity && i % 10 === 0) {
        await page.evaluate(() => {
          window.__GAME_DEBUG__?.setVars?.({ sanity: 96, strikes: 0 });
        }).catch(() => {});
      }
      const fName = path.join(FRAME_DIR, `frame_${String(frameIdx++).padStart(5, '0')}.jpg`);
      await page.screenshot({ path: fName, type: 'jpeg', quality: 84 });
      if (tickMs > 0) await page.waitForTimeout(tickMs);
    }
  }

  async function glide(fromX, fromZ, fromYaw, toX, toZ, toYaw, seconds) {
    const steps = Math.max(2, Math.round(seconds * fps));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const s = t * t * (3 - 2 * t);
      const x = fromX + (toX - fromX) * s;
      const z = fromZ + (toZ - fromZ) * s;
      const y = fromYaw + (toYaw - fromYaw) * s;
      await page.evaluate(([px, pz, py]) => window.__GAME_DEBUG__.teleport(px, pz, py), [x, z, y]);
      const fName = path.join(FRAME_DIR, `frame_${String(frameIdx++).padStart(5, '0')}.jpg`);
      await page.screenshot({ path: fName, type: 'jpeg', quality: 84 });
      await page.waitForTimeout(25);
    }
  }

  // [0:00 - 0:22] 1. Title Screen, Language Switch (ZH <-> EN), Settings
  console.log('[5-Min Gameplay] 1/12 Title Screen & Settings...');
  await page.goto('http://127.0.0.1:4173', { waitUntil: 'networkidle' });
  await page.waitForTimeout(800);
  await hold(5.0);
  await page.locator('#btn-title-quick-lang').click();
  await hold(4.0);
  await page.locator('#btn-title-quick-lang').click();
  await hold(3.0);
  await page.locator('#btn-settings').click();
  await hold(4.5);
  await page.locator('#btn-close-settings').click();
  await hold(2.0);

  // [0:22 - 0:42] 2. Full 15s Gemini Omni Intro Story Video + Mandarin Narrator VO
  console.log('[5-Min Gameplay] 2/12 Full 15s Gemini Omni Intro Video...');
  cues.push({ t: curSec(), key: 'voIntro', gain: 0.94 });
  await page.locator('#btn-play').click();
  await hold(15.5, 65);
  if (await page.locator('#btn-begin-shift').isVisible()) {
    await page.locator('#btn-begin-shift').click();
  }
  await page.waitForTimeout(800);

  // [0:42 - 1:35] 3. Guided 5-Step Pre-Midnight Tutorial
  console.log('[5-Min Gameplay] 3/12 Guided 5-Step Pre-Midnight Tutorial...');
  protectSanity = true;
  cues.push({ t: curSec(), key: 'voBrief', gain: 0.92 });
  await hold(5.0);

  // Step 1: Walk to Green Wall Time Clock & Punch In
  await glide(-5.0, 1.65, Math.PI, -6.9, 2.25, Math.PI * 0.52, 3.0);
  await hold(3.0);
  await page.evaluate(() => window.__GAME_DEBUG__.setVars({ clockedIn: true }));
  await hold(2.5);

  // Step 2: Turn back to counter, open [Tab] 4-Card Illustrated Guide (pins #hud-rule-pinboard!)
  await glide(-6.9, 2.25, Math.PI * 0.52, -5.0, 1.65, Math.PI, 2.5);
  await page.keyboard.press('Tab');
  await hold(6.0);
  await page.evaluate(() => window.__GAME_DEBUG__.setLocale('en'));
  await hold(3.5);
  await page.evaluate(() => window.__GAME_DEBUG__.setLocale('zh'));
  await page.locator('#btn-close-rulebook').click();
  await hold(3.0);

  // Step 3: Power on POS, pick up Milk Bread, scan & bag
  await page.evaluate(() => window.__GAME_DEBUG__.pickUpItem('item_bread'));
  await hold(3.5);
  cues.push({ t: curSec(), key: 'beep', gain: 0.8 });
  await hold(2.5);

  // Step 4: Test CCTV Night Vision (all 4 cameras!) + [V] UV Penlight
  await page.locator('#btn-hud-cctv').click();
  await hold(2.5);
  await page.locator('#btn-cctv-nv').click();
  for (const cam of ['0', '1', '2', '3']) {
    await page.locator(`[data-cam="${cam}"]`).click();
    await hold(2.2);
  }
  await page.locator('#btn-close-cctv').click();
  await page.locator('#btn-uv-light').click();
  await hold(3.0);
  await page.locator('#btn-uv-light').click();

  // Step 5: Test Enclosed Louver Cabinet [H] + Hold Breath [Space]
  await page.locator('#btn-toggle-hide').click();
  await page.keyboard.down('Space');
  await hold(4.0);
  await page.keyboard.up('Space');
  await page.locator('#btn-toggle-hide').click();
  await hold(2.0);

  // [1:35 - 2:05] 4. Customer 1 (q1_wattan - Human): Walk with BasketMount_R, Scan, UV Real Cash, Serve (+$20)
  console.log('[5-Min Gameplay] 4/12 Customer 1: Human Shopper (q1_wattan)...');
  cues.push({ t: curSec(), key: 'door', gain: 0.82 });
  await page.evaluate(() => {
    window.__GAME_DEBUG__.completePracticeScan();
    window.__GAME_DEBUG__.spawnQueueIndex(0);
  });
  await hold(5.5); // Watch shopper enter & walk across store with BasketMount_R!
  await page.evaluate(() => {
    window.__GAME_DEBUG__.fastArriveCounter();
    window.__GAME_DEBUG__.teleport(-5.0, 1.65, Math.PI);
  });
  await hold(4.5);
  await page.evaluate(() => window.__GAME_DEBUG__.pickUpItem('item_bread'));
  cues.push({ t: curSec(), key: 'beep', gain: 0.78 });
  await hold(3.5);
  await page.locator('#btn-uv-light').click();
  await hold(4.0);
  await page.locator('#btn-uv-light').click();
  cues.push({ t: curSec(), key: 'bag', gain: 0.75 });
  cues.push({ t: curSec() + 0.5, key: 'drawer', gain: 0.75 });
  await page.evaluate(() => window.__GAME_DEBUG__.serveCurrentHumanCleanly());
  await hold(4.5);

  // [2:05 - 2:35] 5. Customer 2 (q2_nv_student - CCTV Invisible Ghost): Check NV -> Stay Calm & Serve (+$25) + Flying Goods!
  console.log('[5-Min Gameplay] 5/12 Customer 2: CCTV NV Ghost (q2_nv_student)...');
  cues.push({ t: curSec(), key: 'door', gain: 0.8 });
  await page.evaluate(() => {
    window.__GAME_DEBUG__.spawnQueueIndex(1);
    window.__GAME_DEBUG__.fastArriveCounter();
  });
  await hold(4.0);
  await page.locator('#btn-hud-cctv').click();
  await page.locator('[data-cam="1"]').click();
  await hold(5.0); // Missing on CCTV Night Vision!
  await page.locator('#btn-close-cctv').click();
  await hold(4.0);
  // Look down slightly & serve calmly (+$25!)
  cues.push({ t: curSec(), key: 'beep', gain: 0.78 });
  cues.push({ t: curSec() + 0.6, key: 'bag', gain: 0.75 });
  await page.evaluate(() => window.__GAME_DEBUG__.serveCurrentHumanCleanly());
  await hold(5.0);

  // Walk into Aisle 2 to inspect store aisles & chillers
  await glide(-5.0, 1.65, Math.PI, -0.8, 3.8, -0.55, 3.5);
  await hold(3.5);
  await glide(-0.8, 3.8, -0.55, -5.0, 1.65, Math.PI, 3.0);

  // [2:35 - 3:00] 6. Customer 3 (q3_delivery_worker - Human + $10 Change + Wet Footprints)
  console.log('[5-Min Gameplay] 6/12 Customer 3: Night Courier (q3_delivery)...');
  cues.push({ t: curSec(), key: 'door', gain: 0.8 });
  await page.evaluate(() => {
    window.__GAME_DEBUG__.spawnQueueIndex(2);
    window.__GAME_DEBUG__.fastArriveCounter();
  });
  await hold(6.0);
  cues.push({ t: curSec(), key: 'beep', gain: 0.78 });
  cues.push({ t: curSec() + 0.5, key: 'drawer', gain: 0.75 });
  await page.evaluate(() => window.__GAME_DEBUG__.serveCurrentHumanCleanly());
  await hold(5.0);

  // [3:00 - 3:35] 7. Customer 4 (q4_polite_leaf - 02:00 AM Trap Call + Fake Rule #6 UV Cross-Out + [R] Polite Refusal!)
  console.log('[5-Min Gameplay] 7/12 Customer 4: Leaf Money + 02:00 AM Fake Rule #6 + [R] Polite Refusal...');
  cues.push({ t: curSec(), key: 'vo2am', gain: 0.92 });
  await page.evaluate(() => {
    window.__GAME_DEBUG__.spawnQueueIndex(3);
    window.__GAME_DEBUG__.fastArriveCounter();
    window.__GAME_DEBUG__.teleport(-5.0, 1.65, Math.PI);
  });
  await hold(6.0);
  // Turn on UV Penlight -> exposes crimson blood veins + Clerk #13 warning on Fake Rule #6!
  await page.locator('#btn-uv-light').click();
  await hold(5.5);
  await page.locator('#pinboard-fake-rule-6').click();
  await hold(3.5);
  // Press [R] Polite Refusal -> flips prop_polite_placard.glb + plays Mandarin polite excuse!
  cues.push({ t: curSec(), key: 'voPolite', gain: 0.96 });
  await page.locator('#btn-polite-refusal').click();
  await hold(6.5);
  await page.locator('#btn-uv-light').click();

  // [3:35 - 4:05] 8. Customer 5 (q5_mother_phantom_child) & 03:00 AM Breach
  console.log('[5-Min Gameplay] 8/12 Customer 5: Mother & Phantom Child + 03:00 AM PA Warning...');
  cues.push({ t: curSec(), key: 'drone', gain: 0.55, maxDur: 8.0 });
  cues.push({ t: curSec() + 0.4, key: 'vo3am', gain: 0.92 });
  await page.evaluate(() => window.__GAME_DEBUG__.spawnQueueIndex(4));
  await hold(6.5); // Watch mother & yellow-raincoat child walk in!
  await page.evaluate(() => window.__GAME_DEBUG__.fastArriveCounter());
  await hold(4.5);
  cues.push({ t: curSec(), key: 'voPolite', gain: 0.95 });
  await page.locator('#btn-polite-refusal').click();
  await hold(5.5);

  // [4:05 - 4:35] 9. Customer 6 (q6_red_guest_lure - Full Name Call + Crimson Lights -> [H] Louver Cabinet + Hold Breath!)
  console.log('[5-Min Gameplay] 9/12 Customer 6: Red Guest Name Lure -> Louver Cabinet Hide...');
  cues.push({ t: curSec(), key: 'whisper1', gain: 0.88 });
  cues.push({ t: curSec() + 1.2, key: 'radio', gain: 0.35, maxDur: 5.0 });
  await page.evaluate(() => {
    window.__GAME_DEBUG__.spawnQueueIndex(5);
    window.__GAME_DEBUG__.fastArriveCounter();
  });
  await hold(4.5);
  await page.locator('#btn-toggle-hide').click();
  cues.push({ t: curSec(), key: 'steps', gain: 0.8, maxDur: 4.5 });
  await page.keyboard.down('Space');
  await hold(7.5);
  await page.keyboard.up('Space');
  await page.locator('#btn-toggle-hide').click();
  await hold(4.0);

  // [4:35 - 5:00] 10. Customer 8 (q8_back_head_clerk) + Rainy Neon Exterior Lightning Watcher!
  console.log('[5-Min Gameplay] 10/12 Customer 8: Duplicate Clerk + Exterior Lightning Watcher...');
  cues.push({ t: curSec(), key: 'whisper2', gain: 0.85 });
  await page.evaluate(() => {
    window.__GAME_DEBUG__.spawnQueueIndex(7);
    window.__GAME_DEBUG__.fastArriveCounter();
  });
  await hold(5.0);
  cues.push({ t: curSec(), key: 'voPolite', gain: 0.95 });
  await page.locator('#btn-polite-refusal').click();
  await hold(4.5);

  // Exterior rainy street + lightning flash!
  await page.evaluate(() => window.__GAME_DEBUG__.teleport(0.0, 15.2, 0.0));
  await hold(3.0);
  cues.push({ t: curSec(), key: 'thunder', gain: 0.88 });
  await page.evaluate(() => window.__GAME_DEBUG__.triggerLightning());
  await hold(5.0);

  // [5:00 - 5:22] 11. Boss Lockdown Finale + Ending E10 Perfect Inspector + 10/10 Endings Gallery!
  console.log('[5-Min Gameplay] 11/12 Boss Lockdown Finale & 10/10 Endings Gallery...');
  protectSanity = false;
  cues.push({ t: curSec(), key: 'boss1', gain: 0.88 });
  await page.evaluate(() => {
    window.__GAME_DEBUG__.jumpToChapter('boss_lockdown');
    window.__GAME_DEBUG__.teleport(0.0, 2.5, Math.PI);
  });
  await hold(6.5);

  cues.push({ t: curSec(), key: 'boss2', gain: 0.85, maxDur: 4.0 });
  for (const code of ['E01', 'E02', 'E03', 'E04', 'E05', 'E06', 'E07', 'E08', 'E09', 'E10']) {
    await page.evaluate((c) => window.__GAME_DEBUG__.triggerV2Ending(c), code);
  }
  await hold(7.0); // Show Ending E10: Perfect Inspector!

  await page.locator('#btn-end-title').click();
  await page.locator('#btn-endings-gallery').click();
  await hold(8.0); // Show full 10/10 Collectible Endings Gallery!

  await browser.close();

  const totalSec = frameIdx / fps;
  console.log(`[5-Min Gameplay] 12/12 Mixing stereo WAV (${totalSec.toFixed(1)}s, ${frameIdx} frames)...`);
  buildFullStereoMixWav(totalSec, cues, WAV_PATH);

  console.log('[5-Min Gameplay] Encoding 720p H.264 MP4...');
  execFileSync(
    'ffmpeg',
    [
      '-y',
      '-framerate', String(fps),
      '-i', path.join(FRAME_DIR, 'frame_%05d.jpg'),
      '-i', WAV_PATH,
      '-c:v', 'libx264',
      '-pix_fmt', 'yuv420p',
      '-crf', '24',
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
    fs.rmSync(FRAME_DIR, { recursive: true, force: true });
    process.exit(process.exitCode ?? 0);
  });
