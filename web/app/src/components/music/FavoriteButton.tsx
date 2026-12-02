import { useState } from 'react';
import { StarFilledIcon, StarIcon } from '@/components/icons/Transport';
import { useLikeStatus, useSetLiked, useSignedIn } from '@/data/music/queries';

interface FavoriteButtonProps {
  videoId: string | null;
  className?: string;
  size?: number;
}

/**
 * Apple's Favorite star, backed by YouTube Music's like (a liked song joins
 * Liked Music). Only shown signed in; the state is read from the track's
 * watch page, as YouTube's own player reads it.
 */
export function FavoriteButton({ videoId, className, size = 18 }: FavoriteButtonProps) {
  const signedIn = useSignedIn();
  const status = useLikeStatus(videoId);
  const setLiked = useSetLiked();
  const [pulse, setPulse] = useState<{ videoId: string; count: number; liked: boolean } | null>(null);
  if (!signedIn || !videoId) return null;
  const liked = status.data === 'LIKE';
  const activePulse = pulse && pulse.videoId === videoId ? pulse : null;
  const anim = activePulse
    ? activePulse.liked
      ? ' animate-star-pop motion-reduce:animate-none'
      : ' animate-star-unpop motion-reduce:animate-none'
    : '';
  return (
    <button
      className={className}
      aria-label={liked ? 'Unfavorite' : 'Favorite'}
      aria-pressed={liked}
      disabled={status.isPending}
      onClick={(event) => {
        event.stopPropagation();
        const next = !liked;
        setPulse((prev) => ({
          videoId,
          count: prev && prev.videoId === videoId ? prev.count + 1 : 1,
          liked: next,
        }));
        setLiked.mutate({ videoId, liked: next });
      }}
    >
      <span key={activePulse?.count ?? 0} className={`inline-flex${anim}`}>
        {liked ? <StarFilledIcon size={size} /> : <StarIcon size={size} />}
      </span>
    </button>
  );
}
