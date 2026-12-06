import { chromium } from '@playwright/test';
import { execFileSync } from 'child_process';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST_DIR = path.join(ROOT, 'dist');
const AUDIO_DIR = path.join(ROOT, 'public', 'audio');
const OUT_DIR = path.join(ROOT, 'scripts', 'qa', 'out');
const FRAME_DIR = path.join(OUT_DIR, '_v5_showcase_frames');
const WAV_PATH = path.join(FRAME_DIR, 'v5_showcase_audio.wav');
const OUT_MP4 = path.join(OUT_DIR, 'PENGUIN_MART_V5_Showcase_Jumpscare.mp4');
const FILMSTRIP_PNG = path.join(OUT_DIR, 'v5_showcase_filmstrip_3x3.png');

fs.mkdirSync(OUT_DIR, { recursive: true });
fs.rmSync(FRAME_DIR, { recursive: true, force: true });
fs.mkdirSync(FRAME_DIR, { recursive: true });

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.glb': 'model/gltf-binary',
  '.ogg': 'audio/ogg',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.webmanifest': 'application/manifest+json',
};

function startDistServer() {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      const cleanUrl = (req.url || '/').split('?')[0];
      const rel = cleanUrl === '/' ? 'index.html' : cleanUrl.replace(/^\/+/, '');
      const fp = path.join(DIST_DIR, rel);
      if (!fp.startsWith(DIST_DIR) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) {
        res.writeHead(404);
        res.end('Not Found');
        return;
      }
      const ext = path.extname(fp).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      fs.createReadStream(fp).pipe(res);
    });
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      resolve({ srv, url: `http://127.0.0.1:${addr.port}/` });
    });
  });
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

