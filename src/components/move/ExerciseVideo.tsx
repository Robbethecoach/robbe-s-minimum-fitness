import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Play } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';

/** Cloudflare Stream customer subdomain (not secret). Videos need a signed token to play. */
export const STREAM_HOST = 'https://customer-30em8gbwlta637d5.cloudflarestream.com';

export const youtubeId = (url: string | null | undefined) => url?.match(/(?:youtu\.be\/|v=|shorts\/|embed\/)([^&\s?/]+)/)?.[1];

/** True when the exercise has a video to show (Stream first, YouTube as fallback). */
export const hasVideo = (lib: { stream_uid?: string | null; video_url?: string | null } | null | undefined) =>
  !!(lib?.stream_uid || youtubeId(lib?.video_url));

/** Signed playback token from the stream-token edge function; cached a little under its 6-hour life. */
export const useStreamToken = (uid: string | null | undefined, enabled = true) =>
  useQuery({
    queryKey: ['stream_token', uid],
    enabled: !!uid && enabled,
    staleTime: 5 * 60 * 60 * 1000,
    gcTime: 5 * 60 * 60 * 1000,
    retry: 1,
    queryFn: async () => {
      const { data, error } = await supabase.functions.invoke('stream-token', { body: { uid } });
      if (error || !data?.token) throw new Error(data?.error ?? 'Video not available right now.');
      return data.token as string;
    },
  });

interface Props {
  lib: { name: string; stream_uid?: string | null; video_url?: string | null };
  autoplay?: boolean;
  className?: string;
}

/** The player itself, 16:9. Stream videos loop muted like a demo; members can unmute. */
export const ExerciseVideo = ({ lib, autoplay = false, className = '' }: Props) => {
  const { data: token, isError } = useStreamToken(lib.stream_uid);
  const yt = youtubeId(lib.video_url);

  if (lib.stream_uid) {
    if (isError) return <div className={`flex aspect-video items-center justify-center bg-foreground/90 text-[13px] text-background/70 ${className}`}>Video not available right now</div>;
    if (!token) return <div className={`aspect-video animate-pulse bg-foreground/80 ${className}`} />;
    const params = new URLSearchParams({ loop: 'true', muted: 'true', preload: 'auto', ...(autoplay ? { autoplay: 'true' } : {}) });
    return (
      <div className={`aspect-video ${className}`}>
        <iframe
          title={`${lib.name} demo`}
          src={`${STREAM_HOST}/${token}/iframe?${params}`}
          className="h-full w-full"
          style={{ border: 'none' }}
          allow="accelerometer; gyroscope; autoplay; encrypted-media; picture-in-picture"
          allowFullScreen
        />
      </div>
    );
  }
  if (yt) {
    return (
      <div className={`aspect-video ${className}`}>
        <iframe title={`${lib.name} demo`} src={`https://www.youtube-nocookie.com/embed/${yt}${autoplay ? '?autoplay=1' : ''}`} className="h-full w-full" allow="autoplay; encrypted-media; picture-in-picture" allowFullScreen />
      </div>
    );
  }
  return null;
};

/** Poster with a play button; loads the player (and the signed token) only when tapped. */
export const ExerciseVideoPoster = ({ lib }: { lib: Props['lib'] }) => {
  const [playing, setPlaying] = useState(false);
  const yt = youtubeId(lib.video_url);
  if (!hasVideo(lib)) return null;
  if (playing) return <ExerciseVideo lib={lib} autoplay />;
  return (
    <button onClick={() => setPlaying(true)} aria-label={`Play ${lib.name} demo`} className="relative block aspect-video w-full bg-foreground">
      {!lib.stream_uid && yt && <img src={`https://i.ytimg.com/vi/${yt}/hqdefault.jpg`} alt="" className="h-full w-full object-cover opacity-80" loading="lazy" />}
      <span className="absolute inset-0 flex items-center justify-center"><Play className="h-10 w-10 text-background" strokeWidth={1.2} /></span>
    </button>
  );
};
