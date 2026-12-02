// The player bar's icons, taken from Apple Music's web player (music.apple.com),
// as the sidebar's are (NavIcons.tsx): its MusicKit player icons
// (player-shuffle, player-next, player-repeat, player-repeat-1), the chrome's
// play/pause, Up Next and volume glyphs, and the lyrics and favorite icons.
// All fill with currentColor.

import { useId, type CSSProperties, type SVGProps } from 'react';

type IconProps = Omit<SVGProps<SVGSVGElement>, 'children'> & { size?: number };

function icon(viewBox: string, d: string[]) {
  return function PlayerIcon({ size = 24, ...props }: IconProps) {
    return (
      <svg width={size} height={size} viewBox={viewBox} fill="currentColor" aria-hidden="true" {...props}>
        {d.map((path) => (
          <path key={path.slice(0, 24)} d={path} />
        ))}
      </svg>
    );
  };
}

// MusicKit's transport glyphs are drawn in a 32×28 box; the square crop keeps them centred.
const TRANSPORT = '2 0 28 28';

export const PlayIcon = icon(TRANSPORT, ["M10.345 23.287c.415 0 .763-.15 1.22-.407l12.742-7.404c.838-.481 1.178-.855 1.178-1.46 0-.599-.34-.972-1.178-1.462L11.565 5.158c-.457-.265-.805-.407-1.22-.407-.789 0-1.345.606-1.345 1.57V21.71c0 .971.556 1.577 1.345 1.577z"]);
export const PauseIcon = icon(TRANSPORT, ["M13.293 22.772c.955 0 1.436-.481 1.436-1.436V6.677c0-.98-.481-1.427-1.436-1.427h-2.457c-.954 0-1.436.473-1.436 1.427v14.66c-.008.954.473 1.435 1.436 1.435h2.457zm7.87 0c.954 0 1.427-.481 1.427-1.436V6.677c0-.98-.473-1.427-1.428-1.427h-2.465c-.955 0-1.428.473-1.428 1.427v14.66c0 .954.473 1.435 1.428 1.435h2.465z"]);

const morphGlyph =
  'pointer-events-none [grid-area:1/1] origin-center opacity-0 scale-[0.58] [filter:blur(var(--morph-blur))] transition-[opacity,scale,filter] duration-[280ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none data-shown:opacity-100 data-shown:scale-100 data-shown:[filter:blur(0px)]';

/** Cross-blur, scale and fade morph between Play and Pause. */
export function PlayPauseIcon({ playing, size = 24 }: { playing: boolean; size?: number }) {
  const blur = `${Math.max(2, Math.round(size * 0.12))}px`;
  return (
    <span className="inline-grid place-items-center" style={{ '--morph-blur': blur } as CSSProperties} aria-hidden="true">
      <PlayIcon size={size} className={morphGlyph} data-shown={!playing || undefined} />
      <PauseIcon size={size} className={morphGlyph} data-shown={playing || undefined} />
    </span>
  );
}
// One rounded Apple Music skip triangle centred at (0, 0); two rest side-by-side at x=10.915 and x=22.71.
const SKIP_TRIANGLE =
  'M-4.57 6.685c.365 0 .672-.107 1.038-.323l8.508-4.997c.623-.365.938-.814.938-1.37 0-.564-.307-.988-.938-1.361l-8.508-4.997c-.366-.216-.68-.324-1.046-.324-.73 0-1.337.556-1.337 1.569v10.235c0 1.013.615 1.568 1.345 1.568z';

