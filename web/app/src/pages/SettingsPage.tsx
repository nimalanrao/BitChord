import {
  ChevronLeft,
  ChevronRight,
  CircleEllipsis,
  CirclePlay,
  Gauge,
  Globe,
  Paintbrush,
  Puzzle,
  Search,
  User,
  Users,
  Video,
  X,
} from 'lucide-react';
import { lazy, Suspense, useState, type ComponentType, type ReactNode } from 'react';
import { MdOutlineExtension } from 'react-icons/md';
import { SiApplemusic, SiDiscord, SiSpotify, SiYoutubemusic } from 'react-icons/si';
import { PageHeader } from '@/components/PageHeader';
import { PrefetchLink } from '@/components/PrefetchLink';
import { Select } from '@/components/Select';
import { useDiscord } from '@/extension/useDiscord';
import { useExtension } from '@/extension/useExtension';
import { useYtAuth } from '@/extension/useYtAuth';
import { useParty } from '@/party/useParty';
import { AUTOMIX_BARS } from '@/playback/automix/choices';
import { useHistorySettings } from '@/playback/historyReporting';
import { CROSSFADE_CHOICES, usePlayer } from '@/state/player';
import { useUi, type ThemePreference } from '@/state/ui';
import {
  AppleMusicIntegration,
  AppleMusicToggles,
  CanvasToggle,
  LyricSourcesAccess,
  SpotifyIntegration,
  Toggle,
} from './IntegrationSettings';
import { settingsUi } from './settingsStyles';

const LyricsSettings = lazy(() => import('@/shell/LyricsSettings').then((m) => ({ default: m.LyricsSettings })));

type SettingsSection = 'root' | 'account' | 'playback' | 'content' | 'appearance' | 'performance' | 'lyrics';

function Glyph({ Icon, color, ink }: { Icon: ComponentType<{ size?: number }>; color: string; ink?: string }) {
  return (
    <span className={settingsUi.integrationIcon} style={{ backgroundColor: color, ...(ink && { color: ink }) }}>
      <Icon size={15} />
    </span>
  );
}

function MonoIcon({ Icon }: { Icon: ComponentType<{ size?: number; strokeWidth?: number }> }) {
  return (
    <span className={settingsUi.monoIcon} aria-hidden="true">
      <Icon size={20} strokeWidth={1.8} />
    </span>
  );
}

function LinkRow({
  to,
  icon,
  title,
  detail,
  value,
}: {
  to: string;
  icon?: ReactNode;
  title: string;
  detail?: string;
  value?: string | null;
}) {
  return (
    <PrefetchLink to={to} className={`${icon ? settingsUi.integration : settingsUi.integrationPlain} ${settingsUi.linkRow}`}>
      {icon}
      <span className={settingsUi.rowText}>
        <span>{title}</span>
        {detail && <span className={settingsUi.rowDetail}>{detail}</span>}
      </span>
      <span className={settingsUi.value}>
        {value}
        <ChevronRight size={16} className={settingsUi.chevron} />
      </span>
    </PrefetchLink>
  );
}

/** A category row that opens an inline Settings sub-view or modal. */
function CategoryRow({
  icon,
  title,
  detail,
  value,
  onClick,
}: {
  icon?: ReactNode;
  title: string;
  detail?: string;
  value?: string | null;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`${icon ? settingsUi.integration : settingsUi.integrationPlain} ${settingsUi.linkRow}`}
    >
      {icon}
      <span className={settingsUi.rowText}>
        <span>{title}</span>
        {detail && <span className={settingsUi.rowDetail}>{detail}</span>}
      </span>
      <span className={settingsUi.value}>
        {value}
        <ChevronRight size={16} className={settingsUi.chevron} />
      </span>
    </button>
  );
}

function SubPageHeader({ title, onBack }: { title: string; onBack: () => void }) {
  return (
    <div className="mx-(--body-gutter) flex items-center gap-3 pt-7 pb-1">
      <button
        type="button"
        onClick={onBack}
        aria-label="Back to Settings"
        className="grid size-9 flex-none place-items-center rounded-full border border-divider bg-quinary text-primary transition-[background-color,transform] duration-150 hover:bg-quaternary active:scale-95"
      >
        <ChevronLeft size={20} strokeWidth={2} />
      </button>
      <h1 className="type-large-title-emphasized text-primary">{title}</h1>
    </div>
  );
}

