import { sizedArtwork } from '@/lib/artwork';

/**
 * Full-screen player backdrop: the track's album artwork scaled up, heavily
 * blurred, and softened with opacity over a dark base so white controls and
 * lyrics stay legible in both light and dark mode.
 */
export function MeshBackdrop({ artworkUrl }: { artworkUrl: string | null; playing: boolean }) {
  return (
    <div className="pointer-events-none absolute inset-0 -z-1 overflow-hidden bg-[#101012]" aria-hidden="true">
      {artworkUrl && (
        <img
          key={artworkUrl}
          src={sizedArtwork(artworkUrl, 120)}
          alt=""
          referrerPolicy="no-referrer"
          decoding="async"
          className="size-full scale-125 object-cover opacity-0 blur-[72px] saturate-[1.55] brightness-[0.78] transition-opacity duration-700 ease-out data-loaded:opacity-75"
          onLoad={(e) => e.currentTarget.setAttribute('data-loaded', '')}
        />
      )}
      <div className="absolute inset-0 bg-black/25" />
    </div>
  );
}