/** Apple's forward icon: on each `pulse` increment, the triangles conveyor-shift right. */
export function ForwardIcon({ size = 24, pulse = 0, ...props }: IconProps & { pulse?: number }) {
  return (
    <svg width={size} height={size} viewBox={TRANSPORT} fill="currentColor" aria-hidden="true" {...props}>
      {pulse === 0 ? (
        <>
          <path d={SKIP_TRIANGLE} transform="translate(10.915 14)" />
          <path d={SKIP_TRIANGLE} transform="translate(22.71 14)" />
        </>
      ) : (
        <g key={pulse}>
          <path d={SKIP_TRIANGLE} className="animate-skip-in" />
          <path d={SKIP_TRIANGLE} className="animate-skip-mid" />
          <path d={SKIP_TRIANGLE} className="animate-skip-out" />
        </g>
      )}
    </svg>
  );
}
/** Apple draws Previous as Next, mirrored (so the conveyor animation runs right-to-left). */
export function BackwardIcon(props: IconProps & { pulse?: number }) {
  return <ForwardIcon {...props} style={{ transform: 'scaleX(-1)', ...props.style }} />;
}
const SHUFFLE_SHAFT = 'M8.85 10.22h1.5c1.75 0 2.45.93 4.2 2.98l1.15 1.42c1.75 2.06 2.5 2.99 4.2 2.99h1';
const SHUFFLE_HEAD =
  'M20.767 20.44a.81.81 0 00.49-.183l2.58-2.174c.316-.266.316-.681 0-.955l-2.58-2.183a.81.81 0 00-.49-.183c-.415 0-.673.258-.673.673v4.332c0 .415.258.673.673.673z';

function ShuffleArrow({ strandClass, headClass, active }: { strandClass?: string; headClass?: string; active: boolean }) {
  return (
    <g transform="translate(0 -13.915)">
      <path
        d={SHUFFLE_SHAFT}
        pathLength={1}
        fill="none"
        stroke="currentColor"
        strokeWidth={1.68}
        strokeLinecap="round"
        strokeDasharray={active ? 1 : undefined}
        className={strandClass}
      />
      <g transform="translate(21.8 17.6)">
        <g className={headClass}>
          <g transform="translate(-21.8 -17.6)">
            <path d={SHUFFLE_HEAD} />
          </g>
        </g>
      </g>
    </g>
  );
}

/** Apple's shuffle icon: the two crossing strands flow forward in DNA-helix stagger and shoot out the arrowheads. */
export function ShuffleIcon({ size = 24, pulse = 0, ...props }: IconProps & { pulse?: number }) {
  const active = pulse > 0;
  return (
    <svg width={size} height={size} viewBox={TRANSPORT} fill="currentColor" aria-hidden="true" {...props}>
      <g key={pulse}>
        <g transform="translate(0 13.915)">
          <ShuffleArrow
            active={active}
            strandClass={active ? 'animate-shuffle-strand-a' : undefined}
            headClass={active ? 'animate-shuffle-head-a' : undefined}
          />
        </g>
        <g transform="translate(0 13.915) scale(1 -1)">
          <ShuffleArrow
            active={active}
            strandClass={active ? 'animate-shuffle-strand-b' : undefined}
            headClass={active ? 'animate-shuffle-head-b' : undefined}
          />
        </g>
      </g>
    </svg>
  );
}

const REPEAT_ARROWS =
  'M9.545 14.272a.856.856 0 00.863-.855v-.448c0-1.004.706-1.677 1.785-1.677h5.005v1.362c0 .407.258.664.673.664a.745.745 0 00.49-.183l2.581-2.166c.316-.266.316-.69 0-.955l-2.581-2.183a.745.745 0 00-.49-.183c-.415 0-.672.258-.672.665v1.294h-4.881c-2.217 0-3.628 1.254-3.628 3.213v.597c0 .474.382.855.855.855zm4.864 5.952c.407 0 .664-.257.664-.664v-1.303h4.881c2.225 0 3.628-1.254 3.628-3.213v-.597a.854.854 0 10-1.71 0v.448c0 1.004-.714 1.677-1.793 1.677h-5.006v-1.353c0-.407-.257-.664-.664-.664a.767.767 0 00-.498.182l-2.573 2.175c-.324.257-.315.68 0 .946l2.573 2.192a.807.807 0 00.498.174z';
