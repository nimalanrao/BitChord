import { Suspense, useEffect, useRef } from 'react';
import { resumeSession } from '@/party/listenTogether';
import { startPartySync } from '@/party/partySync';
import { useDiscordPresence } from '@/playback/discordPresence';
import { startHistoryReporting } from '@/playback/historyReporting';
import { startLivePresence } from '@/playback/livePresence';
import { Outlet } from 'react-router';
import { PrefetchLink } from '@/components/PrefetchLink';
import { config } from '@/config';
import { useExtension } from '@/extension/useExtension';
import { isMobileBrowser } from '@/lib/platform';
import { useUi } from '@/state/ui';
import { useKeyboardShortcuts } from './useKeyboardShortcuts';
import { Banner, bannerButtonClass } from './Banner';
import { FullScreenPlayer } from './fullScreenLoader';
import { MobileTopBar } from './MobileTopBar';
import { PlayerBar } from './PlayerBar';
import { SidePanel } from './SidePanel';
import { Sidebar } from './Sidebar';

const mobile = isMobileBrowser();

/** Separate component so phase changes don't re-render the shell or active page. */
function FullScreenHost() {
  const mounted = useUi((s) => s.fullScreenPhase !== 'closed');
  if (!mounted) return null;
  return (
    <Suspense fallback={null}>
      <FullScreenPlayer />
    </Suspense>
  );
}

/**
 * The app frame (report §1): glass sidebar, the scrolling page, the floating
 * player pill, the side panel, and the bottom band when there is one.
 */
export function AppShell() {
  useKeyboardShortcuts();
  useDiscordPresence();
  // Listen Together: pick a party back up after a reload, and keep the player in step with it.
  useEffect(() => {
    resumeSession();
    return startPartySync();
  }, []);
  // Plays into the account's YouTube Music history (Settings › Share Listening Activity).
  useEffect(() => startHistoryReporting(), []);
  // Counts this tab in the "listening now" figure beside the phone and PC apps.
  useEffect(() => startLivePresence(), []);
  const extension = useExtension();
  const bannerDismissed = useUi((s) => s.installBannerDismissed);
  const dismissBanner = useUi((s) => s.dismissInstallBanner);

  // Scale and dim the underlying page imperatively while the full-screen player or a modal is open.
  const canvasRef = useRef<HTMLDivElement>(null);
  const depthRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let clearBgTimer: ReturnType<typeof setTimeout> | null = null;
    const apply = (phase: string, modalDepth: number) => {
      const canvas = canvasRef.current;
      const depth = depthRef.current;
      if (!canvas || !depth) return;
      if (clearBgTimer) {
        clearTimeout(clearBgTimer);
        clearBgTimer = null;
      }
      const pushedBack = phase === 'open' || modalDepth > 0;
      if (pushedBack || phase !== 'closed') {
        canvas.classList.add('bg-black');
      } else {
        clearBgTimer = setTimeout(() => {
          canvas.classList.remove('bg-black');
          clearBgTimer = null;
        }, 430);
      }
      depth.style.transition = pushedBack
        ? 'transform 0.48s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.36s ease-out, border-radius 0.48s cubic-bezier(0.22, 1, 0.36, 1)'
        : 'transform 0.42s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.32s ease-out, border-radius 0.42s cubic-bezier(0.22, 1, 0.36, 1)';
      depth.style.transform = pushedBack ? 'translate3d(0, 0, 0) scale(0.92)' : 'translate3d(0, 0, 0) scale(1)';
      depth.style.opacity = pushedBack ? '0.55' : '1';
      depth.style.borderRadius = pushedBack ? '22px' : '0px';
    };
    const init = useUi.getState();
    apply(init.fullScreenPhase, init.modalDepth);
    const unsub = useUi.subscribe((s, prev) => {
      if (s.fullScreenPhase !== prev.fullScreenPhase || s.modalDepth !== prev.modalDepth) {
        apply(s.fullScreenPhase, s.modalDepth);
      }
    });
    return () => {
      unsub();
      if (clearBgTimer) clearTimeout(clearBgTimer);
    };
  }, []);

  let banner = null;
  if (mobile) {
    banner = (
      <Banner
        title="BitChord is better in the app."
        detail="Phone browsers can’t run the BitChord extension. The Android app has everything."
        action={
          <a className={bannerButtonClass} href={config.androidAppUrl} target="_blank" rel="noreferrer">
            Get the App
          </a>
        }
      />
    );
  } else if (extension.state === 'missing' && !bannerDismissed) {
    banner = (
      <Banner
        title="Play YouTube Music with the BitChord extension."
        detail="Playback, YouTube Music sign-in, Spotify and Discord need the extension. Addons and lyrics work without it."
        action={
          <PrefetchLink className={bannerButtonClass} to="/extension">
            Get the Extension
          </PrefetchLink>
        }
        onDismiss={dismissBanner}
      />
    );
  }

  return (
    <div className="grid h-full grid-rows-[minmax(0,1fr)_auto]">
      {/* The side panel slides in from beyond the right edge; never let it scroll the page. */}
      <div ref={canvasRef} className="relative min-h-0 overflow-hidden">
        <div
          ref={depthRef}
          className="absolute inset-0 origin-center overflow-hidden bg-page [contain:strict]"
          style={{
            transform: 'translate3d(0, 0, 0) scale(1)',
            opacity: 1,
            borderRadius: '0px',
            willChange: 'transform, opacity',
          }}
        >
          <Sidebar />
          <MobileTopBar />
          {/* The page scrolls under the fixed sidebar and the floating player. */}
          <main
            id="scrollable-page"
            className="absolute inset-0 overflow-x-hidden overflow-y-auto overscroll-contain pl-(--web-navigation-width) will-change-[scroll-position] [contain:strict] [scrollbar-gutter:stable] data-tint:bg-(--page-tint) data-tint:transition-[background-color] data-tint:duration-300 data-tint:ease-in max-sm:pt-(--mobile-top-bar-height) max-sm:pl-0"
          >
            {/* Clears the floating pill: its height, its offset, and some air. */}
            <div className="min-h-full pb-[calc(var(--player-pill-height)+var(--player-bottom-offset)+40px)]">
              <Outlet />
            </div>
          </main>
          <SidePanel />
        </div>
        <PlayerBar />
      </div>
      {banner}
      <FullScreenHost />
    </div>
  );
}
