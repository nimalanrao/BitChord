import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { FALLBACK_TRIO, type BackdropTrio } from '@/lib/meshPalette';

export interface BackdropParams {
  followCanvas: boolean;
  canvasSampleMs: number;
  colorSmooth: number;
  pastelThreshold: number;
  brightness: number;
  saturation: number;
  contrast: number;
  maxLuma: number;
  vignette: number;
  showLine: boolean;
  lineCount: number;
  lineIntensity: number;
  lineBlur: number;
  lineBend: number;
  lineFreq: number;
  lineAngle: number;
  poolBlur: number;
  poolStrength: number;
  accentStrength: number;
  speed: number;
  fpsCap: number;
  resScale: number;
  noiseAmount: number;
  randomizeNoise: boolean;
  noiseFps: number;
}

export const DEFAULT_BACKDROP_PARAMS: BackdropParams = {
  followCanvas: true,
  canvasSampleMs: 320,
  colorSmooth: 2.2,
  pastelThreshold: 0.03,
  brightness: 1.24,
  saturation: 1.35,
  contrast: 0.22,
  maxLuma: 0.64,
  vignette: 0.16,
  showLine: true,
  lineCount: 1,
  lineIntensity: 0.44,
  lineBlur: 11,
  lineBend: 0.17,
  lineFreq: 1.85,
  lineAngle: -15,
  poolBlur: 1.2,
  poolStrength: 0.92,
  accentStrength: 0.64,
  speed: 0.65,
  fpsCap: 30,
  resScale: 1,
  noiseAmount: 0.032,
  randomizeNoise: true,
  noiseFps: 10,
};

export const BACKDROP_PRESETS: Record<string, { label: string; values: Partial<BackdropParams> }> = {
  'apple-tv': {
    label: 'Apple TV',
    values: DEFAULT_BACKDROP_PARAMS,
  },
  vivid: {
    label: 'Vivid',
    values: {
      brightness: 1.42,
      saturation: 1.65,
      contrast: 0.28,
      maxLuma: 0.76,
      vignette: 0.12,
      lineIntensity: 0.56,
      lineBlur: 10,
      poolStrength: 1.05,
      accentStrength: 0.78,
      noiseAmount: 0.028,
    },
  },
  moody: {
    label: 'Moody',
    values: {
      brightness: 0.92,
      saturation: 1.22,
      contrast: 0.3,
      maxLuma: 0.46,
      vignette: 0.28,
      lineIntensity: 0.34,
      lineBlur: 14,
      poolStrength: 0.82,
      accentStrength: 0.48,
      noiseAmount: 0.036,
    },
  },
  'ultra-blur': {
    label: 'Ultra Blur',
    values: {
      brightness: 1.28,
      saturation: 1.4,
      contrast: 0.14,
      maxLuma: 0.66,
      lineIntensity: 0.32,
      lineBlur: 4.5,
      poolBlur: 0.7,
      speed: 0.4,
      noiseAmount: 0.026,
    },
  },
};

interface BackdropDevStore {
  params: BackdropParams;
  liveTrio: BackdropTrio;
  liveSource: 'cover' | 'canvas';
  setParam: <K extends keyof BackdropParams>(key: K, value: BackdropParams[K]) => void;
  applyPreset: (name: keyof typeof BACKDROP_PRESETS) => void;
  reset: () => void;
  setLiveStatus: (trio: BackdropTrio, source: 'cover' | 'canvas') => void;
}

export const useBackdropDev = create<BackdropDevStore>()(
  persist(
    (set) => ({
      params: { ...DEFAULT_BACKDROP_PARAMS },
      liveTrio: FALLBACK_TRIO,
      liveSource: 'cover',
      setParam: (key, value) => set((s) => ({ params: { ...s.params, [key]: value } })),
      applyPreset: (name) => {
        const preset = BACKDROP_PRESETS[name];
        if (!preset) return;
        set({ params: { ...DEFAULT_BACKDROP_PARAMS, ...preset.values } });
      },
      reset: () => set({ params: { ...DEFAULT_BACKDROP_PARAMS } }),
      setLiveStatus: (liveTrio, liveSource) => set({ liveTrio, liveSource }),
    }),
    {
      name: 'bitchord:backdrop-dev',
      version: 1,
      partialize: (s) => ({ params: s.params }),
      merge: (persisted, current) => {
        const saved = (persisted as { params?: Partial<BackdropParams> } | undefined)?.params;
        return { ...current, params: { ...DEFAULT_BACKDROP_PARAMS, ...saved } };
      },
    },
  ),
);
