export type GraphicsPreset = 'low' | 'medium' | 'high';
export type TouchMode = 'auto' | 'on' | 'off';
export type SubtitleSize = 'normal' | 'large';

export interface GameSettings {
  graphicsPreset: GraphicsPreset;
  dprScale: number;
  shadows: boolean;
  reflections: boolean;
  rainVfx: boolean;
  masterVolume: number;
  ambienceVolume: number;
  sfxVolume: number;
  voiceVolume: number;
  muted: boolean;
  lookSensitivity: number;
  invertY: boolean;
  touchMode: TouchMode;
  reducedIntensity: boolean;
  subtitleSize: SubtitleSize;
}

const STORAGE_KEY = 'nwm_settings_v1';

export const DEFAULT_SETTINGS: GameSettings = {
  graphicsPreset: 'medium',
  dprScale: 1.25,
  shadows: true,
  reflections: true,
  rainVfx: true,
  masterVolume: 0.8,
  ambienceVolume: 0.7,
  sfxVolume: 0.85,
  voiceVolume: 0.9,
  muted: false,
  lookSensitivity: 1.0,
  invertY: false,
  touchMode: 'auto',
  reducedIntensity: false,
  subtitleSize: 'normal',
};

export function applyPreset(preset: GraphicsPreset, current: GameSettings): GameSettings {
  if (preset === 'low') {
    return { ...current, graphicsPreset: 'low', dprScale: 0.85, shadows: false, reflections: false, rainVfx: false };
  }
  if (preset === 'high') {
    return { ...current, graphicsPreset: 'high', dprScale: 1.75, shadows: true, reflections: true, rainVfx: true };
  }
  return { ...current, graphicsPreset: 'medium', dprScale: 1.25, shadows: true, reflections: true, rainVfx: true };
}

class SettingsStore {
  private data: GameSettings;
  private listeners = new Set<(s: GameSettings) => void>();

  constructor() {
    this.data = this.load();
  }

  private clampSettings(next: GameSettings): GameSettings {
    const sens = Number.isFinite(next.lookSensitivity)
      ? Math.round(Math.max(0.25, Math.min(2.5, next.lookSensitivity)) * 100) / 100
      : DEFAULT_SETTINGS.lookSensitivity;
    return { ...next, lookSensitivity: sens };
  }

  private load(): GameSettings {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        return this.clampSettings({ ...DEFAULT_SETTINGS, ...JSON.parse(raw) });
      }
    } catch {
      // Ignore storage failures in restricted iframes
    }
    return { ...DEFAULT_SETTINGS };
  }

  private save(): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
    } catch {
      // Ignore storage failures
    }
  }

  public get(): GameSettings {
    return this.data;
  }

  public update(patch: Partial<GameSettings>): void {
    this.data = this.clampSettings({ ...this.data, ...patch });
    this.save();
    for (const cb of this.listeners) cb(this.data);
  }

  public adjustSensitivity(delta: number): number {
    const next = Math.round(Math.max(0.25, Math.min(2.5, this.data.lookSensitivity + delta)) * 100) / 100;
    this.update({ lookSensitivity: next });
    return this.data.lookSensitivity;
  }

  public reset(): void {
    this.data = { ...DEFAULT_SETTINGS };
    this.save();
    for (const cb of this.listeners) cb(this.data);
  }

  public subscribe(cb: (s: GameSettings) => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }
}

export const settingsStore = new SettingsStore();
