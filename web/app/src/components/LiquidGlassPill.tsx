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

/**
 * WebGL Liquid Glass background layer for the floating miniplayer pill.
 * Event-driven: renders only on scroll, resize, DOM/theme change, or panel slide.
 */
export function LiquidGlassPill({ pillRef, active, sidePanel, onFallback }: LiquidGlassPillProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const scheduleRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const pill = pillRef.current;
    if (!canvas || !pill || !active) return;

    let renderer: LiquidGlassPillRenderer;
    try {
      renderer = new LiquidGlassPillRenderer(canvas, () => schedule());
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

    const renderFrame = () => {
      raf = 0;
      if (destroyed || document.hidden) return;
      const rect = pill.getBoundingClientRect();
      if (rect.width < 1 || rect.height < 1) return;

      // Cap DPR at 1.5 for crisp bevels at ~half the pixel cost on 2x/3x screens.
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      capturePillBackdrop(backdrop, backdropCtx, rect, dpr, schedule);

      const dark = document.documentElement.dataset.theme === 'dark';
      const base = dark ? LIQUID_GLASS_DARK : LIQUID_GLASS_LIGHT;
      renderer.render(backdrop, rect.width, rect.height, dpr, {
        ...base,
        cornerRadius: rect.height * 0.5,
      });
    };

    const schedule = () => {
      if (destroyed || raf) return;
      raf = requestAnimationFrame(renderFrame);
    };
    scheduleRef.current = schedule;

    // Initial paint + one follow-up after layout settles.
    schedule();
    const settleTimer = window.setTimeout(schedule, 180);

    const main = document.getElementById('scrollable-page');
    main?.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule, { passive: true });
    document.addEventListener('visibilitychange', schedule);

    const ro = new ResizeObserver(schedule);
    ro.observe(pill);

    // Watch theme & page-tint changes on <html> and #scrollable-page.
    const themeMo = new MutationObserver(schedule);
    themeMo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    if (main) {
      themeMo.observe(main, { attributes: true, attributeFilter: ['data-tint', 'style'] });
    }

    // Debounced watch for route changes / lazy images loading inside #scrollable-page.
    let mutTimer = 0;
    const onMutate = () => {
      if (mutTimer) return;
      mutTimer = window.setTimeout(() => {
        mutTimer = 0;
        schedule();
      }, 90);
    };
    const contentMo = new MutationObserver(onMutate);
    if (main) {
      contentMo.observe(main, { childList: true, subtree: true });
    }

    return () => {
      destroyed = true;
      scheduleRef.current = null;
      if (raf) cancelAnimationFrame(raf);
      window.clearTimeout(settleTimer);
      if (mutTimer) window.clearTimeout(mutTimer);
      main?.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      document.removeEventListener('visibilitychange', schedule);
      ro.disconnect();
      themeMo.disconnect();
      contentMo.disconnect();
      renderer.destroy();
    };
  }, [pillRef, active, onFallback]);

  // Follow the pill smoothly during the 300ms side-panel slide transition.
  useEffect(() => {
    if (!active) return;
    let raf = 0;
    const end = performance.now() + 360;
    const tick = () => {
      scheduleRef.current?.();
      if (performance.now() < end) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [sidePanel, active]);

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
