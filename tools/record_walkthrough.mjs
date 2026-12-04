import { chromium } from '@playwright/test';
import { spawn, execFileSync } from 'child_process';
import fs from 'fs';
import path from 'path';

const ROOT = process.cwd();
const AUDIO_DIR = path.join(ROOT, 'public', 'audio');
const FRAME_DIR = path.join(ROOT, 'tests', 'e2e', 'video_frames');
const WAV_PATH = path.join(FRAME_DIR, 'walkthrough_audio.wav');
const OUT_MP4 = path.join(ROOT, 'THE_NEW_WORLD_MART_QA_Walkthrough.mp4');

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

/**
 * Mixes ALL 20 genuine GPT Astra V3.1 + V3.2 .ogg audio files (rain, store hum, thunder crack,
 * Mr. Vale phone voices, anomaly whispers, warehouse breathing, dual-layer Boss voices, scanner,
 * bag, drawer, Red Bell, shutter, radio, footsteps, drone & jumpscare sting) into a sample-accurate
 * 44.1kHz stereo WAV synced 1:1 with the recorded V3.2 gameplay cues.
 */
function buildRealAstraOggMixWav(totalSec, cues, outPath) {
  const sr = 44100;
  const totalSamples = Math.max(sr, Math.ceil(totalSec * sr));
  const left = new Float32Array(totalSamples);
  const right = new Float32Array(totalSamples);

  const bank = {
    rain: decodeOggStereo44k('amb_rain_storm_glass_loop.ogg'),
    hum: decodeOggStereo44k('amb_store_fluorescent_fridge_loop.ogg'),
    thunder: decodeOggStereo44k('sfx_thunder_lightning_crack.ogg'),
    door: decodeOggStereo44k('sfx_door_chime_enter.ogg'),
    beep: decodeOggStereo44k('sfx_barcode_beep_crisp.ogg'),
    bag: decodeOggStereo44k('sfx_plastic_bag_rustle.ogg'),
    drawer: decodeOggStereo44k('sfx_cash_drawer_open.ogg'),
    reject: decodeOggStereo44k('sfx_reject_bell_clang.ogg'),
    shutter: decodeOggStereo44k('sfx_shutter_slam_metal.ogg'),
    radio: decodeOggStereo44k('sfx_radio_cursed_static.ogg'),
    steps: decodeOggStereo44k('sfx_wet_footsteps_slow.ogg'),
    sting: decodeOggStereo44k('sfx_anomaly_jumpscare_sting.ogg'),
    drone: decodeOggStereo44k('sfx_03am_blackout_drone.ogg'),
    valeIntro: decodeOggStereo44k('vo_vale_phone_intro.ogg'),
    valeWarn: decodeOggStereo44k('vo_vale_phone_warning.ogg'),
    whisper1: decodeOggStereo44k('vo_anomaly_whisper_1.ogg'),
    whisper2: decodeOggStereo44k('vo_anomaly_whisper_2.ogg'),
    boss1: decodeOggStereo44k('vo_boss_double_layer_1.ogg'),
    boss2: decodeOggStereo44k('vo_boss_double_layer_2.ogg'),
    whBreath: decodeOggStereo44k('vo_warehouse_breathing.ogg'),
  };

  for (let i = 0; i < totalSamples; i++) {
    const ri = i % bank.rain.frames;
    const hi = i % bank.hum.frames;
    left[i] += bank.rain.l[ri] * 0.40 + bank.hum.l[hi] * 0.32;
    right[i] += bank.rain.r[ri] * 0.40 + bank.hum.r[hi] * 0.32;
  }

  const stampClip = (clip, startSec, gain = 0.85, maxDurSec = null, pan = 0) => {
    const i0 = Math.max(0, Math.floor(startSec * sr));
    const limit = maxDurSec ? Math.min(clip.frames, Math.floor(maxDurSec * sr)) : clip.frames;
    const fadeOut = Math.min(Math.floor(0.04 * sr), Math.floor(limit * 0.2));
    const gL = gain * (pan <= 0 ? 1 : 1 - pan * 0.45);
    const gR = gain * (pan >= 0 ? 1 : 1 + pan * 0.45);
    for (let k = 0; k < limit && i0 + k < totalSamples; k++) {
      let env = 1.0;
      if (maxDurSec && k > limit - fadeOut && fadeOut > 0) {
        env = (limit - k) / fadeOut;
      }
      left[i0 + k] += clip.l[k] * gL * env;
      right[i0 + k] += clip.r[k] * gR * env;
    }
  };

  const addSoftClick = (startSec) => {
    const i0 = Math.max(0, Math.floor(startSec * sr));
    const n = Math.floor(0.025 * sr);
    for (let k = 0; k < n && i0 + k < totalSamples; k++) {
      const s = Math.sin((2 * Math.PI * 580 * k) / sr) * Math.exp((-6 * k) / n) * 0.08;
      left[i0 + k] += s;
      right[i0 + k] += s;
    }
  };

  for (const cue of cues) {
    const t = cue.t;
    switch (cue.type) {
      case 'ui_click':
        addSoftClick(t);
        break;
      case 'door_chime':
        stampClip(bank.door, t, 0.85, null, -0.1);
        break;
      case 'lightning_crack':
        stampClip(bank.thunder, t, 0.92, null, 0.08);
        break;
      case 'vo_vale_intro':
        stampClip(bank.valeIntro, t, 0.88, null, -0.18);
        break;
      case 'vo_vale_warn':
        stampClip(bank.valeWarn, t, 0.88, null, -0.18);
        break;
      case 'vo_whisper_1':
        stampClip(bank.whisper1, t, 0.86, null, 0.12);
        break;
      case 'vo_whisper_2':
        stampClip(bank.whisper2, t, 0.86, null, -0.12);
        break;
      case 'vo_warehouse':
        stampClip(bank.whBreath, t, 0.88, null, -0.15);
        break;
      case 'vo_boss_1':
        stampClip(bank.boss1, t, 0.92, null, 0);
        break;
      case 'vo_boss_2':
        stampClip(bank.boss2, t, 0.92, null, 0);
        break;
      case 'footsteps':
        stampClip(bank.steps, t, 0.76, 2.2, 0);
        break;
      case 'radio_static':
        stampClip(bank.radio, t, 0.52, 2.6, -0.25);
        break;
      case 'scan_and_bag':
        stampClip(bank.beep, t, 0.88, null, 0.05);
        stampClip(bank.bag, t + 0.14, 0.82, 0.9, 0.2);
        break;
      case 'cash_register':
        stampClip(bank.drawer, t, 0.9, null, -0.1);
        break;
      case 'reject_bell':
        stampClip(bank.reject, t, 0.95, null, 0.18);
        break;
      case 'shutter_slam':
        stampClip(bank.shutter, t, 0.92, null, 0);
        break;
      case 'scare_sting':
        stampClip(bank.sting, t, 0.92, null, 0);
        break;
      case 'blackout_drone':
        stampClip(bank.drone, t, 0.88, null, 0);
        break;
    }
  }

  const fadeIn = Math.floor(0.35 * sr);
  const fadeOut = Math.floor(0.6 * sr);
  const pcm = Buffer.alloc(44 + totalSamples * 4);

  pcm.write('RIFF', 0);
  pcm.writeUInt32LE(36 + totalSamples * 4, 4);
  pcm.write('WAVE', 8);
  pcm.write('fmt ', 12);
  pcm.writeUInt32LE(16, 16);
  pcm.writeUInt16LE(1, 20);
  pcm.writeUInt16LE(2, 22);
  pcm.writeUInt32LE(sr, 24);
  pcm.writeUInt32LE(sr * 4, 28);
  pcm.writeUInt16LE(4, 32);
  pcm.writeUInt16LE(16, 34);
  pcm.write('data', 36);
  pcm.writeUInt32LE(totalSamples * 4, 40);

  for (let i = 0; i < totalSamples; i++) {
    let env = 1.0;
    if (i < fadeIn) env = i / fadeIn;
    else if (i > totalSamples - fadeOut) env = (totalSamples - i) / fadeOut;

    const l = Math.tanh(left[i] * env * 1.08);
    const r = Math.tanh(right[i] * env * 1.08);
    pcm.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(l * 32767))), 44 + i * 4);
    pcm.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(r * 32767))), 44 + i * 4 + 2);
  }

  fs.writeFileSync(outPath, pcm);
}

