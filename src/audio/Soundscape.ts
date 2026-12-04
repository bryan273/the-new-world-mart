import { settingsStore, GameSettings } from '../core/Settings';
import { getLocale } from '../i18n';

type SampleKey =
  | 'rain_loop'
  | 'store_hum_loop'
  | 'bgm_penguin_mart'
  | 'thunder_distant'
  | 'door_chime'
  | 'scanner_beep'
  | 'scanner_error'
  | 'service_bell'
  | 'reject_bell'
  | 'bag_rustle'
  | 'shutter_slam'
  | 'radio_static'
  | 'register_drawer'
  | 'receipt_printer'
  | 'phone_ring'
  | 'switch_click'
  | 'footstep_tile'
  | 'footstep_heavy'
  | 'knock_glass'
  | 'scare_sting'
  | 'blackout_drone'
  | 'vo_vale_intro'
  | 'vo_vale_warning'
  | 'vo_anomaly_1'
  | 'vo_anomaly_2'
  | 'vo_boss_1'
  | 'vo_boss_2'
  | 'vo_warehouse_breath'
  | 'vo_zh_intro_narrator'
  | 'vo_zh_phone_briefing'
  | 'vo_zh_phone_2am_trap'
  | 'vo_zh_pa_3am_warning'
  | 'vo_zh_polite_excuse'
  | 'vo_en_intro_narrator'
  | 'vo_en_phone_briefing'
  | 'vo_en_phone_2am_trap'
  | 'vo_en_pa_3am_warning'
  | 'vo_en_polite_excuse';

export type LocalizedVoLine =
  | 'intro_narrator'
  | 'phone_briefing'
  | 'phone_2am_trap'
  | 'pa_3am_warning'
  | 'polite_excuse';

const ALL_SAMPLE_KEYS: readonly SampleKey[] = [
  'rain_loop',
  'store_hum_loop',
  'bgm_penguin_mart',
  'thunder_distant',
  'door_chime',
  'scanner_beep',
  'scanner_error',
  'service_bell',
  'reject_bell',
  'bag_rustle',
  'shutter_slam',
  'radio_static',
  'register_drawer',
  'receipt_printer',
  'phone_ring',
  'switch_click',
  'footstep_tile',
  'footstep_heavy',
  'knock_glass',
  'scare_sting',
  'blackout_drone',
  'vo_vale_intro',
  'vo_vale_warning',
  'vo_anomaly_1',
  'vo_anomaly_2',
  'vo_boss_1',
  'vo_boss_2',
  'vo_warehouse_breath',
  'vo_zh_intro_narrator',
  'vo_zh_phone_briefing',
  'vo_zh_phone_2am_trap',
  'vo_zh_pa_3am_warning',
  'vo_zh_polite_excuse',
  'vo_en_intro_narrator',
  'vo_en_phone_briefing',
  'vo_en_phone_2am_trap',
  'vo_en_pa_3am_warning',
  'vo_en_polite_excuse',
];

const KNOWN_SAMPLE_KEY_SET = new Set<string>(ALL_SAMPLE_KEYS);

export class Soundscape {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private ambienceGain: GainNode | null = null;
  private ambienceFilter: BiquadFilterNode | null = null;
  private sfxGain: GainNode | null = null;
  private voiceGain: GainNode | null = null;
  private started = false;

  // External .ogg sample bank loaded silently via ./audio/manifest.json
  private sampleBank = new Map<SampleKey, AudioBuffer>();
  private rawByteCache = new Map<string, Promise<ArrayBuffer | null>>();
  private manifestPromise: Promise<Array<{ key: SampleKey; file: string }>> | null = null;
  private manifestDecoded = false;
  private rainSampleActive = false;
  private storeHumSampleActive = false;
  private bgmSampleActive = false;
  private bgmSource: AudioBufferSourceNode | null = null;
  private bgmGain: GainNode | null = null;
  private activeLocalizedVo: AudioBufferSourceNode | null = null;
  private pendingLocalizedVo: { key: SampleKey; gainVal: number } | null = null;

  // Shared pre-generated procedural noise buffers (zero per-hit allocation)
  private whiteNoiseBuf: AudioBuffer | null = null;
  private pinkNoiseBuf: AudioBuffer | null = null;
  private brownNoiseBuf: AudioBuffer | null = null;

  // Ambient & continuous nodes
  private proceduralRainMaster: GainNode | null = null;
  private humGain: GainNode | null = null;
  private fridgeGain: GainNode | null = null;
  private thunderTimer: number | null = null;

  private microwaveCleanup: (() => void) | null = null;
  private radioCleanup: (() => void) | null = null;

  constructor() {
    settingsStore.subscribe((s) => this.applyVolumes(s));
    this.prefetchSampleBytes();
  }

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();

      this.masterGain = this.ctx.createGain();
      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -12;
      this.compressor.knee.value = 6;
      this.compressor.ratio.value = 8;
      this.compressor.attack.value = 0.004;
      this.compressor.release.value = 0.14;

      this.ambienceGain = this.ctx.createGain();
      this.ambienceFilter = this.ctx.createBiquadFilter();
      this.ambienceFilter.type = 'lowpass';
      this.ambienceFilter.frequency.value = 18000;
      this.ambienceFilter.Q.value = 0.7;
      this.sfxGain = this.ctx.createGain();
      this.voiceGain = this.ctx.createGain();

      this.ambienceGain.connect(this.ambienceFilter);
      this.ambienceFilter.connect(this.masterGain);
      this.sfxGain.connect(this.masterGain);
      this.voiceGain.connect(this.masterGain);
      this.masterGain.connect(this.compressor);
      this.compressor.connect(this.ctx.destination);