const REPEAT_ONE_BADGE =
  'M22.752 12.313c.473 0 .747-.257.747-.771V8.503c0-.54-.357-.904-.888-.904-.44 0-.698.14-1.038.398l-.838.656c-.2.15-.266.299-.266.473 0 .257.19.465.498.465.133 0 .24-.042.349-.125l.614-.514h.058v2.59c0 .514.274.771.764.771z';
const REPEAT_ONE_ARROWS =
  'M9.545 14.273a.84.84 0 00.863-.856v-.448c0-1.004.706-1.677 1.785-1.677h3.403v1.362c0 .407.258.664.673.664a.745.745 0 00.49-.183l2.581-2.166c.316-.266.316-.69 0-.955L16.76 7.831a.745.745 0 00-.49-.183c-.415 0-.673.258-.673.665v1.294h-3.278c-2.217 0-3.628 1.254-3.628 3.213v.597c0 .49.374.855.855.855zm4.864 5.951c.407 0 .664-.257.664-.664v-1.303h4.881c2.225 0 3.628-1.254 3.628-3.213v-.597a.838.838 0 00-.855-.855.833.833 0 00-.855.855v.448c0 1.004-.714 1.677-1.793 1.677h-5.006v-1.353c0-.407-.257-.664-.664-.664a.767.767 0 00-.498.182l-2.573 2.175c-.324.257-.315.68 0 .946l2.573 2.192a.807.807 0 00.498.174z';

/** Apple's repeat icon: the two arrows chase 180° clockwise around the loop on each `pulse`. */
export function RepeatIcon({ size = 24, pulse = 0, ...props }: IconProps & { pulse?: number }) {
  return (
    <svg width={size} height={size} viewBox={TRANSPORT} fill="currentColor" aria-hidden="true" {...props}>
      <g transform="translate(16.14 13.94)">
        <g key={pulse} className={pulse > 0 ? 'animate-repeat-spin' : undefined}>
          <g transform="translate(-16.14 -13.94)">
            <path d={REPEAT_ARROWS} />
          </g>
        </g>
      </g>
    </svg>
  );
}

/** Apple's repeat-one icon: arrows chase 180° clockwise as the "1" badge pops into place. */
export function RepeatOneIcon({ size = 24, pulse = 0, ...props }: IconProps & { pulse?: number }) {
  return (
    <svg width={size} height={size} viewBox={TRANSPORT} fill="currentColor" aria-hidden="true" {...props}>
      <g transform="translate(16.14 13.94)">
        <g key={pulse} className={pulse > 0 ? 'animate-repeat-spin' : undefined}>
          <g transform="translate(-16.14 -13.94)">
            <path d={REPEAT_ONE_ARROWS} />
          </g>
        </g>
      </g>
      <g transform="translate(22 10)">
        <g key={`one-${pulse}`} className={pulse > 0 ? 'animate-repeat-one' : undefined}>
          <g transform="translate(-22 -10)">
            <path d={REPEAT_ONE_BADGE} />
          </g>
        </g>
      </g>
    </svg>
  );
}

const UP_NEXT_ROWS = [
  'M2.634 5.537a.906.906 0 1 0 0-1.813.906.906 0 1 0 0 1.813m3.192-.325h9.865a.576.576 0 0 0 .585-.578.58.58 0 0 0-.585-.585H5.826a.574.574 0 0 0-.585.585c0 .325.253.578.585.578',
  'M2.634 9.906c.506 0 .91-.404.91-.91a.906.906 0 0 0-.91-.91.906.906 0 0 0-.91.91c0 .506.405.91.91.91m3.192-.325h9.865a.582.582 0 1 0 0-1.162H5.826a.57.57 0 0 0-.585.577c0 .325.253.585.585.585',
  'M2.634 14.275a.91.91 0 1 0-.001-1.82.91.91 0 0 0 0 1.82zm3.192-.332h9.865a.576.576 0 0 0 .585-.577.58.58 0 0 0-.585-.585H5.826a.574.574 0 0 0-.585.585c0 .324.253.577.585.577',
] as const;