async function main() {
  const frames = [];
  const cues = [];
  let frameIdx = 0;
  let recStartMs = 0;

  const cue = (type) => {
    if (recStartMs > 0) {
      cues.push({ type, t: Math.max(0, (Date.now() - recStartMs) / 1000) });
    }
  };

  try {
    await waitForServer('http://127.0.0.1:4173');
    const browser = await chromium.launch({
      channel: 'chrome',
      headless: true,
      args: ['--use-gl=angle', '--use-angle=d3d11', '--ignore-gpu-blocklist'],
    });

    const context = await browser.newContext({
      viewport: { width: 1280, height: 720 },
    });
    const page = await context.newPage();
    const cdp = await context.newCDPSession(page);

    await page.goto('http://127.0.0.1:4173');
    await page.waitForTimeout(1000);

    cdp.on('Page.screencastFrame', async (evt) => {
      const now = Date.now();
      if (recStartMs === 0) recStartMs = now;
      const fname = `frame_${String(frameIdx++).padStart(5, '0')}.jpg`;
      fs.writeFileSync(path.join(FRAME_DIR, fname), Buffer.from(evt.data, 'base64'));
      frames.push({ file: fname, timeMs: now });
      try {
        await cdp.send('Page.screencastFrameAck', { sessionId: evt.sessionId });
      } catch {}
    });

    await cdp.send('Page.startScreencast', {
      format: 'jpeg',
      quality: 88,
      maxWidth: 1280,
      maxHeight: 720,
      everyNthFrame: 1,
    });
    recStartMs = Date.now();

    const hold = (ms) => page.waitForTimeout(ms);

    async function smoothDragLook(dx, dy, steps = 18) {
      await page.mouse.move(320, 240);
      await page.mouse.down();
      await page.mouse.move(320 + dx, 240 + dy, { steps });
      await page.mouse.up();
    }

    // 1. Title Screen & 4-Language Live Switch
    await hold(1600);
    for (const lang of ['id', 'vi', 'zh', 'en']) {
      cue('ui_click');
      await page.locator(`#title-lang-bar [data-lang="${lang}"]`).click();
      await hold(750);
    }

    // 2. Opening -> Clock In (Mr. Vale Intro Voice!) -> Live 3D CRT, Cashier Hands & Astra Posters
    cue('door_chime');
    await page.locator('#btn-play').click();
    await hold(2100);
    cue('ui_click');
    cue('vo_vale_intro');
    await page.locator('#btn-begin-shift').click();
    await hold(2500);

    cue('footsteps');
    cue('radio_static');
    await page.evaluate(() => window.__GAME_DEBUG__.teleport(-5.6, 6.9, 0.42));
    await hold(2200);
    await smoothDragLook(140, 0, 18);
    await hold(1300);

    // 3. High-Contrast Store Tour, Soft Volumetric Streetlamps + Lightning Flash & Warehouse Breathing!
    cue('footsteps');
    await page.evaluate(() => window.__GAME_DEBUG__.teleport(-0.2, 4.3, 0));
    await hold(1900);
    await smoothDragLook(130, 0, 18);
    await hold(1300);

    // Soft Volumetric Streetlamp Glow + Lightning Flash revealing Watcher Silhouette!
    cue('footsteps');
    await page.evaluate(() => window.__GAME_DEBUG__.teleport(0.0, 9.2, Math.PI));
    await hold(1400);
    cue('lightning_crack');
    await page.evaluate(() => window.__GAME_DEBUG__.triggerLightning());
    await hold(2200);

    // Dim High-Contrast Warehouse Doorway + Spatial Breathing!
    cue('footsteps');
    cue('vo_warehouse');
    await page.evaluate(() => window.__GAME_DEBUG__.teleport(-2.6, -3.5, 0));
    await hold(2400);

    // 4. Clean 384x216 Night Vision CCTV
    await page.evaluate(() => window.__GAME_DEBUG__.teleport(-4.4, 6.95, 0));
    await hold(500);
    cue('ui_click');
    await page.locator('#btn-hud-cctv').click();
    await hold(900);
    await page.locator('[data-cam="1"]').click();
    await hold(800);
    cue('ui_click');
    await page.locator('#btn-cctv-nv').click();
    await hold(1600);
    await page.locator('#btn-close-cctv').click();
    await hold(500);

    // 5. Photorealistic Human Shopper (Mr. Wattan) -> 3D Cashier Hands Pick Up, Laser Scan & Bag!
    cue('door_chime');
    cue('footsteps');
    await page.evaluate(() => {
      window.__GAME_DEBUG__.completePracticeScan();
      window.__GAME_DEBUG__.spawnQueueIndex(0);
      window.__GAME_DEBUG__.teleport(-1.9, 3.2, -2.72);
    });
    await hold(2600);

    await page.evaluate(() => {
      window.__GAME_DEBUG__.fastArriveCounter();
      window.__GAME_DEBUG__.teleport(-4.32, 6.92, 0);
    });
    await hold(1600);

    // Show 3D Cashier Hand physically gripping Milk Bread, then sweeping across red laser scanner!
    await page.evaluate(() => window.__GAME_DEBUG__.pickUpItem('item_bread'));
    await hold(1400);
    cue('scan_and_bag');
    await page.evaluate(() => window.__GAME_DEBUG__.serveCurrentHumanCleanly());
    cue('cash_register');
    await hold(2000);

    // 6. Uncanny Anomaly #1: Hooded Student (Whisper 1 + Aisle 2 Tube Flicker + NV Vanish!) -> Hand Bell Slam!
    cue('door_chime');
    cue('vo_whisper_1');
    await page.evaluate(() => {
      window.__GAME_DEBUG__.spawnQueueIndex(1);
      window.__GAME_DEBUG__.fastArriveCounter();
      window.__GAME_DEBUG__.teleport(-4.35, 6.92, 0);
    });
    await hold(2400);

    await page.evaluate(() => window.__GAME_DEBUG__.teleport(-5.55, 6.9, 0.32));
    await hold(1900);
    await page.evaluate(() => window.__GAME_DEBUG__.teleport(-4.35, 6.92, 0));
    await hold(500);

    cue('reject_bell');
    await page.locator('#btn-reject-anomaly').click();
    await hold(1800);

    // 7. Uncanny Anomaly #2: Raincoat Shopper (Whisper 2 + Mr. Vale Warning + Wet Leaf Money) -> Bell Slam!
    cue('door_chime');
    cue('vo_whisper_2');
    cue('vo_vale_warn');
    await page.evaluate(() => {
      window.__GAME_DEBUG__.spawnQueueIndex(3);
      window.__GAME_DEBUG__.fastArriveCounter();
      window.__GAME_DEBUG__.teleport(-4.38, 6.85, 0);
    });
    await hold(3000);
    cue('reject_bell');
    await page.locator('#btn-reject-anomaly').click();
    await hold(1800);

    // 8. 03:00 AM Blackout Drone + Monster Lunge + Two-Handed Rolling Shutter Pull + Hide
    cue('blackout_drone');
    cue('scare_sting');
    await page.evaluate(() => {
      window.__GAME_DEBUG__.teleport(-4.4, 6.95, 0);
      window.__GAME_DEBUG__.triggerRule('R04');
    });
    await hold(1900);

    cue('shutter_slam');
    await page.locator('#btn-toggle-shutter').click();
    await hold(1600);
    cue('shutter_slam');
    await page.locator('#btn-toggle-shutter').click();
    await hold(600);

    cue('footsteps');
    await page.locator('#btn-toggle-hide').click();
    await hold(2200);
    await page.locator('#btn-toggle-hide').click();
    await page.evaluate(() => window.__GAME_DEBUG__.recoverRule('R04'));
    await hold(700);

    // 9. Boss Lockdown (Dual-Layer Boss Voice 1 & 2!) & 10/10 Astra Endings Gallery
    cue('blackout_drone');
    cue('vo_boss_1');
    await page.evaluate(() => {
      window.__GAME_DEBUG__.jumpToChapter('boss_lockdown');
      window.__GAME_DEBUG__.teleport(0, 2.5, Math.PI);
    });
    await hold(2200);
    cue('lightning_crack');
    cue('vo_boss_2');
    await page.evaluate(() => window.__GAME_DEBUG__.triggerLightning());
    await hold(1800);

    for (const code of ['E03', 'E02', 'E04', 'E05', 'E06', 'E07', 'E08', 'E09', 'E01', 'E10']) {
      await page.evaluate((c) => window.__GAME_DEBUG__.triggerV2Ending(c), code);
      if (code === 'E03' || code === 'E09' || code === 'E10') {
        cue('door_chime');
        await hold(2200);
      } else {
        await hold(50);
      }
    }

    cue('ui_click');
    await page.locator('#btn-end-title').click();
    await hold(800);
    cue('ui_click');
    await page.locator('#btn-endings-gallery').click();
    await hold(3400);

    const totalSec = (Date.now() - recStartMs) / 1000;
    await cdp.send('Page.stopScreencast');
    await context.close();
    await browser.close();

    const concatPath = path.join(FRAME_DIR, 'frames.txt');
    const lines = [];
    for (let i = 0; i < frames.length; i++) {
      const f = frames[i];
      const nextMs = i + 1 < frames.length ? frames[i + 1].timeMs : f.timeMs + 400;
      const dur = Math.max(0.033, Math.min(4.0, (nextMs - f.timeMs) / 1000));
      lines.push(`file '${f.file}'`);
      lines.push(`duration ${dur.toFixed(4)}`);
    }
    if (frames.length > 0) {
      lines.push(`file '${frames[frames.length - 1].file}'`);
    }
    fs.writeFileSync(concatPath, lines.join('\n'), 'utf-8');

    console.log(`Mixing ALL 20 genuine Astra V3.2 .ogg files (${totalSec.toFixed(1)}s, ${cues.length} cues)...`);
    buildRealAstraOggMixWav(totalSec + 0.5, cues, WAV_PATH);

    console.log(`Encoding 720p H.264 + 160kbps Stereo AAC MP4 (${frames.length} frames)...`);
    execFileSync(
      'ffmpeg',
      [
        '-y',
        '-f',
        'concat',
        '-safe',
        '0',
        '-i',
        concatPath,
        '-i',
        WAV_PATH,
        '-vf',
        'fps=24,format=yuv420p',
        '-c:v',
        'libx264',
        '-crf',
        '21',
        '-c:a',
        'aac',
        '-b:a',
        '160k',
        '-ac',
        '2',
        '-shortest',
        '-movflags',
        '+faststart',
        OUT_MP4,
      ],
      { stdio: 'inherit' }
    );

    fs.rmSync(FRAME_DIR, { recursive: true, force: true });
    console.log('SAVED_V3_2_MASTERPIECE_MP4:', OUT_MP4);
  } finally {
    server.kill();
  }
}

main().catch((err) => {
  console.error(err);
  server.kill();
  process.exit(1);
});