      this.initNoiseBuffers();
      this.applyVolumes(settingsStore.get());
      this.startAmbienceLoops();
      this.loadSampleBankOnce();
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    this.started = true;
  }

  private initNoiseBuffers(): void {
    if (!this.ctx) return;
    const sr = this.ctx.sampleRate;

    // 1. Crisp 2-second white noise buffer for transient foley grains
    const whiteLen = sr * 2;
    this.whiteNoiseBuf = this.ctx.createBuffer(1, whiteLen, sr);
    const wData = this.whiteNoiseBuf.getChannelData(0);
    for (let i = 0; i < whiteLen; i++) {
      wData[i] = Math.random() * 2 - 1;
    }

    // 2. Seamless 4-second pink noise buffer for dual-layer storm rain
    const pinkLen = sr * 4;
    this.pinkNoiseBuf = this.ctx.createBuffer(1, pinkLen, sr);
    const pData = this.pinkNoiseBuf.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    for (let i = 0; i < pinkLen; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + white * 0.099046;
      b1 = 0.963 * b1 + white * 0.2965164;
      b2 = 0.57 * b2 + white * 1.0526913;
      b3 = 0.1848 * white;
      pData[i] = (b0 + b1 + b2 + b3 + white * 0.0362) * 0.14;
    }
    this.smoothLoopEdges(pData, Math.floor(sr * 0.04));

    // 3. Seamless 4-second brown noise buffer for distant rolling thunder & sub rumble
    const brownLen = sr * 4;
    this.brownNoiseBuf = this.ctx.createBuffer(1, brownLen, sr);
    const brData = this.brownNoiseBuf.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < brownLen; i++) {
      const white = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.022 * white) / 1.022;
      brData[i] = lastOut * 2.8;
    }
    this.smoothLoopEdges(brData, Math.floor(sr * 0.05));
  }

  private smoothLoopEdges(data: Float32Array, fadeSamples: number): void {
    const n = data.length;
    const fade = Math.min(fadeSamples, Math.floor(n / 8));
    for (let i = 0; i < fade; i++) {
      const t = i / fade;
      data[i] *= t;
      data[n - 1 - i] *= t;
    }
  }

  public getLoadedSampleCount(): number {
    return this.sampleBank.size;
  }

  private prefetchSampleBytes(): void {
    if (this.manifestPromise) return;
    const ver = '4.2';
    this.manifestPromise = fetch(`./audio/manifest.json?v=${ver}`)
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null)
      .then((manifest: unknown) => {
        const entries = this.extractManifestEntries(manifest);
        for (const { file } of entries) {
          if (!this.rawByteCache.has(file)) {
            this.rawByteCache.set(
              file,
              fetch(`./audio/${file}?v=${ver}`)
                .then((res) => (res.ok ? res.arrayBuffer() : null))
                .catch(() => null)
            );
          }
        }
        return entries;
      });
  }

  private loadSampleBankOnce(): void {
    if (this.manifestDecoded) return;
    this.manifestDecoded = true;
    this.prefetchSampleBytes();

    void this.manifestPromise?.then(async (entries) => {
      if (!this.ctx || entries.length === 0) return;
      const decodedByFile = new Map<string, Promise<AudioBuffer | null>>();

      const decodeFile = (file: string): Promise<AudioBuffer | null> => {
        const existing = decodedByFile.get(file);
        if (existing) return existing;
        const p = (async () => {
          const ab = await (this.rawByteCache.get(file) ?? Promise.resolve(null));
          if (!ab || !this.ctx) return null;
          return this.ctx.decodeAudioData(ab.slice(0)).catch(() => null);
        })();
        decodedByFile.set(file, p);
        return p;
      };

      await Promise.all(
        entries.map(async ({ key, file }) => {
          const decoded = await decodeFile(file);
          if (!decoded || !this.ctx) return;
          this.sampleBank.set(key, decoded);
          if (key === 'rain_loop') {
            this.activateRainSampleLoop(decoded);
          } else if (key === 'store_hum_loop') {
            this.activateStoreHumSampleLoop(decoded);
          } else if (key === 'bgm_penguin_mart') {
            this.activateBgmLoop(decoded);
          }
          if (this.pendingLocalizedVo && this.pendingLocalizedVo.key === key && this.voiceGain) {
            const { gainVal } = this.pendingLocalizedVo;
            this.pendingLocalizedVo = null;
            this.activeLocalizedVo = this.playSampleOneShot(key, this.voiceGain, gainVal);
          }
        })
      );
    });
  }

  private extractManifestEntries(manifest: unknown): Array<{ key: SampleKey; file: string }> {
    const out: Array<{ key: SampleKey; file: string }> = [];
    const addPair = (rawKey: string, rawFile: string): void => {
      const cleanFile = rawFile.trim().replace(/^\.?\/*audio\//i, '');
      const file = cleanFile.endsWith('.ogg') ? cleanFile : `${cleanFile}.ogg`;
      const cleanKey = rawKey.trim().replace(/\.ogg$/i, '');
      if (KNOWN_SAMPLE_KEY_SET.has(cleanKey)) {
        out.push({ key: cleanKey as SampleKey, file });
      }
    };

    if (Array.isArray(manifest)) {
      for (const item of manifest) {
        if (typeof item === 'string') addPair(item, item);
      }
    } else if (manifest && typeof manifest === 'object') {
      const obj = manifest as Record<string, unknown>;
      for (const [k, v] of Object.entries(obj)) {
        if (typeof v === 'string') addPair(k, v);
        else if (v === true) addPair(k, k);
      }
    }
    return out;
  }

  private activateRainSampleLoop(buffer: AudioBuffer): void {
    if (!this.ctx || !this.ambienceGain || this.rainSampleActive) return;
    this.rainSampleActive = true;
    const now = this.ctx.currentTime;

    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    const sampleGain = this.ctx.createGain();
    sampleGain.gain.setValueAtTime(0.0001, now);
    sampleGain.gain.linearRampToValueAtTime(0.24, now + 0.9);
    src.connect(sampleGain);
    sampleGain.connect(this.ambienceGain);
    src.start(now);

    if (this.proceduralRainMaster) {
      this.proceduralRainMaster.gain.setTargetAtTime(0.015, now, 0.35);
    }
  }

  private activateStoreHumSampleLoop(buffer: AudioBuffer): void {
    if (!this.ctx || !this.ambienceGain || this.storeHumSampleActive) return;
    this.storeHumSampleActive = true;
    const now = this.ctx.currentTime;

    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    const sampleGain = this.ctx.createGain();
    sampleGain.gain.setValueAtTime(0.0001, now);
    sampleGain.gain.linearRampToValueAtTime(0.16, now + 0.9);
    src.connect(sampleGain);
    sampleGain.connect(this.ambienceGain);
    src.start(now);

    if (this.humGain) {
      this.humGain.gain.setTargetAtTime(0.004, now, 0.35);
    }
    if (this.fridgeGain) {
      this.fridgeGain.gain.setTargetAtTime(0.012, now, 0.35);
    }
  }

  private activateBgmLoop(buffer: AudioBuffer): void {
    if (!this.ctx || !this.ambienceGain || this.bgmSampleActive) return;
    this.bgmSampleActive = true;
    const now = this.ctx.currentTime;

    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 2100;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 1.8);

    src.connect(lp);
    lp.connect(gain);
    gain.connect(this.ambienceGain);
    src.start(now);

    this.bgmSource = src;
    this.bgmGain = gain;
  }

  public setAnomalyDetune(active: boolean): void {
    if (!this.ctx || !this.bgmSource || !this.bgmGain) return;
    const now = this.ctx.currentTime;
    // Subtly detune convenience-store chime loop when an anomaly is inside
    this.bgmSource.playbackRate.setTargetAtTime(active ? 0.945 : 1.0, now, 0.9);
    this.bgmGain.gain.setTargetAtTime(active ? 0.1 : 0.14, now, 0.6);
  }

  public setHidingAcoustics(hiding: boolean): void {
    if (!this.ctx || !this.ambienceFilter) return;
    const now = this.ctx.currentTime;
    this.ambienceFilter.frequency.setTargetAtTime(hiding ? 620 : 18000, now, 0.18);
  }

  public playHeartbeatThump(intensity = 0.65): void {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const amp = Math.max(0.12, Math.min(0.45, intensity * 0.36));

    // Authentic lub-dub heartbeat pair
    const beats = [
      { delay: 0, f0: 66, f1: 38, peak: amp },
      { delay: 0.17, f0: 56, f1: 34, peak: amp * 0.72 },
    ];
    for (const b of beats) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(b.f0, now + b.delay);
      osc.frequency.exponentialRampToValueAtTime(b.f1, now + b.delay + 0.12);
      gain.gain.setValueAtTime(0.0001, now + b.delay);
      gain.gain.linearRampToValueAtTime(b.peak, now + b.delay + 0.022);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + b.delay + 0.15);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now + b.delay);
      osc.stop(now + b.delay + 0.17);
    }
  }

  public playBreathInhale(): void {
    if (!this.ctx || !this.sfxGain || !this.pinkNoiseBuf) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.pinkNoiseBuf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(750, now);
    bp.frequency.linearRampToValueAtTime(1150, now + 0.34);
    bp.Q.value = 1.6;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.18, now + 0.12);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.38);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.sfxGain);
    src.start(now);
    src.stop(now + 0.42);
  }

  public playBreathExhale(gasp = false): void {
    if (!this.ctx || !this.sfxGain || !this.pinkNoiseBuf) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.pinkNoiseBuf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(gasp ? 1350 : 920, now);
    bp.frequency.exponentialRampToValueAtTime(480, now + (gasp ? 0.52 : 0.38));
    bp.Q.value = gasp ? 1.1 : 1.8;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(gasp ? 0.28 : 0.16, now + 0.06);
    g.gain.exponentialRampToValueAtTime(0.0001, now + (gasp ? 0.56 : 0.42));
    src.connect(bp);
    bp.connect(g);
    g.connect(this.sfxGain);
    src.start(now);
    src.stop(now + 0.6);
  }

  public playLocalizedVo(line: LocalizedVoLine, gainVal = 0.62): void {
    if (!this.ctx || !this.voiceGain) return;
    const langPrefix = getLocale() === 'zh' ? 'zh' : 'en';
    const key = `vo_${langPrefix}_${line}` as SampleKey;
    this.pendingLocalizedVo = null;
    try {
      this.activeLocalizedVo?.stop();
    } catch {
      // Ignore already stopped
    }
    const src = this.playSampleOneShot(key, this.voiceGain, gainVal);
    if (src) {
      this.activeLocalizedVo = src;
    } else {
      // Queue playback for as soon as parallel audio decode finishes (~150ms)
      this.pendingLocalizedVo = { key, gainVal };
      this.loadSampleBankOnce();
    }
  }

  public stopLocalizedVo(): void {
    this.pendingLocalizedVo = null;
    try {
      this.activeLocalizedVo?.stop();
    } catch {
      // Ignore
    }
    this.activeLocalizedVo = null;
  }

  private playSampleOneShot(
    key: SampleKey,
    dest: AudioNode,
    gainVal = 0.24,
    playbackRate = 1.0,
    startTime?: number,
    maxSliceSec?: number
  ): AudioBufferSourceNode | null {
    if (!this.ctx) return null;
    const buf = this.sampleBank.get(key);
    if (!buf) return null;

    const t = startTime ?? this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.setValueAtTime(playbackRate, t);

    const g = this.ctx.createGain();
    if (maxSliceSec && buf.duration > maxSliceSec + 0.15) {
      const offset = Math.random() * Math.max(0, buf.duration - maxSliceSec - 0.05);
      g.gain.setValueAtTime(gainVal, t);
      g.gain.exponentialRampToValueAtTime(0.0008, t + maxSliceSec);
      src.connect(g);
      g.connect(dest);
      src.start(t, offset, maxSliceSec + 0.02);
    } else {
      g.gain.setValueAtTime(gainVal, t);
      src.connect(g);
      g.connect(dest);
      src.start(t);
    }
    return src;
  }

  private playNoiseGrain(
    dest: AudioNode,
    startTime: number,
    duration: number,
    filterType: BiquadFilterType,
    freq: number,
    q: number,
    peakGain: number,
    endFreq?: number
  ): void {
    if (!this.ctx || !this.whiteNoiseBuf) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.whiteNoiseBuf;

    const maxOffset = Math.max(0.01, this.whiteNoiseBuf.duration - duration - 0.02);
    const offset = Math.random() * maxOffset;

    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(freq, startTime);
    if (endFreq !== undefined) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), startTime + duration);
    }
    filter.Q.setValueAtTime(q, startTime);

    const gain = this.ctx.createGain();
    const attack = Math.min(0.004, duration * 0.2);
    gain.gain.setValueAtTime(0.0005, startTime);
    gain.gain.linearRampToValueAtTime(peakGain, startTime + attack);
    gain.gain.exponentialRampToValueAtTime(0.0005, startTime + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    src.start(startTime, offset, duration + 0.005);
    src.stop(startTime + duration + 0.01);
  }

  private applyVolumes(s: GameSettings): void {
    if (!this.ctx || !this.masterGain || !this.ambienceGain || !this.sfxGain || !this.voiceGain) return;
    const now = this.ctx.currentTime;
    const m = s.muted ? 0 : s.masterVolume;
    this.masterGain.gain.setTargetAtTime(m, now, 0.05);
    this.ambienceGain.gain.setTargetAtTime(s.ambienceVolume, now, 0.05);
    this.sfxGain.gain.setTargetAtTime(s.sfxVolume, now, 0.05);
    this.voiceGain.gain.setTargetAtTime(s.voiceVolume, now, 0.05);
  }

  private makePanner(pos: { x: number; y: number; z: number }, refDist = 1.6, maxDist = 18): PannerNode {
    const panner = this.ctx!.createPanner();
    panner.panningModel = 'HRTF';
    panner.distanceModel = 'inverse';
    panner.refDistance = refDist;
    panner.maxDistance = maxDist;
    const now = this.ctx!.currentTime;
    if (panner.positionX) {
      panner.positionX.setValueAtTime(pos.x, now);
      panner.positionY.setValueAtTime(pos.y, now);
      panner.positionZ.setValueAtTime(pos.z, now);
    } else if (typeof (panner as unknown as { setPosition?: unknown }).setPosition === 'function') {
      (panner as unknown as { setPosition: (x: number, y: number, z: number) => void }).setPosition(
        pos.x,
        pos.y,
        pos.z
      );
    }
    return panner;
  }

  private startAmbienceLoops(): void {
    if (!this.ctx || !this.ambienceGain || !this.pinkNoiseBuf) return;

    // 1. Dual-layer storm rain: low-mid roof patter (420 Hz) + high glass droplet hiss (2600 Hz) with slow wind LFO
    this.proceduralRainMaster = this.ctx.createGain();
    this.proceduralRainMaster.gain.value = 1.0;
    this.proceduralRainMaster.connect(this.ambienceGain);

    const roofRainSrc = this.ctx.createBufferSource();
    roofRainSrc.buffer = this.pinkNoiseBuf;
    roofRainSrc.loop = true;
    const roofFilter = this.ctx.createBiquadFilter();
    roofFilter.type = 'bandpass';
    roofFilter.frequency.value = 420;
    roofFilter.Q.value = 0.72;
    const roofGain = this.ctx.createGain();
    roofGain.gain.value = 0.11;
    roofRainSrc.connect(roofFilter);
    roofFilter.connect(roofGain);
    roofGain.connect(this.proceduralRainMaster);
    roofRainSrc.start();

    const glassRainSrc = this.ctx.createBufferSource();
    glassRainSrc.buffer = this.pinkNoiseBuf;
    glassRainSrc.loop = true;
    glassRainSrc.playbackRate.value = 1.07;
    const glassFilter = this.ctx.createBiquadFilter();
    glassFilter.type = 'bandpass';
    glassFilter.frequency.value = 2600;
    glassFilter.Q.value = 0.85;
    const glassGain = this.ctx.createGain();
    glassGain.gain.value = 0.052;

    // Slow LFO wind swell modulating the glass rain hiss
    const windLfo = this.ctx.createOscillator();
    windLfo.type = 'sine';
    windLfo.frequency.value = 0.085;
    const windDepth = this.ctx.createGain();
    windDepth.gain.value = 0.022;
    windLfo.connect(windDepth);
    windDepth.connect(glassGain.gain);

    glassRainSrc.connect(glassFilter);
    glassFilter.connect(glassGain);
    glassGain.connect(this.proceduralRainMaster);
    glassRainSrc.start();
    windLfo.start();

    // 2. Warm filtered fluorescent ballast hum (100/120 Hz sine/triangle through 180 Hz lowpass, zero harsh buzz)
    const ballast100 = this.ctx.createOscillator();
    ballast100.type = 'sine';
    ballast100.frequency.value = 100;
    const ballast120 = this.ctx.createOscillator();
    ballast120.type = 'triangle';
    ballast120.frequency.value = 120;

    const ballastFilter = this.ctx.createBiquadFilter();
    ballastFilter.type = 'lowpass';
    ballastFilter.frequency.value = 180;
    ballastFilter.Q.value = 0.7;

    this.humGain = this.ctx.createGain();
    this.humGain.gain.value = 0.016;
    ballast100.connect(ballastFilter);
    ballast120.connect(ballastFilter);
    ballastFilter.connect(this.humGain);
    this.humGain.connect(this.ambienceGain);
    ballast100.start();
    ballast120.start();

    // 3. Spatial chiller compressor motor hum located at Cold Zone (8.1, 1.2, -0.7)
    const fridgeFundamental = this.ctx.createOscillator();
    fridgeFundamental.type = 'sine';
    fridgeFundamental.frequency.value = 54;

    const fridgeOvertone = this.ctx.createOscillator();
    fridgeOvertone.type = 'triangle';
    fridgeOvertone.frequency.value = 108;
    const overtoneGain = this.ctx.createGain();
    overtoneGain.gain.value = 0.35;

    const fridgeFilter = this.ctx.createBiquadFilter();
    fridgeFilter.type = 'lowpass';
    fridgeFilter.frequency.value = 170;

    this.fridgeGain = this.ctx.createGain();
    this.fridgeGain.gain.value = 0.075;
    const fridgePanner = this.makePanner({ x: 8.1, y: 1.2, z: -0.7 }, 2.2, 16);

    fridgeFundamental.connect(fridgeFilter);
    fridgeOvertone.connect(overtoneGain);
    overtoneGain.connect(fridgeFilter);
    fridgeFilter.connect(this.fridgeGain);
    this.fridgeGain.connect(fridgePanner);
    fridgePanner.connect(this.ambienceGain);
    fridgeFundamental.start();
    fridgeOvertone.start();

    // Subtle evaporator airflow inside the chiller unit
    const chillerAir = this.ctx.createBufferSource();
    chillerAir.buffer = this.pinkNoiseBuf;
    chillerAir.loop = true;
    chillerAir.playbackRate.value = 0.92;
    const chillerAirFilter = this.ctx.createBiquadFilter();
    chillerAirFilter.type = 'bandpass';
    chillerAirFilter.frequency.value = 340;
    chillerAirFilter.Q.value = 1.2;
    const chillerAirGain = this.ctx.createGain();
    chillerAirGain.gain.value = 0.022;
    chillerAir.connect(chillerAirFilter);
    chillerAirFilter.connect(chillerAirGain);
    chillerAirGain.connect(fridgePanner);
    chillerAir.start();

    // 4. Occasional subtle distant low-frequency thunder roll every ~18-28s
    this.scheduleNextThunder();
  }

  private scheduleNextThunder(): void {
    if (this.thunderTimer !== null) {
      window.clearTimeout(this.thunderTimer);
    }
    const delayMs = (18 + Math.random() * 10) * 1000;
    this.thunderTimer = window.setTimeout(() => {
      this.playDistantThunder();
      this.scheduleNextThunder();
    }, delayMs);
  }

  private playDistantThunder(): void {
    if (!this.ctx || !this.ambienceGain || this.ctx.state !== 'running') return;
    const reduced = settingsStore.get().reducedIntensity;
    if (this.sampleBank.has('thunder_distant')) {
      this.playSampleOneShot(
        'thunder_distant',
        this.ambienceGain,
        reduced ? 0.11 : 0.2,
        0.92 + Math.random() * 0.14
      );
      return;
    }

    if (!this.brownNoiseBuf) return;
    const now = this.ctx.currentTime;
    const dur = 3.2 + Math.random() * 1.1;

    const src = this.ctx.createBufferSource();
    src.buffer = this.brownNoiseBuf;
    src.loop = true;
    src.playbackRate.setValueAtTime(0.85 + Math.random() * 0.2, now);

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(78, now);
    bp.frequency.exponentialRampToValueAtTime(42, now + dur);
    bp.Q.setValueAtTime(0.9, now);

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(85, now);

    const gain = this.ctx.createGain();
    const peak = reduced ? 0.09 : 0.17;
    gain.gain.setValueAtTime(0.0005, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.45);
    gain.gain.linearRampToValueAtTime(peak * 0.62, now + 1.1);
    gain.gain.linearRampToValueAtTime(peak * 0.85, now + 1.65);
    gain.gain.exponentialRampToValueAtTime(0.0005, now + dur);

    src.connect(bp);
    bp.connect(lp);
    lp.connect(gain);
    gain.connect(this.ambienceGain);
    src.start(now);
    src.stop(now + dur + 0.05);
  }

  public updateListener(
    pos: { x: number; y: number; z: number },
    forward: { x: number; y: number; z: number }
  ): void {
    if (!this.ctx || !this.started) return;
    const listener = this.ctx.listener;
    const now = this.ctx.currentTime;
    if (listener.positionX) {
      listener.positionX.setValueAtTime(pos.x, now);
      listener.positionY.setValueAtTime(pos.y, now);
      listener.positionZ.setValueAtTime(pos.z, now);
      listener.forwardX.setValueAtTime(forward.x, now);
      listener.forwardY.setValueAtTime(forward.y, now);
      listener.forwardZ.setValueAtTime(forward.z, now);
      listener.upX.setValueAtTime(0, now);
      listener.upY.setValueAtTime(1, now);
      listener.upZ.setValueAtTime(0, now);
    } else if (
      typeof (listener as unknown as { setPosition?: unknown }).setPosition === 'function'
    ) {
      (listener as unknown as { setPosition: (x: number, y: number, z: number) => void }).setPosition(
        pos.x,
        pos.y,
        pos.z
      );
      (
        listener as unknown as {
          setOrientation: (fx: number, fy: number, fz: number, ux: number, uy: number, uz: number) => void;
        }
      ).setOrientation(forward.x, forward.y, forward.z, 0, 1, 0);
    }
  }

  public dropSilence(durationSec = 1.2): void {
    if (!this.ctx || !this.ambienceGain) return;
    const reduced = settingsStore.get().reducedIntensity;
    const now = this.ctx.currentTime;
    const target = settingsStore.get().ambienceVolume;
    const floor = reduced ? target * 0.45 : 0.008;
    this.ambienceGain.gain.cancelScheduledValues(now);
    this.ambienceGain.gain.setTargetAtTime(floor, now, reduced ? 0.14 : 0.06);
    this.ambienceGain.gain.setTargetAtTime(target, now + durationSec, 0.35);
  }

  public playDoorChime(): void {
    if (!this.ctx || !this.sfxGain) return;
    const panner = this.makePanner({ x: 0, y: 2.3, z: 10.4 }, 3.5, 22);
    panner.connect(this.sfxGain);

    const sampleSrc = this.playSampleOneShot('door_chime', panner, 0.28);
    if (sampleSrc) {
      sampleSrc.onended = () => panner.disconnect();
      return;
    }

    const now = this.ctx.currentTime;
    const notes = [880, 659.25];
    notes.forEach((f, idx) => {
      if (!this.ctx) return;
      const t = now + idx * 0.18;

      const fund = this.ctx.createOscillator();
      fund.type = 'sine';
      fund.frequency.setValueAtTime(f, t);

      const overtone = this.ctx.createOscillator();
      overtone.type = 'triangle';
      overtone.frequency.setValueAtTime(f * 2, t);

      const overtoneGain = this.ctx.createGain();
      overtoneGain.gain.setValueAtTime(0.045, t);
      overtoneGain.gain.exponentialRampToValueAtTime(0.0005, t + 0.24);

      const env = this.ctx.createGain();
      env.gain.setValueAtTime(0.001, t);
      env.gain.linearRampToValueAtTime(0.2, t + 0.012);
      env.gain.exponentialRampToValueAtTime(0.0008, t + 0.52);

      fund.connect(env);
      overtone.connect(overtoneGain);
      overtoneGain.connect(env);
      env.connect(panner);

      fund.start(t);
      overtone.start(t);
      fund.stop(t + 0.55);
      overtone.stop(t + 0.26);

      if (idx === notes.length - 1) {
        fund.onended = () => panner.disconnect();
      }
    });
  }

  public playScannerBeep(valid = true): void {
    if (!this.ctx || !this.sfxGain) return;
    const key: SampleKey = valid ? 'scanner_beep' : 'scanner_error';
    if (this.playSampleOneShot(key, this.sfxGain, valid ? 0.2 : 0.18)) {
      return;
    }

    const now = this.ctx.currentTime;
    if (valid) {
      // Subtle laser trigger micro-click
      this.playNoiseGrain(this.sfxGain, now, 0.008, 'bandpass', 2900, 2.2, 0.04);

      // Authentic supermarket laser scanner 2050 Hz chirp (65ms) + 4100 Hz harmonic at -14dB (~0.2x)
      const mainOsc = this.ctx.createOscillator();
      mainOsc.type = 'sine';
      mainOsc.frequency.setValueAtTime(2050, now);

      const harmOsc = this.ctx.createOscillator();
      harmOsc.type = 'triangle';
      harmOsc.frequency.setValueAtTime(4100, now);

      const mainGain = this.ctx.createGain();
      mainGain.gain.setValueAtTime(0.001, now);
      mainGain.gain.linearRampToValueAtTime(0.15, now + 0.004);
      mainGain.gain.setValueAtTime(0.14, now + 0.045);
      mainGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.065);

      const harmGain = this.ctx.createGain();
      harmGain.gain.setValueAtTime(0.0005, now);
      harmGain.gain.linearRampToValueAtTime(0.03, now + 0.004);
      harmGain.gain.exponentialRampToValueAtTime(0.0005, now + 0.06);

      mainOsc.connect(mainGain);
      harmOsc.connect(harmGain);
      mainGain.connect(this.sfxGain);
      harmGain.connect(this.sfxGain);

      mainOsc.start(now);
      harmOsc.start(now);
      mainOsc.stop(now + 0.07);
      harmOsc.stop(now + 0.065);
    } else {
      // Dual-pulse low muted error buzz (240 Hz -> 190 Hz)
      const reduced = settingsStore.get().reducedIntensity;
      const peak = reduced ? 0.085 : 0.13;
      const freqs = [240, 190];
      freqs.forEach((f, idx) => {
        if (!this.ctx || !this.sfxGain) return;
        const t = now + idx * 0.105;
        const osc = this.ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, t);
        osc.frequency.linearRampToValueAtTime(f - 14, t + 0.085);

        const lp = this.ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(680, t);

        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(peak, t + 0.008);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.092);

        osc.connect(lp);
        lp.connect(g);
        g.connect(this.sfxGain);
        osc.start(t);
        osc.stop(t + 0.098);
      });
    }
  }

  public playServiceBell(): void {
    if (!this.ctx || !this.sfxGain) return;
    if (this.playSampleOneShot('service_bell', this.sfxGain, 0.24)) {
      return;
    }

    const now = this.ctx.currentTime;
    this.playNoiseGrain(this.sfxGain, now, 0.012, 'bandpass', 2400, 2.5, 0.065);

    const partials = [
      { f: 1568, amp: 0.14, dur: 0.78 },
      { f: 3136, amp: 0.07, dur: 0.62 },
      { f: 4220, amp: 0.045, dur: 0.48 },
      { f: 5890, amp: 0.022, dur: 0.32 },
    ];
    for (const p of partials) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(p.f, now);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(p.amp, now + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0006, now + p.dur);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + p.dur + 0.02);
    }
  }

  public playRejectBell(): void {
    if (!this.ctx || !this.sfxGain) return;
    if (this.playSampleOneShot('reject_bell', this.sfxGain, 0.28)) {
      return;
    }

    const now = this.ctx.currentTime;
    // Crisp physical plunger strike + heavy desk bell double-ring with realistic inharmonic sine partials
    const partials = [
      { f: 1180, amp: 0.16, dur: 0.65 },
      { f: 2395, amp: 0.095, dur: 0.58 },
      { f: 2402, amp: 0.045, dur: 0.54 }, // Slight detune pair creates natural metallic bell shimmer
      { f: 3820, amp: 0.055, dur: 0.44 },
      { f: 5140, amp: 0.032, dur: 0.34 },
    ];

    for (let hit = 0; hit < 2; hit++) {
      const t = now + hit * 0.135;
      // Physical metal plunger strike click
      this.playNoiseGrain(this.sfxGain, t, 0.016, 'bandpass', 1850, 2.4, 0.095, 920);

      for (const p of partials) {
        const osc = this.ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(p.f, t);

        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(0.0008, t);
        gain.gain.linearRampToValueAtTime(p.amp, t + 0.003);
        gain.gain.exponentialRampToValueAtTime(0.0006, t + p.dur);

        osc.connect(gain);
        gain.connect(this.sfxGain);
        osc.start(t);
        osc.stop(t + p.dur + 0.02);
      }
    }
  }

  public playBagRustle(): void {
    if (!this.ctx || !this.sfxGain) return;
    if (this.playSampleOneShot('bag_rustle', this.sfxGain, 0.22, 0.94 + Math.random() * 0.12)) {
      return;
    }

    const now = this.ctx.currentTime;
    // Soft low-mid plastic fold body
    this.playNoiseGrain(this.sfxGain, now + 0.005, 0.09, 'bandpass', 1750, 1.1, 0.045, 1300);

    // 4 overlapping short 25-45ms highpass/bandpass polyethylene crinkle grains (2800-5200 Hz)
    const grains = [
      { delay: 0.0, dur: 0.032, freq: 3100, type: 'bandpass' as BiquadFilterType, q: 1.8, amp: 0.085 },
      { delay: 0.024, dur: 0.042, freq: 4450, type: 'highpass' as BiquadFilterType, q: 1.2, amp: 0.072 },
      { delay: 0.052, dur: 0.028, freq: 3650, type: 'bandpass' as BiquadFilterType, q: 2.1, amp: 0.08 },
      { delay: 0.078, dur: 0.044, freq: 5050, type: 'bandpass' as BiquadFilterType, q: 1.6, amp: 0.068 },
    ];
    for (const g of grains) {
      const jitterFreq = g.freq * (0.94 + Math.random() * 0.12);
      this.playNoiseGrain(
        this.sfxGain,
        now + g.delay,
        g.dur,
        g.type,
        jitterFreq,
        g.q,
        g.amp
      );
    }
  }

  public playShutterSlam(): void {
    if (!this.ctx || !this.sfxGain) return;
    if (this.playSampleOneShot('shutter_slam', this.sfxGain, 0.3)) {
      return;
    }

    const now = this.ctx.currentTime;
    // 1. Metallic slat rattle: 6 rapid 35ms bandpass bursts descending in pitch
    for (let i = 0; i < 6; i++) {
      const t = now + i * 0.031;
      const slatFreq = 1360 - i * 145;
      this.playNoiseGrain(this.sfxGain, t, 0.035, 'bandpass', slatFreq, 3.2, 0.11, slatFreq * 0.78);

      const clink = this.ctx.createOscillator();
      clink.type = 'triangle';
      clink.frequency.setValueAtTime(slatFreq * 0.52, t);
      clink.frequency.exponentialRampToValueAtTime(slatFreq * 0.34, t + 0.03);
      const clinkGain = this.ctx.createGain();
      clinkGain.gain.setValueAtTime(0.045, t);
      clinkGain.gain.exponentialRampToValueAtTime(0.0008, t + 0.034);
      clink.connect(clinkGain);
      clinkGain.connect(this.sfxGain);
      clink.start(t);
      clink.stop(t + 0.036);
    }

    // 2. Heavy rubber-bottom counter impact thud (95 Hz -> 36 Hz damped punch)
    const impactTime = now + 0.175;
    this.playNoiseGrain(this.sfxGain, impactTime, 0.065, 'lowpass', 260, 0.9, 0.16, 85);

    const thud = this.ctx.createOscillator();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(95, impactTime);
    thud.frequency.exponentialRampToValueAtTime(36, impactTime + 0.22);

    const thudGain = this.ctx.createGain();
    thudGain.gain.setValueAtTime(0.001, impactTime);
    thudGain.gain.linearRampToValueAtTime(0.28, impactTime + 0.006);
    thudGain.gain.exponentialRampToValueAtTime(0.0008, impactTime + 0.26);

    thud.connect(thudGain);
    thudGain.connect(this.sfxGain);
    thud.start(impactTime);
    thud.stop(impactTime + 0.28);
  }

  public setRadioStatic(playing: boolean): void {
    if (!this.ctx || !this.sfxGain) return;
    if (playing) {
      if (this.radioCleanup) return;
      const panner = this.makePanner({ x: -7.6, y: 1.25, z: 7.2 }, 1.8, 15);
      panner.connect(this.sfxGain);

      const sampleBuf = this.sampleBank.get('radio_static');
      if (sampleBuf) {
        const src = this.ctx.createBufferSource();
        src.buffer = sampleBuf;
        src.loop = true;
        const g = this.ctx.createGain();
        g.gain.value = 0.14;
        src.connect(g);
        g.connect(panner);
        src.start();
        this.radioCleanup = () => {
          try {
            src.stop();
            src.disconnect();
            panner.disconnect();
          } catch {
            // Ignore cleanup errors
          }
        };
        return;
      }

      // Realistic vintage AM transistor radio static + faint drifting tuning carrier
      const noiseSrc = this.ctx.createBufferSource();
      noiseSrc.buffer = this.pinkNoiseBuf ?? this.whiteNoiseBuf;
      noiseSrc.loop = true;

      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1320;
      bp.Q.value = 1.9;

      const staticGain = this.ctx.createGain();
      staticGain.gain.value = 0.085;

      const carrier = this.ctx.createOscillator();
      carrier.type = 'sine';
      carrier.frequency.value = 1140;

      const driftLfo = this.ctx.createOscillator();
      driftLfo.type = 'sine';
      driftLfo.frequency.value = 0.37;
      const driftDepth = this.ctx.createGain();
      driftDepth.gain.value = 42;
      driftLfo.connect(driftDepth);
      driftDepth.connect(carrier.frequency);

      const carrierGain = this.ctx.createGain();
      carrierGain.gain.value = 0.012;

      noiseSrc.connect(bp);
      bp.connect(staticGain);
      staticGain.connect(panner);

      carrier.connect(carrierGain);
      carrierGain.connect(panner);

      noiseSrc.start();
      carrier.start();
      driftLfo.start();

      this.radioCleanup = () => {
        try {
          noiseSrc.stop();
          carrier.stop();
          driftLfo.stop();
          noiseSrc.disconnect();
          carrier.disconnect();
          driftLfo.disconnect();
          panner.disconnect();
        } catch {
          // Ignore cleanup errors
        }
      };
    } else if (this.radioCleanup) {
      this.radioCleanup();
      this.radioCleanup = null;
    }
  }

  public playRegisterDrawer(): void {
    if (!this.ctx || !this.sfxGain) return;
    if (this.playSampleOneShot('register_drawer', this.sfxGain, 0.25)) {
      return;
    }

    const now = this.ctx.currentTime;
    // 1. Mechanical solenoid latch click at 900 Hz
    this.playNoiseGrain(this.sfxGain, now, 0.022, 'bandpass', 900, 2.6, 0.14, 620);

    // 2. Metallic spring drawer slide
    this.playNoiseGrain(this.sfxGain, now + 0.018, 0.062, 'bandpass', 680, 1.8, 0.085, 1620);

    // 3. Classic warm brass till bell (2093 Hz + 4186 Hz + 5480 Hz exponential decay)
    const bellTime = now + 0.055;
    const bellPartials = [
      { f: 2093, amp: 0.15, dur: 0.56 },
      { f: 4186, amp: 0.068, dur: 0.42 },
      { f: 5480, amp: 0.034, dur: 0.3 },
    ];
    for (const p of bellPartials) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(p.f, bellTime);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.0008, bellTime);
      gain.gain.linearRampToValueAtTime(p.amp, bellTime + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0006, bellTime + p.dur);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(bellTime);
      osc.stop(bellTime + p.dur + 0.02);
    }
  }

  public playReceiptPrinter(): void {
    if (!this.ctx || !this.sfxGain) return;
    if (this.playSampleOneShot('receipt_printer', this.sfxGain, 0.2)) {
      return;
    }

    const now = this.ctx.currentTime;
    // Thermal stepper motor paper-feed micro-ticks + crisp tear-off whisper
    for (let i = 0; i < 7; i++) {
      const t = now + i * 0.052;
      const stepFreq = 1480 + (i % 2) * 210;
      this.playNoiseGrain(this.sfxGain, t, 0.018, 'bandpass', stepFreq, 3.0, 0.065);

      const motor = this.ctx.createOscillator();
      motor.type = 'triangle';
      motor.frequency.setValueAtTime(220 + (i % 3) * 28, t);
      const mg = this.ctx.createGain();
      mg.gain.setValueAtTime(0.032, t);
      mg.gain.exponentialRampToValueAtTime(0.0008, t + 0.028);
      motor.connect(mg);
      mg.connect(this.sfxGain);
      motor.start(t);
      motor.stop(t + 0.032);
    }
    this.playNoiseGrain(this.sfxGain, now + 0.38, 0.055, 'highpass', 3200, 1.1, 0.055);
  }

  public playPhoneRing(): void {
    if (!this.ctx || !this.sfxGain) return;
    if (this.playSampleOneShot('phone_ring', this.sfxGain, 0.22)) {
      return;
    }

    const now = this.ctx.currentTime;
    for (let pulse = 0; pulse < 2; pulse++) {
      const t = now + pulse * 0.52;
      const dur = 0.34;

      const oscA = this.ctx.createOscillator();
      const oscB = this.ctx.createOscillator();
      oscA.type = 'sine';
      oscB.type = 'triangle';
      oscA.frequency.setValueAtTime(440, t);
      oscB.frequency.setValueAtTime(480, t);

      // 20 Hz landline ringer warble modulation
      const mod = this.ctx.createOscillator();
      mod.type = 'sine';
      mod.frequency.setValueAtTime(20, t);
      const modGain = this.ctx.createGain();
      modGain.gain.setValueAtTime(0.045, t);

      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(1650, t);

      const env = this.ctx.createGain();
      env.gain.setValueAtTime(0.085, t);
      env.gain.exponentialRampToValueAtTime(0.001, t + dur);

      mod.connect(modGain);
      modGain.connect(env.gain);

      oscA.connect(lp);
      oscB.connect(lp);
      lp.connect(env);
      env.connect(this.sfxGain);

      oscA.start(t);
      oscB.start(t);
      mod.start(t);
      oscA.stop(t + dur + 0.02);
      oscB.stop(t + dur + 0.02);
      mod.stop(t + dur + 0.02);
    }
  }

  public playSwitchClick(): void {
    if (!this.ctx || !this.sfxGain) return;
    if (this.playSampleOneShot('switch_click', this.sfxGain, 0.18, 0.96 + Math.random() * 0.08)) {
      return;
    }

    const now = this.ctx.currentTime;
    // Crisp tactile switch snap + damped housing thump
    this.playNoiseGrain(this.sfxGain, now, 0.014, 'bandpass', 1850, 2.4, 0.095, 950);

    const body = this.ctx.createOscillator();
    body.type = 'triangle';
    body.frequency.setValueAtTime(440, now);
    body.frequency.exponentialRampToValueAtTime(135, now + 0.026);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.075, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.03);

    body.connect(gain);
    gain.connect(this.sfxGain);
    body.start(now);
    body.stop(now + 0.034);
  }

  public setMicrowaveRunning(running: boolean): void {
    if (!this.ctx || !this.sfxGain) return;
    if (running) {
      if (this.microwaveCleanup) return;
      const panner = this.makePanner({ x: 8.1, y: 1.24, z: 3.5 }, 2.0, 14);
      panner.connect(this.sfxGain);

      const magOsc = this.ctx.createOscillator();
      magOsc.type = 'triangle';
      magOsc.frequency.value = 112;

      const fanSrc = this.ctx.createBufferSource();
      fanSrc.buffer = this.pinkNoiseBuf ?? this.whiteNoiseBuf;
      fanSrc.loop = true;

      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 220;

      const fanBp = this.ctx.createBiquadFilter();
      fanBp.type = 'bandpass';
      fanBp.frequency.value = 540;
      fanBp.Q.value = 1.4;

      const magGain = this.ctx.createGain();
      magGain.gain.value = 0.075;
      const fanGain = this.ctx.createGain();
      fanGain.gain.value = 0.035;

      magOsc.connect(lp);
      lp.connect(magGain);
      magGain.connect(panner);

      fanSrc.connect(fanBp);
      fanBp.connect(fanGain);
      fanGain.connect(panner);

      magOsc.start();
      fanSrc.start();

      this.microwaveCleanup = () => {
        try {
          magOsc.stop();
          fanSrc.stop();
          magOsc.disconnect();
          fanSrc.disconnect();
          panner.disconnect();
        } catch {
          // Ignore cleanup errors
        }
      };
    } else if (this.microwaveCleanup) {
      this.microwaveCleanup();
      this.microwaveCleanup = null;
    }
  }

  public playMicrowaveBeep(): void {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    for (let i = 0; i < 3; i++) {
      const t = now + i * 0.22;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1920, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.13, t + 0.005);
      gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.13);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.14);
    }
  }

  public playSpatialKnock(pos: { x: number; y: number; z: number }, count = 3): void {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const reduced = settingsStore.get().reducedIntensity;
    const panner = this.makePanner(pos, 1.8, 18);
    panner.connect(this.sfxGain);

    if (this.sampleBank.has('knock_glass')) {
      let lastSrc: AudioBufferSourceNode | null = null;
      for (let i = 0; i < count; i++) {
        lastSrc = this.playSampleOneShot(
          'knock_glass',
          panner,
          reduced ? 0.18 : 0.3,
          0.96 + Math.random() * 0.08,
          now + i * 0.34
        );
      }
      if (lastSrc) {
        lastSrc.onended = () => panner.disconnect();
      }
      return;
    }

    for (let i = 0; i < count; i++) {
      const t = now + i * 0.34;
      // Knuckle tap transient on frosted glass
      this.playNoiseGrain(panner, t, 0.02, 'bandpass', 780, 2.2, reduced ? 0.09 : 0.15, 420);

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(148, t);
      osc.frequency.exponentialRampToValueAtTime(52, t + 0.11);
      gain.gain.setValueAtTime(reduced ? 0.15 : 0.26, t);
      gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.15);
      osc.connect(gain);
      gain.connect(panner);
      osc.start(t);
      osc.stop(t + 0.17);
      if (i === count - 1) {
        osc.onended = () => panner.disconnect();
      }
    }
  }

  public playSpatialFootstep(pos: { x: number; y: number; z: number }, heavy = false): void {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const reduced = settingsStore.get().reducedIntensity;
    const panner = this.makePanner(pos, 1.6, 16);
    panner.connect(this.sfxGain);

    const sampleKey: SampleKey = heavy ? 'footstep_heavy' : 'footstep_tile';
    const sampleSrc = this.playSampleOneShot(
      sampleKey,
      panner,
      heavy ? (reduced ? 0.18 : 0.28) : 0.16,
      heavy ? 0.86 + Math.random() * 0.08 : 0.96 + Math.random() * 0.1,
      undefined,
      0.44
    );
    if (sampleSrc) {
      sampleSrc.onended = () => panner.disconnect();
      return;
    }

    // Ceramic-tile shoe sole tap + subtle low heel thump
    const soleFreq = (heavy ? 820 : 1100) * (0.93 + Math.random() * 0.14);
    const soleAmp = heavy ? (reduced ? 0.085 : 0.13) : 0.075;
    this.playNoiseGrain(panner, now, 0.028, 'bandpass', soleFreq, 1.9, soleAmp, soleFreq * 0.72);

    const heel = this.ctx.createOscillator();
    heel.type = 'sine';
    heel.frequency.setValueAtTime(heavy ? 76 : 95, now);
    heel.frequency.exponentialRampToValueAtTime(heavy ? 32 : 44, now + (heavy ? 0.085 : 0.055));

    const heelGain = this.ctx.createGain();
    const heelAmp = heavy ? (reduced ? 0.13 : 0.21) : 0.075;
    heelGain.gain.setValueAtTime(heelAmp, now);
    heelGain.gain.exponentialRampToValueAtTime(0.0008, now + (heavy ? 0.095 : 0.065));

    heel.connect(heelGain);
    heelGain.connect(panner);
    heel.start(now);
    heel.stop(now + (heavy ? 0.105 : 0.075));
    heel.onended = () => panner.disconnect();
  }

  public playPlayerFootstep(): void {
    if (!this.ctx || !this.sfxGain) return;
    if (
      this.playSampleOneShot(
        'footstep_tile',
        this.sfxGain,
        0.13,
        0.96 + Math.random() * 0.12,
        undefined,
        0.38
      )
    ) {
      return;
    }

    const now = this.ctx.currentTime;
    // Crisp ceramic-tile shoe sole tap (1100 Hz bandpass 28ms) + subtle 95 Hz heel thump
    const soleFreq = 1100 * (0.93 + Math.random() * 0.14);
    this.playNoiseGrain(this.sfxGain, now, 0.028, 'bandpass', soleFreq, 2.0, 0.052, soleFreq * 0.74);

    const heel = this.ctx.createOscillator();
    heel.type = 'sine';
    heel.frequency.setValueAtTime(95 + (Math.random() * 10 - 5), now);
    heel.frequency.exponentialRampToValueAtTime(44, now + 0.048);

    const heelGain = this.ctx.createGain();
    heelGain.gain.setValueAtTime(0.045, now);
    heelGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.055);

    heel.connect(heelGain);
    heelGain.connect(this.sfxGain);
    heel.start(now);
    heel.stop(now + 0.06);
  }

  private whisperToggle = 0;
  private bossVoToggle = 0;

  public playVoiceCadence(
    tone: 'vale' | 'vale_warning' | 'whisper' | 'boss' | 'customer' = 'vale'
  ): void {
    if (!this.ctx || !this.voiceGain) return;
    const now = this.ctx.currentTime;

    if (tone === 'vale' && this.playSampleOneShot('vo_vale_intro', this.voiceGain, 0.34)) {
      return;
    }
    if (tone === 'vale_warning' && this.playSampleOneShot('vo_vale_warning', this.voiceGain, 0.34)) {
      return;
    }
    if (tone === 'whisper') {
      const key: SampleKey = this.whisperToggle++ % 2 === 0 ? 'vo_anomaly_1' : 'vo_anomaly_2';
      if (this.playSampleOneShot(key, this.voiceGain, 0.32)) {
        return;
      }
      // Breathy eerie whisper cadence fallback
      for (let i = 0; i < 3; i++) {
        const t = now + i * 0.14;
        this.playNoiseGrain(this.voiceGain, t, 0.1, 'bandpass', 1450 + (i % 2) * 260, 2.6, 0.055, 1180);
      }
      return;
    }
    if (tone === 'boss') {
      const key: SampleKey = this.bossVoToggle++ % 2 === 0 ? 'vo_boss_1' : 'vo_boss_2';
      if (this.playSampleOneShot(key, this.voiceGain, 0.38)) {
        return;
      }
    }

    const baseFreq = tone === 'vale' || tone === 'vale_warning' ? 142 : tone === 'boss' ? 112 : 172;
    const pulses = tone === 'boss' ? 4 : 3;

    for (let i = 0; i < pulses; i++) {
      const t = now + i * 0.13;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(baseFreq + (i % 2) * 14, t);

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = tone === 'vale' ? 920 : 760;
      filter.Q.value = 1.8;

      gain.gain.setValueAtTime(0.065, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.voiceGain);
      osc.start(t);
      osc.stop(t + 0.11);

      if (tone === 'boss') {
        const osc2 = this.ctx.createOscillator();
        const gain2 = this.ctx.createGain();
        osc2.type = 'sine';
        osc2.frequency.value = baseFreq * 1.49;
        gain2.gain.setValueAtTime(0.045, t + 0.05);
        gain2.gain.exponentialRampToValueAtTime(0.001, t + 0.17);
        osc2.connect(gain2);
        gain2.connect(filter);
        osc2.start(t + 0.05);
        osc2.stop(t + 0.18);
      }
    }
  }

  public playScareSting(intensity: 'low' | 'high' = 'high'): void {
    if (!this.ctx || !this.sfxGain) return;
    const reduced = settingsStore.get().reducedIntensity;
    const scale = reduced ? 0.38 : intensity === 'high' ? 1.0 : 0.62;
    const now = this.ctx.currentTime;

    this.dropSilence(1.3);

    if (this.playSampleOneShot('scare_sting', this.sfxGain, 0.36 * scale)) {
      return;
    }

    // 1. Chilla's Art-style sub-bass boom (52 Hz -> 31 Hz)
    const sub = this.ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(52, now);
    sub.frequency.exponentialRampToValueAtTime(31, now + 0.88);

    const subGain = this.ctx.createGain();
    subGain.gain.setValueAtTime(0.001, now);
    subGain.gain.linearRampToValueAtTime(0.34 * scale, now + 0.012);
    subGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.92);

    sub.connect(subGain);
    subGain.connect(this.sfxGain);
    sub.start(now);
    sub.stop(now + 0.95);

    // 2. Dissonant bowed-metal cluster (233 Hz, 247 Hz, 311 Hz, 622 Hz) through sweeping bandpass
    const clusterFilter = this.ctx.createBiquadFilter();
    clusterFilter.type = 'bandpass';
    clusterFilter.frequency.setValueAtTime(1620, now);
    clusterFilter.frequency.exponentialRampToValueAtTime(330, now + 0.78);
    clusterFilter.Q.setValueAtTime(2.6, now);

    const clusterMaster = this.ctx.createGain();
    clusterMaster.gain.setValueAtTime(0.001, now);
    clusterMaster.gain.linearRampToValueAtTime(0.22 * scale, now + 0.022);
    clusterMaster.gain.exponentialRampToValueAtTime(0.0008, now + 0.84);

    clusterFilter.connect(clusterMaster);
    clusterMaster.connect(this.sfxGain);

    const metalFreqs = reduced ? [233, 311] : [233, 247, 311, 622];
    metalFreqs.forEach((f, idx) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      osc.type = idx % 2 === 0 ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.linearRampToValueAtTime(f * (idx % 2 === 0 ? 0.96 : 1.03), now + 0.8);

      const partGain = this.ctx.createGain();
      partGain.gain.setValueAtTime(1 / (idx + 1.2), now);
      osc.connect(partGain);
      partGain.connect(clusterFilter);
      osc.start(now);
      osc.stop(now + 0.86);
    });

    // 3. Metallic shimmer noise burst
    this.playNoiseGrain(this.sfxGain, now, 0.34, 'bandpass', 3200, 1.8, 0.095 * scale, 1250);
  }

  public playBlackoutDrone(): void {
    if (!this.ctx || !this.sfxGain) return;
    const reduced = settingsStore.get().reducedIntensity;
    const scale = reduced ? 0.45 : 1.0;
    if (this.playSampleOneShot('blackout_drone', this.sfxGain, 0.34 * scale)) {
      return;
    }
    this.playScareSting('low');
  }

  public playLightningCrack(): void {
    if (!this.ctx || !this.ambienceGain) return;
    const reduced = settingsStore.get().reducedIntensity;
    const scale = reduced ? 0.42 : 0.92;
    const panner = this.makePanner({ x: -1.0, y: 4.5, z: 16.5 }, 4.5, 32);
    panner.connect(this.ambienceGain);
    const src = this.playSampleOneShot('thunder_distant', panner, 0.38 * scale);
    if (src) {
      src.onended = () => panner.disconnect();
      return;
    }
    panner.disconnect();
  }

  public playWarehouseBreathing(): void {
    if (!this.ctx || !this.voiceGain) return;
    const reduced = settingsStore.get().reducedIntensity;
    const scale = reduced ? 0.45 : 0.88;
    const panner = this.makePanner({ x: -2.6, y: 1.45, z: -5.6 }, 2.2, 14);
    panner.connect(this.voiceGain);
    const src = this.playSampleOneShot('vo_warehouse_breath', panner, 0.32 * scale);
    if (src) {
      src.onended = () => panner.disconnect();
      return;
    }
    panner.disconnect();
  }
}