function youtubeText(auth: ReturnType<typeof useYtAuth>): string {
  if (auth.state === 'checking') return 'Checking…';
  if (auth.state === 'unavailable') return 'Needs the extension';
  const { browserSignedIn, connected, active } = auth.auth;
  if (!browserSignedIn) return 'Not signed in';
  if (!connected) return 'Disconnected';
  return active ? active.name : 'Signed in';
}

function themeLabel(theme: ThemePreference): string {
  return theme === 'system' ? 'System' : theme === 'light' ? 'Light' : 'Dark';
}

function ThemeSegmentedControl({ theme, setTheme }: { theme: ThemePreference; setTheme: (t: ThemePreference) => void }) {
  return (
    <div role="radiogroup" aria-label="Appearance" className="relative grid grid-cols-3 rounded-pill bg-segmented p-[3px]">
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-[3px] bottom-[3px] left-[3px] w-[calc((100%-6px)/3)] rounded-pill bg-segmented-selected shadow-[0_1px_4px_rgba(0,0,0,0.14)] transition-transform duration-200 ease-out"
        style={{
          transform: `translateX(${theme === 'system' ? '0%' : theme === 'light' ? '100%' : '200%'})`,
        }}
      />
      {(['system', 'light', 'dark'] as const satisfies readonly ThemePreference[]).map((option) => (
        <button
          key={option}
          type="button"
          role="radio"
          aria-checked={theme === option}
          onClick={() => setTheme(option)}
          className={`relative z-1 h-9 rounded-pill type-title-3-emphasized transition-colors duration-150 ${
            theme === option ? 'text-primary' : 'text-secondary hover:text-primary'
          }`}
        >
          {themeLabel(option)}
        </button>
      ))}
    </div>
  );
}

