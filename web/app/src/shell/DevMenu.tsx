import { Check, Copy, GripHorizontal, RotateCcw, SlidersHorizontal, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { Vec3 } from '@/lib/meshPalette';
import { BACKDROP_PRESETS, useBackdropDev, type BackdropParams } from '@/state/backdropDev';

const PANEL_W = 316;

function toHex([r, g, b]: Vec3): string {
  const c = (v: number) =>
    Math.max(0, Math.min(255, Math.round(v * 255)))
      .toString(16)
      .padStart(2, '0');
  return `#${c(r)}${c(g)}${c(b)}`;
}

function SliderRow({
  label,
  value,
  min,
  max,
  step,
  format = (v) => String(v),
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  format?: (v: number) => string;
  onChange: (v: number) => void;
}) {
  return (
    <label className="flex flex-col gap-1">
      <div className="flex items-center justify-between text-[11px] leading-tight">
        <span className="text-white/80">{label}</span>
        <span className="font-mono text-[10px] tabular-nums text-white/55">{format(value)}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.currentTarget.value))}
        className="h-3.5 w-full cursor-pointer appearance-none bg-transparent [&::-moz-range-thumb]:size-3 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-0 [&::-moz-range-thumb]:bg-white [&::-moz-range-track]:h-1 [&::-moz-range-track]:rounded-pill [&::-moz-range-track]:bg-white/20 [&::-webkit-slider-runnable-track]:h-1 [&::-webkit-slider-runnable-track]:rounded-pill [&::-webkit-slider-runnable-track]:bg-white/20 [&::-webkit-slider-thumb]:-mt-1 [&::-webkit-slider-thumb]:size-3 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:shadow-[0_1px_3px_#0008]"
      />
    </label>
  );
}

function ToggleRow({ label, checked, onChange }: { label: string; checked: boolean; onChange: (on: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center justify-between py-0.5 text-[11px] text-white/85">
      <span>{label}</span>
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.currentTarget.checked)}
        className="size-3.5 cursor-pointer accent-key"
      />
    </label>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2 border-t border-white/10 pt-2.5 first:border-t-0 first:pt-0">
      <div className="text-[10px] font-semibold tracking-wider uppercase text-white/45">{title}</div>
      {children}
    </div>
  );
}

/**
 * Separate draggable developer toolbox for live-tuning the full-screen backdrop
 * (colour extraction, Canvas video tracking, blur, curved line, motion & grain).
 */
