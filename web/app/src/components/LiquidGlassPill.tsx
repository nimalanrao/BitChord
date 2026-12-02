import { useEffect, useRef, type RefObject } from 'react';
import {
  capturePillBackdrop,
  LIQUID_GLASS_DARK,
  LIQUID_GLASS_LIGHT,
  LiquidGlassPillRenderer,
  SHADOW_PAD,
} from '@/lib/liquidGlass';

interface LiquidGlassPillProps {
  /** The pill element whose bounds are sampled and shaded. */
  pillRef: RefObject<HTMLDivElement | null>;
  /** False when covered by the full-screen player; pauses all work. */
  active: boolean;
  /** Re-syncs while the side panel slides the pill horizontally. */
  sidePanel: string | null;
  /** Called if WebGL isn't available so PlayerBar can fall back to CSS glass. */
  onFallback?: () => void;
}

function readPageBg(): string {
  const main = document.getElementById('scrollable-page');
  const mainBg = main ? getComputedStyle(main).backgroundColor : '';
  if (mainBg && mainBg !== 'rgba(0, 0, 0, 0)' && mainBg !== 'transparent') return mainBg;
  return getComputedStyle(document.documentElement).getPropertyValue('--pageBG').trim() || '#1f1f1f';
}

/**
 * Real-time VSync WebGL Liquid Glass background layer for the floating miniplayer pill.
 * Pauses automatically when covered by FullScreenPlayer or when the tab is hidden.
 */
export function LiquidGlassPill({ pillRef, active, onFallback }: LiquidGlassPillProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const pill = pillRef.current;
    if (!canvas || !pill || !active) return;

    let renderer: LiquidGlassPillRenderer;
    try {
      renderer = new LiquidGlassPillRenderer(canvas);
    } catch {
      onFallback?.();
      return;
    }

    const backdrop = document.createElement('canvas');
    const backdropCtx = backdrop.getContext('2d', { alpha: false });
    if (!backdropCtx) {
      renderer.destroy();
      onFallback?.();
      return;
    }

    let raf = 0;
    let destroyed = false;
    let bgColor = readPageBg();
    let dark = document.documentElement.dataset.theme === 'dark';

    const syncTheme = () => {
      dark = document.documentElement.dataset.theme === 'dark';
      bgColor = readPageBg();
    };

    const noop = () => {};

    const frame = () => {
      if (destroyed) return;
      if (!document.hidden) {
        const rect = pill.getBoundingClientRect();
        if (rect.width >= 1 && rect.height >= 1) {
          const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
          capturePillBackdrop(backdrop, backdropCtx, rect, dpr, bgColor, noop);
          const base = dark ? LIQUID_GLASS_DARK : LIQUID_GLASS_LIGHT;
          renderer.render(backdrop, rect.width, rect.height, dpr, {
            ...base,
            cornerRadius: rect.height * 0.5,
          });
        }
      }
      raf = requestAnimationFrame(frame);
    };

    raf = requestAnimationFrame(frame);

    const main = document.getElementById('scrollable-page');
    const themeMo = new MutationObserver(syncTheme);
    themeMo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    if (main) {
      themeMo.observe(main, { attributes: true, attributeFilter: ['data-tint', 'style'] });
    }

    return () => {
      destroyed = true;
      cancelAnimationFrame(raf);
      themeMo.disconnect();
      renderer.destroy();
    };
  }, [pillRef, active, onFallback]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute z-0"
      style={{
        inset: -SHADOW_PAD,
        width: `calc(100% + ${SHADOW_PAD * 2}px)`,
        height: `calc(100% + ${SHADOW_PAD * 2}px)`,
      }}
    />
  );
}
