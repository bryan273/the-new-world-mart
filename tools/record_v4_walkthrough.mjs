import { chromium } from '@playwright/test';
import { spawn, execFileSync } from 'child_process';
import fs from 'fs';
import path from 'path';

const ROOT = process.cwd();
const AUDIO_DIR = path.join(ROOT, 'public', 'audio');
const FRAME_DIR = path.join(ROOT, 'tests', 'e2e', 'video_frames_v4');
const WAV_PATH = path.join(FRAME_DIR, 'walkthrough_v4_audio.wav');
const OUT_MP4 = path.join(ROOT, 'PENGUIN_MART_V4_Walkthrough.mp4');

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

function buildV4StereoMixWav(totalSec, cues, outPath) {
  const sr = 44100;
  const totalSamples = Math.max(sr, Math.ceil(totalSec * sr));
  const left = new Float32Array(totalSamples);
  const right = new Float32Array(totalSamples);

  const bank = {
    bgm: decodeOggStereo44k('bgm_penguin_mart_loop.ogg'),
    rain: decodeOggStereo44k('amb_rain_storm_glass_loop.ogg'),
    hum: decodeOggStereo44k('amb_store_fluorescent_fridge_loop.ogg'),
    door: decodeOggStereo44k('sfx_door_chime_enter.ogg'),
    beep: decodeOggStereo44k('sfx_barcode_beep_crisp.ogg'),
    bag: decodeOggStereo44k('sfx_plastic_bag_rustle.ogg'),
    drawer: decodeOggStereo44k('sfx_cash_drawer_open.ogg'),
    steps: decodeOggStereo44k('sfx_wet_footsteps_slow.ogg'),
    drone: decodeOggStereo44k('sfx_03am_blackout_drone.ogg'),
    voIntro: decodeOggStereo44k('vo_zh_intro_narrator.ogg'),
    voBrief: decodeOggStereo44k('vo_zh_phone_briefing.ogg'),
    vo2am: decodeOggStereo44k('vo_zh_phone_2am_trap.ogg'),
    vo3am: decodeOggStereo44k('vo_zh_pa_3am_warning.ogg'),
    voPolite: decodeOggStereo44k('vo_zh_polite_excuse.ogg'),
  };

  // Continuous bed: Lyria 3.5 Penguin Mart BGM + rain + store hum
  for (let i = 0; i < totalSamples; i++) {
    const bi = i % bank.bgm.frames;
    const ri = i % bank.rain.frames;
    const hi = i % bank.hum.frames;
    left[i] += bank.bgm.l[bi] * 0.28 + bank.rain.l[ri] * 0.24 + bank.hum.l[hi] * 0.18;
    right[i] += bank.bgm.r[bi] * 0.28 + bank.rain.r[ri] * 0.24 + bank.hum.r[hi] * 0.18;
  }

  const stamp = (clip, startSec, gain = 0.85, maxDurSec = null) => {
    const i0 = Math.max(0, Math.floor(startSec * sr));
    const limit = maxDurSec ? Math.min(clip.frames, Math.floor(maxDurSec * sr)) : clip.frames;
    for (let k = 0; k < limit && i0 + k < totalSamples; k++) {
      left[i0 + k] += clip.l[k] * gain;
      right[i0 + k] += clip.r[k] * gain;
    }
  };

  for (const c of cues) {
    const clip = bank[c.key];
    if (clip) stamp(clip, c.t, c.gain ?? 0.85, c.maxDur ?? null);
  }

  // Soft-clip limiter + 16-bit PCM WAV header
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

async function run() {
  await waitForServer('http://127.0.0.1:4173');
  const browser = await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: ['--use-gl=angle', '--use-angle=d3d11', '--ignore-gpu-blocklist'],
  });

  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const fps = 15;
  let frameIdx = 0;
  const cues = [];
  const curSec = () => frameIdx / fps;

  async function captureFrames(count, delayMs = 45) {
    for (let i = 0; i < count; i++) {
      const fName = path.join(FRAME_DIR, `frame_${String(frameIdx++).padStart(5, '0')}.jpg`);
      await page.screenshot({ path: fName, type: 'jpeg', quality: 88 });
      if (delayMs > 0) await page.waitForTimeout(delayMs);
    }
  }

  console.log('[V4 Walkthrough] 1. Title Screen & Bilingual Toggle...');
  await page.goto('http://127.0.0.1:4173', { waitUntil: 'networkidle' });
  await page.waitForTimeout(900);
  await captureFrames(24, 30);

  // Brief EN toggle preview then back to ZH
  await page.locator('#btn-title-quick-lang').click();
  await captureFrames(15, 30);
  await page.locator('#btn-title-quick-lang').click();
  await captureFrames(12, 30);

  console.log('[V4 Walkthrough] 2. Gemini Omni Intro Story Video + Mandarin VO...');
  cues.push({ t: curSec(), key: 'voIntro', gain: 0.92, maxDur: 4.5 });
  await page.locator('#btn-play').click();
  await page.waitForTimeout(400);
  await captureFrames(55, 65);
  await page.locator('#btn-begin-shift').click();
  await page.waitForTimeout(900);

  console.log('[V4 Walkthrough] 3. Counter +Z POV & Step 1 Time Clock Waypoint...');
  cues.push({ t: curSec(), key: 'voBrief', gain: 0.86, maxDur: 5.0 });
  await captureFrames(28, 35);

  // Smooth FPS pan left toward glowing green Wall Time Clock
  for (let i = 0; i <= 14; i++) {
    const yaw = Math.PI - (i / 14) * (Math.PI * 0.45);
    const px = -5.0 - (i / 14) * 1.7;
    const pz = 1.65 + (i / 14) * 0.45;
    await page.evaluate(([x, z, y]) => window.__GAME_DEBUG__.teleport(x, z, y), [px, pz, yaw]);
    await captureFrames(1, 25);
  }
  await captureFrames(18, 35);

  console.log('[V4 Walkthrough] 4. 4-Card Illustrated Guide...');
  await page.evaluate(() => window.__GAME_DEBUG__.teleport(-5.0, 1.65, Math.PI));
  await page.keyboard.press('Tab');
  await page.waitForTimeout(200);
  await captureFrames(26, 30);
  await page.locator('#btn-close-rulebook').click();

  console.log('[V4 Walkthrough] 5. Human Shopper + Astra Hands Bread + Serve...');
  cues.push({ t: curSec(), key: 'door', gain: 0.75 });
  await page.evaluate(() => {
    window.__GAME_DEBUG__.completePracticeScan();
    window.__GAME_DEBUG__.spawnQueueIndex(0);
    window.__GAME_DEBUG__.fastArriveCounter();
    window.__GAME_DEBUG__.teleport(-5.0, 1.65, Math.PI);
  });
  await page.waitForTimeout(350);
  await captureFrames(22, 35);

  await page.evaluate(() => window.__GAME_DEBUG__.pickUpItem('item_bread'));
  cues.push({ t: curSec(), key: 'beep', gain: 0.75 });
  await captureFrames(22, 35);
  cues.push({ t: curSec(), key: 'bag', gain: 0.72 });
  cues.push({ t: curSec() + 0.4, key: 'drawer', gain: 0.72 });
  await page.evaluate(() => window.__GAME_DEBUG__.serveCurrentHumanCleanly());
  await captureFrames(20, 35);

  console.log('[V4 Walkthrough] 6. q2 Night Vision Ghost -> Stay Calm Serve (+$25)...');
  await page.evaluate(() => {
    window.__GAME_DEBUG__.spawnQueueIndex(1);
    window.__GAME_DEBUG__.fastArriveCounter();
  });
  await page.locator('#btn-hud-cctv').click();
  await page.locator('[data-cam="1"]').click();
  await page.locator('#btn-cctv-nv').click();
  await page.waitForTimeout(250);
  await captureFrames(24, 35);
  await page.locator('#btn-close-cctv').click();
  await page.evaluate(() => window.__GAME_DEBUG__.serveCurrentHumanCleanly());
  await captureFrames(18, 35);

  console.log('[V4 Walkthrough] 7. 02:00 AM Fake Rule #6 + UV Penlight [V] + Polite Refusal [R]...');
  cues.push({ t: curSec(), key: 'vo2am', gain: 0.85, maxDur: 4.0 });
  await page.evaluate(() => {
    window.__GAME_DEBUG__.spawnQueueIndex(3);
    window.__GAME_DEBUG__.fastArriveCounter();
    window.__GAME_DEBUG__.teleport(-5.0, 1.65, Math.PI);
  });
  await page.waitForTimeout(350);
  await page.locator('#btn-uv-light').click();
  await captureFrames(28, 35);
  await page.locator('#pinboard-fake-rule-6').click();
  await captureFrames(14, 30);

  cues.push({ t: curSec(), key: 'voPolite', gain: 0.95 });
  await page.locator('#btn-polite-refusal').click();
  await captureFrames(32, 35);

  console.log('[V4 Walkthrough] 8. 03:00 AM Breach -> Inside Louver Cabinet [H] + Hold Breath...');
  cues.push({ t: curSec(), key: 'drone', gain: 0.55, maxDur: 4.5 });
  cues.push({ t: curSec() + 0.3, key: 'vo3am', gain: 0.88, maxDur: 4.2 });
  cues.push({ t: curSec() + 1.5, key: 'steps', gain: 0.72, maxDur: 3.0 });
  await page.evaluate(() => window.__GAME_DEBUG__.spawnQueueIndex(4));
  await page.locator('#btn-toggle-hide').click();
  await page.keyboard.down('Space');
  await captureFrames(42, 40);
  await page.keyboard.up('Space');
  await page.locator('#btn-toggle-hide').click();

  console.log('[V4 Walkthrough] 9. Rainy Neon Exterior & 10/10 Endings Gallery...');
  await page.evaluate(() => window.__GAME_DEBUG__.teleport(0.0, 15.2, 0.0));
  await captureFrames(24, 35);

  for (const code of ['E01', 'E02', 'E03', 'E04', 'E05', 'E06', 'E07', 'E08', 'E09', 'E10']) {
    await page.evaluate((c) => window.__GAME_DEBUG__.triggerV2Ending(c), code);
  }
  await page.locator('#btn-end-title').click();
  await page.locator('#btn-endings-gallery').click();
  await page.waitForTimeout(300);
  await captureFrames(28, 35);

  await browser.close();

  const totalSec = frameIdx / fps;
  console.log(`[V4 Walkthrough] Mixing stereo WAV (${totalSec.toFixed(1)}s, ${frameIdx} frames)...`);
  buildV4StereoMixWav(totalSec, cues, WAV_PATH);

  console.log('[V4 Walkthrough] Encoding 720p H.264 MP4...');
  execFileSync(
    'ffmpeg',
    [
      '-y',
      '-framerate', String(fps),
      '-i', path.join(FRAME_DIR, 'frame_%05d.jpg'),
      '-i', WAV_PATH,
      '-c:v', 'libx264',
      '-pix_fmt', 'yuv420p',
      '-crf', '22',
      '-c:a', 'aac',
      '-b:a', '128k',
      '-shortest',
      '-movflags', '+faststart',
      OUT_MP4,
    ],
    { stdio: 'inherit' }
  );

  const mb = (fs.statSync(OUT_MP4).size / 1024 / 1024).toFixed(2);
  console.log(`DONE: ${OUT_MP4} (${mb} MB)`);
}

run()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => {
    try {
      server.kill();
    } catch {}
    fs.rmSync(FRAME_DIR, { recursive: true, force: true });
  });