export function DevMenu({ className = '' }: { className?: string }) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [pos, setPos] = useState<{ x: number; y: number }>(() => ({
    x: typeof window === 'undefined' ? 24 : Math.max(16, window.innerWidth - PANEL_W - 24),
    y: 64,
  }));
  const dragRef = useRef<{ offsetX: number; offsetY: number } | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const params = useBackdropDev((s) => s.params);
  const setParam = useBackdropDev((s) => s.setParam);
  const applyPreset = useBackdropDev((s) => s.applyPreset);
  const reset = useBackdropDev((s) => s.reset);
  const liveTrio = useBackdropDev((s) => s.liveTrio);
  const liveSource = useBackdropDev((s) => s.liveSource);

  useEffect(() => {
    const clampToViewport = () => {
      const h = panelRef.current?.offsetHeight ?? 420;
      setPos((p) => ({
        x: Math.max(8, Math.min(window.innerWidth - PANEL_W - 8, p.x)),
        y: Math.max(8, Math.min(window.innerHeight - Math.min(h, 120) - 8, p.y)),
      }));
    };
    window.addEventListener('resize', clampToViewport);
    return () => window.removeEventListener('resize', clampToViewport);
  }, []);

  const set = <K extends keyof BackdropParams>(key: K) => (v: BackdropParams[K]) => setParam(key, v);

  const copySettings = () => {
    void navigator.clipboard?.writeText(JSON.stringify(params, null, 2)).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1400);
    });
  };

  return (
    <>
      <button
        data-fs-corner
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-pressed={open}
        title="Open Backdrop Dev Menu"
        className={`absolute top-4 left-15 z-2 flex h-8 items-center gap-1.5 rounded-pill bg-white/10 px-3 text-[12px] font-medium text-white/80 transition-colors hover:bg-white/20 hover:text-white aria-pressed:bg-white/25 aria-pressed:text-white [backdrop-filter:blur(16px)] ${className}`}
      >
        <SlidersHorizontal size={13} />
        <span>Dev Menu</span>
      </button>

      {open && (
        <div
          ref={panelRef}
          style={{ transform: `translate3d(${pos.x}px, ${pos.y}px, 0)`, width: PANEL_W }}
          className="fixed top-0 left-0 z-20 flex max-h-[82dvh] flex-col overflow-hidden rounded-[16px] border border-white/15 bg-[#16161acc] text-white shadow-[0_18px_50px_rgba(0,0,0,0.55)] [backdrop-filter:saturate(1.8)_blur(24px)]"
          onPointerDown={(e) => e.stopPropagation()}
        >
          {/* Drag handle header */}
          <div
            className="flex cursor-grab items-center justify-between gap-2 border-b border-white/10 bg-white/5 px-3 py-2 select-none active:cursor-grabbing"
            onPointerDown={(e) => {
              if ((e.target as HTMLElement).closest('button')) return;
              e.currentTarget.setPointerCapture(e.pointerId);
              dragRef.current = { offsetX: e.clientX - pos.x, offsetY: e.clientY - pos.y };
            }}
            onPointerMove={(e) => {
              const drag = dragRef.current;
              if (!drag) return;
              const nextX = Math.max(8, Math.min(window.innerWidth - PANEL_W - 8, e.clientX - drag.offsetX));
              const nextY = Math.max(8, Math.min(window.innerHeight - 64, e.clientY - drag.offsetY));
              setPos({ x: nextX, y: nextY });
            }}
            onPointerUp={(e) => {
              dragRef.current = null;
              if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
            }}
            onPointerCancel={() => {
              dragRef.current = null;
            }}
          >
            <div className="flex items-center gap-1.5 text-[12px] font-semibold">
              <GripHorizontal size={14} className="text-white/45" />
              <span>Dev Menu</span>
              <span
                className={`rounded-pill px-1.5 py-0.5 text-[10px] font-medium ${
                  liveSource === 'canvas' ? 'bg-green/25 text-green' : 'bg-white/10 text-white/65'
                }`}
              >
                {liveSource === 'canvas' ? 'Canvas Live' : 'Cover Art'}
              </span>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={copySettings}
                title="Copy settings JSON"
                className="grid size-6 place-items-center rounded-[6px] text-white/70 hover:bg-white/10 hover:text-white"
              >
                {copied ? <Check size={13} className="text-green" /> : <Copy size={13} />}
              </button>
              <button
                type="button"
                onClick={reset}
                title="Reset defaults"
                className="grid size-6 place-items-center rounded-[6px] text-white/70 hover:bg-white/10 hover:text-white"
              >
                <RotateCcw size={13} />
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                title="Close Dev Menu"
                className="grid size-6 place-items-center rounded-[6px] text-white/70 hover:bg-white/10 hover:text-white"
              >
                <X size={14} />
              </button>
            </div>
          </div>

          {/* Live extracted swatch strip + presets */}
          <div className="flex flex-col gap-2 border-b border-white/10 px-3 py-2">
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  ['Deep', liveTrio.deep],
                  ['Primary', liveTrio.prim],
                  ['Accent', liveTrio.acc],
                ] as const
              ).map(([label, col]) => {
                const hex = toHex(col);
                return (
                  <div key={label} className="flex items-center gap-1.5 rounded-[8px] bg-white/5 px-1.5 py-1">
                    <span className="size-4 flex-none rounded-full border border-white/25" style={{ backgroundColor: hex }} />
                    <div className="min-w-0 leading-tight">
                      <div className="text-[9px] text-white/50">{label}</div>
                      <div className="truncate font-mono text-[10px] text-white/85">{hex}</div>
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="grid grid-cols-4 gap-1">
              {Object.entries(BACKDROP_PRESETS).map(([id, preset]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => applyPreset(id as keyof typeof BACKDROP_PRESETS)}
                  className="rounded-[6px] bg-white/10 px-1.5 py-1 text-[10px] font-medium text-white/85 transition-colors hover:bg-white/20"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          {/* Scrollable controls */}
          <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain px-3 py-2.5 [scrollbar-width:thin]">
            <Section title="Canvas & Colour">
              <ToggleRow label="Follow Canvas (moving cover)" checked={params.followCanvas} onChange={set('followCanvas')} />
              <SliderRow
                label="Canvas Sample Rate"
                value={params.canvasSampleMs}
                min={100}
                max={1500}
                step={20}
                format={(v) => `${v}ms`}
                onChange={set('canvasSampleMs')}
              />
              <SliderRow
                label="Colour Smoothness"
                value={params.colorSmooth}
                min={0.4}
                max={8}
                step={0.1}
                format={(v) => v.toFixed(1)}
                onChange={set('colorSmooth')}
              />
              <SliderRow
                label="Pastel Sensitivity (lower = more sensitive)"
                value={params.pastelThreshold}
                min={0.005}
                max={0.2}
                step={0.005}
                format={(v) => v.toFixed(3)}
                onChange={set('pastelThreshold')}
              />
              <SliderRow
                label="Brightness"
                value={params.brightness}
                min={0.4}
                max={2.2}
                step={0.02}
                format={(v) => `${Math.round(v * 100)}%`}
                onChange={set('brightness')}
              />
              <SliderRow
                label="Saturation"
                value={params.saturation}
                min={0}
                max={2.5}
                step={0.05}
                format={(v) => `${Math.round(v * 100)}%`}
                onChange={set('saturation')}
              />
              <SliderRow
                label="Contrast"
                value={params.contrast}
                min={0}
                max={1}
                step={0.02}
                format={(v) => v.toFixed(2)}
                onChange={set('contrast')}
              />
              <SliderRow
                label="Max Brightness Cap"
                value={params.maxLuma}
                min={0.3}
                max={1}
                step={0.02}
                format={(v) => v.toFixed(2)}
                onChange={set('maxLuma')}
              />
              <SliderRow
                label="Vignette"
                value={params.vignette}
                min={0}
                max={0.65}
                step={0.02}
                format={(v) => v.toFixed(2)}
                onChange={set('vignette')}
              />
            </Section>

            <Section title="Curved Line">
              <ToggleRow label="Show Curved Line" checked={params.showLine} onChange={set('showLine')} />
              <SliderRow
                label="Line Count"
                value={params.lineCount}
                min={1}
                max={3}
                step={1}
                onChange={set('lineCount')}
              />
              <SliderRow
                label="Line Glow Intensity"
                value={params.lineIntensity}
                min={0}
                max={1.2}
                step={0.02}
                format={(v) => v.toFixed(2)}
                onChange={set('lineIntensity')}
              />
              <SliderRow
                label="Line Sharpness (lower = more blur)"
                value={params.lineBlur}
                min={1.5}
                max={35}
                step={0.5}
                format={(v) => v.toFixed(1)}
                onChange={set('lineBlur')}
              />
              <SliderRow
                label="Line Curve Bend"
                value={params.lineBend}
                min={0}
                max={0.45}
                step={0.01}
                format={(v) => v.toFixed(2)}
                onChange={set('lineBend')}
              />
              <SliderRow
                label="Line Wave Frequency"
                value={params.lineFreq}
                min={0.5}
                max={4.5}
                step={0.05}
                format={(v) => v.toFixed(2)}
                onChange={set('lineFreq')}
              />
              <SliderRow
                label="Line Angle"
                value={params.lineAngle}
                min={-90}
                max={90}
                step={1}
                format={(v) => `${v}°`}
                onChange={set('lineAngle')}
              />
            </Section>

            <Section title="Pools, Blur & Motion">
              <SliderRow
                label="Pool Sharpness (lower = more blur)"
                value={params.poolBlur}
                min={0.4}
                max={3.5}
                step={0.05}
                format={(v) => v.toFixed(2)}
                onChange={set('poolBlur')}
              />
              <SliderRow
                label="Primary Pool Strength"
                value={params.poolStrength}
                min={0.2}
                max={1.5}
                step={0.02}
                format={(v) => v.toFixed(2)}
                onChange={set('poolStrength')}
              />
              <SliderRow
                label="Accent Pool Strength"
                value={params.accentStrength}
                min={0}
                max={1.2}
                step={0.02}
                format={(v) => v.toFixed(2)}
                onChange={set('accentStrength')}
              />
              <SliderRow
                label="Motion Speed"
                value={params.speed}
                min={0}
                max={4}
                step={0.05}
                format={(v) => `${v.toFixed(2)}×`}
                onChange={set('speed')}
              />
              <SliderRow
                label="FPS Cap"
                value={params.fpsCap}
                min={10}
                max={60}
                step={5}
                format={(v) => `${v} fps`}
                onChange={set('fpsCap')}
              />
              <SliderRow
                label="Resolution Scale"
                value={params.resScale}
                min={0.35}
                max={1}
                step={0.05}
                format={(v) => `${Math.round(v * 100)}%`}
                onChange={set('resScale')}
              />
            </Section>

            <Section title="Film Grain (Noise)">
              <SliderRow
                label="Noise Amount"
                value={params.noiseAmount}
                min={0}
                max={0.14}
                step={0.002}
                format={(v) => v.toFixed(3)}
                onChange={set('noiseAmount')}
              />
              <ToggleRow label="Randomize Noise" checked={params.randomizeNoise} onChange={set('randomizeNoise')} />
              <SliderRow
                label="Noise Refresh Rate"
                value={params.noiseFps}
                min={0}
                max={30}
                step={1}
                format={(v) => (v === 0 ? 'Static' : `${v} fps`)}
                onChange={set('noiseFps')}
              />
            </Section>
          </div>
        </div>
      )}
    </>
  );
}