const UP_NEXT_ROW_CLASSES = ['animate-queue-row-1', 'animate-queue-row-2', 'animate-queue-row-3'] as const;

/** Up Next list icon: each row staggers upward with a gentle wobble on `pulse`. */
export function UpNextIcon({ size = 24, pulse = 0, ...props }: IconProps & { pulse?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 18 18" fill="currentColor" aria-hidden="true" {...props}>
      {UP_NEXT_ROWS.map((d, i) => (
        <g
          key={`${i}-${pulse}`}
          style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
          className={pulse > 0 ? `${UP_NEXT_ROW_CLASSES[i]} motion-reduce:animate-none` : undefined}
        >
          <path d={d} />
        </g>
      ))}
    </svg>
  );
}

const LYRICS_BUBBLE_OUTLINE =
  'M18.53 62.724c1.764 0 3.115-.81 5.257-2.707l9.816-8.638h16.62c8.72 0 13.777-5.152 13.777-13.777V15.053c0-8.625-5.056-13.777-13.777-13.777H13.777C5.057 1.276 0 6.42 0 15.053v22.549c0 8.633 5.27 13.777 13.456 13.777h1.016v6.793c0 2.812 1.511 4.552 4.057 4.552zm1.57-7.16v-8.11c0-1.81-.805-2.485-2.486-2.485h-3.55c-5.165 0-7.654-2.603-7.654-7.654V15.34c0-5.033 2.489-7.632 7.654-7.632h35.872c5.149 0 7.654 2.599 7.654 7.632v21.975c0 5.051-2.505 7.654-7.654 7.654H33.188c-1.835 0-2.702.33-4.012 1.65z';
const LYRICS_QUOTE_OUTLINE_1 =
  'M17.888 23.387c0 3.398 2.156 5.936 5.388 5.936 1.361 0 2.592-.302 3.372-1.263h.385c-.868 2.231-3 3.845-5.303 4.4-.95.243-1.327.737-1.327 1.425 0 .8.658 1.36 1.51 1.36 3.174 0 8.8-3.775 8.8-10.6 0-4.138-2.602-7.336-6.588-7.336-3.576 0-6.237 2.518-6.237 6.078';
const LYRICS_QUOTE_OUTLINE_2 =
  'M33.551 23.387c0 3.398 2.134 5.936 5.387 5.936 1.34 0 2.593-.302 3.373-1.263h.39c-.865 2.231-3.023 3.845-5.308 4.4-.947.243-1.327.737-1.327 1.425 0 .8.636 1.36 1.51 1.36 3.178 0 8.779-3.775 8.779-10.6 0-4.138-2.577-7.336-6.567-7.336-3.577 0-6.237 2.518-6.237 6.078';

/** Lyrics outline icon: the two quote marks smoothly fade in sequentially on `pulse`. */
export function LyricsIcon({ size = 24, pulse = 0, ...props }: IconProps & { pulse?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="currentColor" aria-hidden="true" {...props}>
      <path d={LYRICS_BUBBLE_OUTLINE} />
      <path key={`q1-${pulse}`} d={LYRICS_QUOTE_OUTLINE_1} className={pulse > 0 ? 'animate-lyrics-quote-1 motion-reduce:animate-none' : undefined} />
      <path key={`q2-${pulse}`} d={LYRICS_QUOTE_OUTLINE_2} className={pulse > 0 ? 'animate-lyrics-quote-2 motion-reduce:animate-none' : undefined} />
    </svg>
  );
}

const LYRICS_BUBBLE_ACTIVE =
  'M17.347 62.821c1.254 0 2.21-.572 3.705-1.933L31.78 51.26h18.443C58.943 51.26 64 46.13 64 37.504V14.956C64 6.33 58.944 1.179 50.223 1.179H13.777C5.057 1.179 0 6.322 0 14.956v22.548C0 46.137 5.27 51.26 13.456 51.26h.994v8.327c0 1.97 1.095 3.235 2.897 3.235z';