/** Settings: search, account & party links, quick toggles, and section sub-views. */
export default function SettingsPage() {
  const extension = useExtension();
  const yt = useYtAuth();
  const discord = useDiscord();
  const party = useParty();
  const autoplay = usePlayer((s) => s.autoplay);
  const crossfadeSec = usePlayer((s) => s.crossfadeSec);
  const automix = usePlayer((s) => s.automix);
  const automixBars = usePlayer((s) => s.automixBars);
  const showNerdStats = usePlayer((s) => s.showNerdStats);
  const shareHistory = useHistorySettings((s) => s.share);
  const setShareHistory = useHistorySettings((s) => s.setShare);
  const theme = useUi((s) => s.theme);
  const setTheme = useUi((s) => s.setTheme);
  const liquidGlass = useUi((s) => s.liquidGlass);
  const setLiquidGlass = useUi((s) => s.setLiquidGlass);
  const { setAutoplay, setCrossfade, setAutomix, setAutomixBars, setShowNerdStats } = usePlayer.getState();
  const [section, setSection] = useState<SettingsSection>('root');
  const [query, setQuery] = useState('');
  const [lyrics, setLyrics] = useState(false);

  const present = extension.state === 'present';
  const activeAccount = yt.state === 'ready' && yt.auth.connected ? yt.auth.active : null;
  const discordText =
    discord.state === 'ready' && discord.discord.connected
      ? discord.discord.enabled
        ? 'On'
        : 'Off'
      : discord.state === 'ready' && discord.discord.available
        ? 'Not connected'
        : null;

  const accountAvatar = activeAccount?.avatarUrl ? (
    <img
      src={activeAccount.avatarUrl}
      alt=""
      referrerPolicy="no-referrer"
      className="size-6 rounded-full object-cover"
    />
  ) : activeAccount?.name ? (
    <span className="grid size-6 place-items-center rounded-full bg-[#d81b60] type-[700_12px/1] text-white" aria-hidden="true">
      {activeAccount.name.slice(0, 1).toUpperCase()}
    </span>
  ) : (
    <span className="grid size-6 place-items-center rounded-full bg-[#d81b60] text-white" aria-hidden="true">
      <User size={14} strokeWidth={2.2} />
    </span>
  );

  const accountSubtitle = activeAccount
    ? activeAccount.name
    : yt.state === 'ready' && !yt.auth.browserSignedIn
      ? 'YouTube Music · Spotify · Discord'
      : youtubeText(yt);

  const playbackSummary = automix ? 'Automix' : crossfadeSec > 0 ? `${crossfadeSec}s crossfade` : null;

  const shareHistoryDetail =
    present && !extension.extension.info.capabilities.includes('yt.stats')
      ? 'Update the BitChord extension to share: this version can’t send plays to YouTube.'
      : 'Songs you play here go to your YouTube Music history and shape its recommendations.';

  const q = query.trim().toLowerCase();
  const matches = (...terms: string[]) => !q || terms.some((t) => t.toLowerCase().includes(q));

  // Sub-views with circular back button.
  if (section !== 'root') {
    return (
      <div className={`${settingsUi.centered} animate-fade-in`}>
        {section === 'account' && (
          <>
            <SubPageHeader title="Account & integrations" onBack={() => setSection('root')} />
            <div className={settingsUi.body}>
              <section className={settingsUi.group}>
                <div className={settingsUi.integration}>
                  <Glyph Icon={SiYoutubemusic} color="#ffffff" ink="#ff0033" />
                  <span className={settingsUi.integrationName}>YouTube Music</span>
                  <span className={settingsUi.value}>{youtubeText(yt)}</span>
                </div>
                <div className={settingsUi.integration}>
                  <Glyph Icon={SiSpotify} color="#1ed760" />
                  <span className={settingsUi.integrationName}>Spotify</span>
                  {present ? <SpotifyIntegration /> : <span className={settingsUi.value}>Needs the extension</span>}
                </div>
                {present && discord.state === 'ready' && discord.discord.available && (
                  <LinkRow
                    to="/settings/discord"
                    icon={<Glyph Icon={SiDiscord} color="#5865f2" />}
                    title="Discord"
                    value={discordText}
                  />
                )}
                <LinkRow
                  to="/extension"
                  icon={<Glyph Icon={MdOutlineExtension} color="#636366" />}
                  title="BitChord Extension"
                  value={present ? `v${extension.extension.info.version}` : 'Not installed'}
                />
              </section>
              <section className={`${settingsUi.group} mt-3 empty:hidden`}>
                <Toggle
                  label="Share Listening Activity to YouTube"
                  detail={shareHistoryDetail}
                  checked={shareHistory}
                  onChange={setShareHistory}
                />
                <CanvasToggle />
              </section>
            </div>
          </>
        )}

        {section === 'playback' && (
          <>
            <SubPageHeader title="Playback" onBack={() => setSection('root')} />
            <div className={settingsUi.body}>
              <section className={settingsUi.group}>
                <Toggle
                  label="AutoPlay"
                  detail="When the queue ends, keep playing similar music."
                  checked={autoplay}
                  onChange={setAutoplay}
                />
                <label className={settingsUi.controlRow}>
                  <span>Crossfade</span>
                  <Select<number | 'automix'>
                    label="Crossfade"
                    value={automix ? 'automix' : crossfadeSec}
                    options={[
                      ...CROSSFADE_CHOICES.map((seconds) => ({ value: seconds, label: seconds === 0 ? 'Off' : `${seconds} seconds` })),
                      { value: 'automix', label: 'Automix' },
                    ]}
                    onChange={(value) => (value === 'automix' ? setAutomix(true) : setCrossfade(value))}
                  />
                </label>
                {automix && (
                  <label className={settingsUi.controlRow}>
                    <span>Blend Length</span>
                    <Select
                      label="Blend Length"
                      value={automixBars}
                      options={AUTOMIX_BARS.map((bars) => ({ value: bars, label: `Up to ${bars} bars` }))}
                      onChange={setAutomixBars}
                    />
                  </label>
                )}
              </section>
              {automix && (
                <p className={settingsUi.footer}>
                  Automix finds each song’s tempo, key and phrases, then blends on the beat: the next song is time-stretched to match, and
                  the bass swaps over halfway. Where it can, it loops a few instrumental bars of each song and ramps the tempo between
                  them. Songs it can’t read in time play to the end and crossfade. Based on AutoMix by David Finnegan (AGPL-3.0).
                </p>
              )}
            </div>
          </>
        )}

        {section === 'content' && (
          <>
            <SubPageHeader title="Content Preferences" onBack={() => setSection('root')} />
            <div className={settingsUi.body}>
              <h2 className={`${settingsUi.sectionHeader} mt-2`}>Apple Music</h2>
              <section className={settingsUi.group}>
                <div className={settingsUi.integration}>
                  <Glyph Icon={SiApplemusic} color="#fa2d48" />
                  <span className={settingsUi.integrationName}>Extension Access</span>
                  {present ? <AppleMusicIntegration /> : <span className={settingsUi.value}>Needs the extension</span>}
                </div>
                <AppleMusicToggles />
              </section>
              <p className={settingsUi.footer}>From Apple Music’s public pages. No Apple Music account or sign-in needed.</p>

              <section className={`${settingsUi.group} mt-4 empty:hidden`}>
                <CanvasToggle />
              </section>
            </div>
          </>
        )}

        {section === 'appearance' && (
          <>
            <SubPageHeader title="Appearance" onBack={() => setSection('root')} />
            <div className={settingsUi.body}>
              <ThemeSegmentedControl theme={theme} setTheme={setTheme} />
              <p className={settingsUi.footer}>
                Choose System to automatically follow your device’s dark or light mode, or pick Light or Dark directly. Saved automatically.
              </p>
              <section className={`${settingsUi.group} mt-5`}>
                <Toggle
                  label="Liquid Glass Mini Player"
                  detail="WebGL glass refraction, blur, and chromatic dispersion on the floating player bar."
                  checked={liquidGlass}
                  onChange={setLiquidGlass}
                />
              </section>
            </div>
          </>
        )}

        {section === 'performance' && (
          <>
            <SubPageHeader title="Performance" onBack={() => setSection('root')} />
            <div className={settingsUi.body}>
              <section className={settingsUi.group}>
                <Toggle
                  label="Show Stats for Nerds"
                  detail="Codec, bitrate and sample rate under the artist in the full-screen player, and what Automix is doing."
                  checked={showNerdStats}
                  onChange={setShowNerdStats}
                />
              </section>
            </div>
          </>
        )}

        {section === 'lyrics' && (
          <>
            <SubPageHeader title="Lyrics" onBack={() => setSection('root')} />
            <div className={settingsUi.body}>
              <section className={settingsUi.group}>
                <CategoryRow
                  icon={<MonoIcon Icon={CircleEllipsis} />}
                  title="Lyric Sources"
                  detail="Order, sources, syllable timing"
                  onClick={() => setLyrics(true)}
                />
                <div className={settingsUi.integration}>
                  <MonoIcon Icon={Globe} />
                  <span className={settingsUi.integrationName}>Lyric Sources Access</span>
                  {present ? <LyricSourcesAccess /> : <span className={settingsUi.value}>Needs the extension</span>}
                </div>
              </section>
            </div>
          </>
        )}

        {lyrics && (
          <Suspense fallback={null}>
            <LyricsSettings onClose={() => setLyrics(false)} />
          </Suspense>
        )}
      </div>
    );
  }

  // Root Settings screen: matches the BitChord app layout & monochrome icons.
  const showAccount = matches('account', 'integrations', 'youtube', 'spotify', 'discord', 'sign in');
  const showListenTogether = matches('listen together', 'party', 'friends', 'sync', 'code');
  const showExtension = matches('extension', 'sources', 'bitchord', 'browser', 'plugin');
  const showAutoplay = matches('autoplay', 'queue', 'similar');
  const showShareHistory = matches('share', 'listening activity', 'history', 'youtube');
  const showPlayback = matches('playback', 'crossfade', 'automix', 'blend', 'bars');
  const showContent = matches('content preferences', 'apple music', 'artist art', 'animated artwork', 'canvas', 'motion');
  const showAppearance = matches('appearance', 'dark mode', 'light mode', 'theme', 'system', 'liquid glass', 'mini player', 'chromatic');
  const showPerformance = matches('performance', 'stats for nerds', 'codec', 'bitrate', 'sample rate');
  const showLyrics = matches('lyrics', 'lyric sources', 'syllable', 'ttml');
  const anyMatch =
    showAccount ||
    showListenTogether ||
    showExtension ||
    showAutoplay ||
    showShareHistory ||
    showPlayback ||
    showContent ||
    showAppearance ||
    showPerformance ||
    showLyrics;

  return (
    <div className={settingsUi.centered}>
      <PageHeader title="Settings" />
      <div className={settingsUi.body}>
        {/* Search settings pill, as on the BitChord phone screen. */}
        <div className="mb-5 flex h-10 items-center gap-2.5 rounded-[12px] bg-quinary px-3.5 text-secondary focus-within:bg-quaternary/60">
          <Search size={16} strokeWidth={2} className="flex-none text-tertiary" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.currentTarget.value)}
            placeholder="Search settings"
            aria-label="Search settings"
            className="min-w-0 flex-1 border-0 bg-transparent type-body-reduced text-primary placeholder:text-tertiary [&::-webkit-search-cancel-button]:hidden"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search"
              className="grid size-5 place-items-center rounded-full bg-quaternary text-secondary hover:text-primary"
            >
              <X size={12} strokeWidth={2.5} />
            </button>
          )}
        </div>

        {!anyMatch ? (
          <p className="py-12 text-center type-body-reduced text-secondary">No settings matching “{query}”.</p>
        ) : (
          <>
            {(showAccount || showListenTogether) && (
              <section className={settingsUi.group}>
                {showAccount && (
                  <CategoryRow
                    icon={accountAvatar}
                    title="Account & integrations"
                    detail={accountSubtitle}
                    onClick={() => setSection('account')}
                  />
                )}
                {showListenTogether && (
                  <LinkRow
                    to="/settings/listen-together"
                    icon={<MonoIcon Icon={Users} />}
                    title="Listen together"
                    detail={party.code ? `In party ${party.code}` : 'Share a code and play the same music, in time'}
                  />
                )}
              </section>
            )}

            {(showExtension || showAutoplay || showShareHistory) && (
              <>
                <h2 className={settingsUi.sectionHeader}>Sources & Quick Toggles</h2>
                <section className={settingsUi.group}>
                  {showExtension && (
                    <LinkRow
                      to="/extension"
                      icon={<MonoIcon Icon={Puzzle} />}
                      title="Sources & Extension"
                      detail="Where playback, YouTube Music, Spotify and Discord come from"
                      value={present ? `v${extension.extension.info.version}` : 'Not installed'}
                    />
                  )}
                  {showAutoplay && (
                    <Toggle
                      label="AutoPlay"
                      detail="When the queue ends, keep playing similar music."
                      checked={autoplay}
                      onChange={setAutoplay}
                    />
                  )}
                  {showShareHistory && (
                    <Toggle
                      label="Share Listening Activity"
                      detail={shareHistoryDetail}
                      checked={shareHistory}
                      onChange={setShareHistory}
                    />
                  )}
                </section>
              </>
            )}

            {q && showAppearance && (
              <div className="mt-5">
                <ThemeSegmentedControl theme={theme} setTheme={setTheme} />
              </div>
            )}

            {(showPlayback || showContent || showAppearance || showPerformance || showLyrics) && (
              <section className={`${settingsUi.group} mt-5`}>
                {showPlayback && (
                  <CategoryRow
                    icon={<MonoIcon Icon={CirclePlay} />}
                    title="Playback"
                    value={playbackSummary}
                    onClick={() => setSection('playback')}
                  />
                )}
                {showContent && (
                  <CategoryRow
                    icon={<MonoIcon Icon={Video} />}
                    title="Content Preferences"
                    onClick={() => setSection('content')}
                  />
                )}
                {showAppearance && (
                  <CategoryRow
                    icon={<MonoIcon Icon={Paintbrush} />}
                    title="Appearance"
                    value={themeLabel(theme)}
                    onClick={() => setSection('appearance')}
                  />
                )}
                {showPerformance && (
                  <CategoryRow
                    icon={<MonoIcon Icon={Gauge} />}
                    title="Performance"
                    value={showNerdStats ? 'Stats on' : null}
                    onClick={() => setSection('performance')}
                  />
                )}
                {showLyrics && (
                  <CategoryRow
                    icon={<MonoIcon Icon={CircleEllipsis} />}
                    title="Lyrics"
                    onClick={() => setSection('lyrics')}
                  />
                )}
              </section>
            )}
          </>
        )}
      </div>
      {lyrics && (
        <Suspense fallback={null}>
          <LyricsSettings onClose={() => setLyrics(false)} />
        </Suspense>
      )}
    </div>
  );
}