function buildV5StereoMixWav(totalSec, cues, deadAirWindows, outPath) {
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
    stepTile: decodeOggStereo44k('sfx_footstep_tile_crisp.ogg'),
    stepHeavy: decodeOggStereo44k('sfx_footstep_entity_heavy.ogg'),
    powerDown: decodeOggStereo44k('sfx_blackout_power_down.ogg'),
    powerUp: decodeOggStereo44k('sfx_breaker_clunk_power_up.ogg'),
    glassSlam: decodeOggStereo44k('sfx_glass_slam_window.ogg'),
    kickSlap: decodeOggStereo44k('sfx_kick_out_angry_slap.ogg'),
    riser: decodeOggStereo44k('sfx_pre_scare_riser.ogg'),
    jsSub: decodeOggStereo44k('sfx_jumpscare_impact_sub.ogg'),
    jsSting: decodeOggStereo44k('sfx_anomaly_jumpscare_sting.ogg'),
    jsShriek: decodeOggStereo44k('sfx_jumpscare_shriek_layer.ogg'),
    jsTinnitus: decodeOggStereo44k('sfx_jumpscare_tinnitus_ring.ogg'),
    heartbeat: decodeOggStereo44k('sfx_heartbeat_fast_loop.ogg'),
    voIdIntro: decodeOggStereo44k('vo_id_intro_narrator.ogg'),
    voIdBrief: decodeOggStereo44k('vo_id_phone_briefing.ogg'),
    voHumanM: decodeOggStereo44k('vo_cust_human_greet_m.ogg'),
    voAnomLure: decodeOggStereo44k('vo_cust_anomaly_lure_1.ogg'),
    voAnomHiss: decodeOggStereo44k('vo_cust_anomaly_hiss_kick.ogg'),
    voScreamFem: decodeOggStereo44k('vo_cust_monster_scream_fem.ogg'),
    voScreamTall: decodeOggStereo44k('vo_cust_monster_scream_tall.ogg'),
  };

  for (let i = 0; i < totalSamples; i++) {
    const t = i / sr;
    let bedMult = 1.0;
    for (const w of deadAirWindows) {
      if (t >= w.start && t <= w.end) {
        bedMult = 0.005;
        break;
      }
    }
    const bi = i % bank.bgm.frames;
    const ri = i % bank.rain.frames;
    const hi = i % bank.hum.frames;
    left[i] += (bank.bgm.l[bi] * 0.22 + bank.rain.l[ri] * 0.24 + bank.hum.l[hi] * 0.16) * bedMult;
    right[i] += (bank.bgm.r[bi] * 0.22 + bank.rain.r[ri] * 0.24 + bank.hum.r[hi] * 0.16) * bedMult;
  }

  for (const c of cues) {
    const clip = bank[c.key];
    if (!clip) continue;
    const i0 = Math.max(0, Math.floor(c.t * sr));
    const limit = c.maxDur ? Math.min(clip.frames, Math.floor(c.maxDur * sr)) : clip.frames;
    const gL = (c.gain ?? 0.85) * (c.pan !== undefined && c.pan > 0 ? 1 - c.pan * 0.5 : 1);
    const gR = (c.gain ?? 0.85) * (c.pan !== undefined && c.pan < 0 ? 1 + c.pan * 0.5 : 1);
    for (let k = 0; k < limit && i0 + k < totalSamples; k++) {
      left[i0 + k] += clip.l[k] * gL;
      right[i0 + k] += clip.r[k] * gR;
    }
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

async function main() {
  const { srv, url } = await startDistServer();
  try {
    const browser = await chromium.launch({
      channel: 'msedge',
      headless: true,
      args: ['--use-gl=angle', '--use-angle=d3d11', '--enable-webgl'],
    });
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    const fps = 20;
    let frameIdx = 0;
    const cues = [];
    const deadAirWindows = [];
    const curSec = () => frameIdx / fps;

    async function captureFrames(count, stepMs = 45) {
      for (let i = 0; i < count; i++) {
        const fName = path.join(FRAME_DIR, `frame_${String(frameIdx++).padStart(5, '0')}.jpg`);
        await page.screenshot({ path: fName, type: 'jpeg', quality: 90 });
        if (stepMs > 0) await page.waitForTimeout(stepMs);
      }
    }

    console.log('[V5 Showcase] 1. Title Screen + Shift 1-5/OT Selector + ID Locale...');
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#title-screen', { timeout: 15000 });
    await page.waitForTimeout(700);
    await captureFrames(24, 35);

    // Switch to Bahasa Indonesia & Shift 3 to showcase Kopdes Indonesian VO + V5 features
    await page.evaluate(() => {
      window.__GAME_DEBUG__.setLocale('id');
      window.__GAME_DEBUG__.selectShift(3);
    });
    await page.waitForTimeout(250);
    await captureFrames(22, 35);

    console.log('[V5 Showcase] 2. In-Engine 3D Handover + Indonesian Intro VO...');
    cues.push({ t: curSec(), key: 'voIdIntro', gain: 0.95, maxDur: 5.5 });
    await page.locator('#btn-play').click();
    await page.waitForTimeout(350);
    await captureFrames(55, 75);
    if (await page.locator('#btn-begin-shift').isVisible()) {
      await page.locator('#btn-begin-shift').click();
    }
    await page.waitForTimeout(600);

    console.log('[V5 Showcase] 3. Counter POV + Non-Blocking Bread & UV + Close-Up [Q] Zoom...');
    cues.push({ t: curSec(), key: 'voIdBrief', gain: 0.88, maxDur: 4.8 });
    cues.push({ t: curSec() + 0.6, key: 'door', gain: 0.75 });
    await page.evaluate(() => {
      window.__GAME_DEBUG__.spawnQueueIndex(0);
      window.__GAME_DEBUG__.fastArriveCounter();
      window.__GAME_DEBUG__.teleport(-5.0, 1.65, Math.PI);
    });
    await page.waitForTimeout(350);
    cues.push({ t: curSec(), key: 'voHumanM', gain: 0.92 });
    await captureFrames(24, 40);

    // Hold Milk Bread + UV Penlight (proving POS LCD stays 100% readable) + Close-Up [Q] Zoom!
    await page.evaluate(() => {
      window.__GAME_DEBUG__.pickUpItem('item_bread');
      window.__GAME_DEBUG__.toggleUvLight();
    });
    cues.push({ t: curSec(), key: 'beep', gain: 0.75 });
    await captureFrames(20, 40);

    await page.evaluate(() => window.__GAME_DEBUG__.setInspecting(true));
    await captureFrames(22, 40);
    await page.evaluate(() => {
      window.__GAME_DEBUG__.setInspecting(false);
      window.__GAME_DEBUG__.toggleUvLight();
      window.__GAME_DEBUG__.serveCurrentHumanCleanly();
    });
    cues.push({ t: curSec(), key: 'drawer', gain: 0.75 });
    cues.push({ t: curSec() + 0.3, key: 'bag', gain: 0.72 });
    await captureFrames(18, 40);

    console.log('[V5 Showcase] 4. Blood-Leaf & Wet Clump Anomaly + [Q] Inspect + [R] Escalated Kick Out + Window Slam...');
    await page.evaluate(() => {
      window.__GAME_DEBUG__.spawnQueueIndex(3);
      window.__GAME_DEBUG__.fastArriveCounter();
      window.__GAME_DEBUG__.triggerClockEvent('03:00_bait_switch');
      window.__GAME_DEBUG__.toggleUvLight();
    });
    cues.push({ t: curSec(), key: 'voAnomLure', gain: 0.92 });
    await page.evaluate(() => window.__GAME_DEBUG__.setInspecting(true));
    await captureFrames(28, 42);
    await page.evaluate(() => window.__GAME_DEBUG__.setInspecting(false));

    cues.push({ t: curSec(), key: 'kickSlap', gain: 0.9 });
    cues.push({ t: curSec() + 0.15, key: 'voAnomHiss', gain: 0.95 });
    await page.locator('#btn-polite-refusal').click();
    await captureFrames(30, 42);

    console.log('[V5 Showcase] 5. 02:00 AM Mid-Shift Blackout + Guard Flashlight + 02:30 Window Slam...');
    cues.push({ t: curSec(), key: 'powerDown', gain: 0.95 });
    cues.push({ t: curSec() + 0.9, key: 'heartbeat', gain: 0.65, maxDur: 3.5 });
    await page.evaluate(() => {
      window.__GAME_DEBUG__.triggerClockEvent('02:00_blackout');
      window.__GAME_DEBUG__.triggerClockEvent('02:30_window_slam');
    });
    cues.push({ t: curSec() + 0.4, key: 'glassSlam', gain: 0.92, pan: 0.25 });
    await captureFrames(34, 42);

    // Restore power cleanly so the True Jumpscare is crystal-clear in full contrast!
    cues.push({ t: curSec(), key: 'powerUp', gain: 0.88 });
    await page.evaluate(() => {
      window.__GAME_DEBUG__.teleport(-5.0, 1.65, Math.PI);
    });
    await captureFrames(12, 35);

    console.log('[V5 Showcase] 6. TRUE 5-STAGE FACE-LOCK JUMPSCARE (Dead Air -> Snap & Lunge -> Peak Strike -> Blackout + Tinnitus)...');
    const jsStart = curSec();
    deadAirWindows.push({ start: jsStart, end: jsStart + 2.8 });
    cues.push({ t: jsStart, key: 'riser', gain: 0.72, maxDur: 0.35 });
    cues.push({ t: jsStart + 0.48, key: 'jsSub', gain: 1.15 });
    cues.push({ t: jsStart + 0.48, key: 'jsSting', gain: 0.95 });
    cues.push({ t: jsStart + 0.50, key: 'jsShriek', gain: 0.95 });
    cues.push({ t: jsStart + 0.52, key: 'voScreamFem', gain: 1.05 });
    cues.push({ t: jsStart + 1.25, key: 'jsTinnitus', gain: 0.82 });

    await page.evaluate(() => {
      window.__GAME_DEBUG__.triggerJumpscare('red_guest', 'showcase_true_jumpscare', 'E17');
    });
    // Capture every stage at high temporal fidelity (~35ms steps across 3.0s = ~65 frames)
    await captureFrames(66, 38);

    console.log('[V5 Showcase] 7. E17 Atlas Ending Card & Full 25/25 Endings Gallery...');
    await captureFrames(26, 40);

    await page.evaluate(() => {
      const codes = [
        'E01','E02','E03','E04','E05','E06','E07','E08','E09','E10',
        'E11','E12','E13','E14','E15','E16','E17','E18','E19','E20',
        'E21','E22','E23','E24','E25',
      ];
      for (const c of codes) window.__GAME_DEBUG__.triggerV2Ending(c);
    });
    await page.locator('#btn-end-title').click();
    await page.locator('#btn-endings-gallery').click();
    await page.waitForTimeout(300);
    await captureFrames(24, 38);

    // Scroll gallery down to showcase E11-E25 Atlas A & B cards!
    await page.evaluate(() => {
      const grid = document.querySelector('#gallery-modal .gallery-grid') || document.querySelector('#gallery-modal');
      if (grid) grid.scrollTop = 620;
    });
    await page.waitForTimeout(200);
    await captureFrames(28, 38);

    await browser.close();

    const totalSec = frameIdx / fps;
    console.log(`[V5 Showcase] Mixing stereo WAV (${totalSec.toFixed(1)}s, ${frameIdx} frames)...`);
    buildV5StereoMixWav(totalSec, cues, deadAirWindows, WAV_PATH);

    console.log('[V5 Showcase] Encoding 720p H.264 + AAC MP4...');
    execFileSync(
      'ffmpeg',
      [
        '-y',
        '-framerate', String(fps),
        '-i', path.join(FRAME_DIR, 'frame_%05d.jpg'),
        '-i', WAV_PATH,
        '-c:v', 'libx264',
        '-pix_fmt', 'yuv420p',
        '-crf', '21',
        '-c:a', 'aac',
        '-b:a', '128k',
        '-shortest',
        '-movflags', '+faststart',
        OUT_MP4,
      ],
      { stdio: 'inherit' }
    );

    // Extract 3x3 contact sheet filmstrip across the video for independent eyes-on verification!
    const step = Math.max(1, Math.floor(totalSec / 9));
    execFileSync(
      'ffmpeg',
      [
        '-y',
        '-i', OUT_MP4,
        '-vf', `fps=1/${step},scale=426:240,tile=3x3`,
        '-frames:v', '1',
        FILMSTRIP_PNG,
      ],
      { stdio: 'inherit' }
    );

    const mb = (fs.statSync(OUT_MP4).size / (1024 * 1024)).toFixed(2);
    console.log(`SUCCESS: ${OUT_MP4} (${mb} MB) | Filmstrip: ${FILMSTRIP_PNG}`);
  } finally {
    srv.close();
    fs.rmSync(FRAME_DIR, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