const LYRICS_QUOTE_ACTIVE_1 =
  'M17.239 23.181c0-3.71 2.79-6.37 6.53-6.37 4.18 0 6.89 3.383 6.89 7.694 0 7.102-5.871 11.086-9.19 11.086-.917 0-1.596-.593-1.596-1.43 0-.742.387-1.242 1.403-1.474 2.4-.587 4.629-2.31 5.53-4.606h-.407c-.823.983-2.108 1.318-3.512 1.318-3.417 0-5.648-2.669-5.648-6.217z';
const LYRICS_QUOTE_ACTIVE_2 =
  'M33.626 23.181c0-3.71 2.77-6.37 6.508-6.37 4.18 0 6.912 3.383 6.912 7.694 0 7.102-5.871 11.086-9.179 11.086-.928 0-1.617-.593-1.617-1.43 0-.742.39-1.242 1.392-1.474 2.436-.587 4.654-2.31 5.551-4.606h-.407c-.823.983-2.108 1.318-3.523 1.318-3.405 0-5.637-2.669-5.637-6.217z';

/** Lyrics active icon: the two cutout quote marks smoothly fade in sequentially on `pulse`. */
export function LyricsActiveIcon({ size = 24, pulse = 0, ...props }: IconProps & { pulse?: number }) {
  const maskId = useId();
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="currentColor" aria-hidden="true" {...props}>
      <defs>
        <mask id={maskId}>
          <rect width="64" height="64" fill="white" />
          <path
            key={`qa1-${pulse}`}
            d={LYRICS_QUOTE_ACTIVE_1}
            fill="black"
            className={pulse > 0 ? 'animate-lyrics-quote-1 motion-reduce:animate-none' : undefined}
          />
          <path
            key={`qa2-${pulse}`}
            d={LYRICS_QUOTE_ACTIVE_2}
            fill="black"
            className={pulse > 0 ? 'animate-lyrics-quote-2 motion-reduce:animate-none' : undefined}
          />
        </mask>
      </defs>
      <path d={LYRICS_BUBBLE_ACTIVE} mask={`url(#${maskId})`} />
    </svg>
  );
}
export const StarIcon = icon('0 0 64 64', ["M13.559 60.051c1.102.86 2.5.565 4.166-.645l14.218-10.455L46.19 59.406c1.666 1.21 3.037 1.505 4.166.645 1.102-.833 1.344-2.204.672-4.166l-5.618-16.718 14.353-10.32c1.666-1.183 2.338-2.42 1.908-3.764-.43-1.29-1.693-1.935-3.763-1.908l-17.605.108-5.348-16.8C34.308 4.496 33.34 3.5 31.944 3.5c-1.372 0-2.34.995-2.984 2.984L23.61 23.283l-17.605-.108c-2.07-.027-3.333.618-3.763 1.908-.457 1.344.242 2.58 1.909 3.763l14.352 10.321-5.617 16.718c-.672 1.962-.43 3.333.672 4.166Zm3.87-5.321c-.054-.054-.027-.081 0-.242l5.349-15.374c.376-1.049.161-1.882-.78-2.527L8.613 27.341c-.134-.08-.161-.134-.134-.215.027-.08.08-.08.242-.08l16.26.295c1.103.027 1.802-.43 2.151-1.532l4.677-15.562c.027-.162.08-.215.134-.215.08 0 .135.053.162.215l4.676 15.562c.35 1.102 1.048 1.559 2.15 1.532l16.261-.296c.162 0 .216 0 .243.081.027.08-.027.134-.135.215l-13.385 9.246c-.94.645-1.156 1.478-.78 2.527l5.35 15.374c.026.161.053.188 0 .242-.055.08-.135.026-.243-.054l-12.928-9.864c-.86-.672-1.855-.672-2.715 0l-12.928 9.864c-.107.08-.188.134-.242.054Z"]);
export const StarFilledIcon = icon('0 0 64 64', ["M13.559 60.051c1.102.86 2.5.565 4.166-.645l14.218-10.455L46.19 59.406c1.666 1.21 3.037 1.505 4.166.645 1.102-.833 1.344-2.204.672-4.166l-5.618-16.718 14.353-10.32c1.666-1.183 2.338-2.42 1.908-3.764-.43-1.29-1.693-1.935-3.763-1.908l-17.605.108-5.348-16.8C34.308 4.496 33.34 3.5 31.944 3.5c-1.372 0-2.34.995-2.984 2.984L23.61 23.283l-17.605-.108c-2.07-.027-3.333.618-3.763 1.908-.457 1.344.242 2.58 1.909 3.763l14.352 10.321-5.617 16.718c-.672 1.962-.43 3.333.672 4.166Z"]);

const SPEAKER = "m23.477 39.911c1.4129 0 2.431-1.0389 2.431-2.431v-33.141c0-1.3921-1.0181-2.5349-2.4726-2.5349-1.0181 0-1.7038 0.43634-2.805 1.4752l-9.2046 8.6644c-0.14545 0.12464-0.31166 0.18698-0.51945 0.18698h-6.2126c-2.9297 0-4.5088 1.5999-4.5088 4.7374v8.0411c0 3.1167 1.5791 4.7166 4.5088 4.7166h6.2126c0.20779 0 0.374 0.06234 0.51945 0.18698l9.2046 8.7475c0.99732 0.93501 1.8285 1.3506 2.8466 1.3506z";
const WAVES = ["m34.864 29.959c0.70647 0.49868 1.7246 0.35323 2.3271-0.47787 1.6205-2.1817 2.5971-5.3815 2.5971-8.6436 0-3.2621-0.9766-6.4411-2.5971-8.6436-0.60255-0.83111-1.5999-0.97655-2.3271-0.49868-0.89345 0.62336-1.0181 1.683-0.35319 2.5765 1.2051 1.6207 1.9323 4.0932 1.9323 6.5658 0 2.4726-0.76881 4.9451-1.9531 6.5866-0.62332 0.89345-0.51945 1.9116 0.374 2.5349z","m43.154 35.569c0.81021 0.54023 1.8077 0.33245 2.3894-0.49867 2.7426-3.8231 4.3426-8.9137 4.3426-14.233 0-5.3399-1.5583-10.451-4.3426-14.254-0.60255-0.81034-1.5791-1.0181-2.3894-0.47787-0.78979 0.54021-0.91447 1.5583-0.29106 2.4518 2.2647 3.3245 3.6779 7.6878 3.6779 12.28s-1.3923 8.9969-3.6779 12.28c-0.60255 0.89345-0.49872 1.9116 0.29106 2.4518z","m51.527 41.241c0.76894 0.51945 1.7872 0.31166 2.3898-0.54021 3.8438-5.423 6.0255-12.446 6.0255-19.864s-2.2443-14.42-6.0255-19.864c-0.60255-0.87268-1.6209-1.0805-2.3898-0.54021-0.78936 0.56098-0.91404 1.5791-0.31149 2.4518 3.3451 4.9244 5.423 11.241 5.423 17.952 0 6.7113-1.9945 13.132-5.423 17.952-0.60255 0.87268-0.47787 1.8908 0.31149 2.4518z"];

/**
 * Apple's speaker: the body, then three waves, each hidden below its level
 * (the first at silence, the next two under a third and two thirds).
 */
export function VolumeIcon({ level, size = 24, ...props }: IconProps & { level: number }) {
  const shown = level === 0 ? 0 : level < 1 / 3 ? 1 : level < 2 / 3 ? 2 : 3;
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="currentColor" aria-hidden="true" {...props}>
      <path transform="translate(2,11.149)" d={SPEAKER} />
      {WAVES.map((d, i) => (
        <path key={i} transform="translate(2,11.149)" d={d} opacity={i < shown ? 1 : 0.25} />
      ))}
    </svg>
  );
}
