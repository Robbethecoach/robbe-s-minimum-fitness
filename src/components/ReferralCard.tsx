import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Check, Copy, Share2 } from 'lucide-react';
import { callFunction } from '@/lib/functions';
import { euros } from '@/lib/membership';

interface Referral {
  code: string;
  freeDays: number;
  creditCents: number;
  plan: string | null;
  joined: number;
  paying: number;
  earnedCents: number;
}

/** "Invite a friend": personal link, share button and what it has earned so far. */
const ReferralCard = () => {
  const [copied, setCopied] = useState(false);
  const { data, isLoading, error } = useQuery({
    queryKey: ['my-referral'],
    queryFn: () => callFunction<Referral>('my-referral', {}),
    staleTime: 60_000,
  });

  if (isLoading) return <div className="mt-6 h-40 animate-pulse rounded-xl border border-border bg-card" />;
  if (error || !data) return null;

  const url = `${window.location.origin}/invite/${data.code}`;
  const text = `I train with Generalist Fitness by robbethecoach. Here's a free month for you:`;
  const canShare = typeof navigator !== 'undefined' && !!navigator.share;

  const copy = async () => {
    await navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };
  const share = async () => {
    try {
      await navigator.share({ title: 'Generalist Fitness', text, url });
    } catch {
      /* closed the share sheet */
    }
  };

  return (
    <section className="mt-6 rounded-xl border border-border bg-card p-6">
      <p className="text-[12px] tracking-[0.08em] uppercase font-medium">Invite a friend</p>
      <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
        Your friend gets <span className="text-foreground">{data.freeDays} days free</span>. When they start their membership,
        you get <span className="text-foreground">half a month off</span> your next payment, for every friend
        {data.plan ? <> ({euros(data.creditCents)} on your plan).</> : <> ({euros(data.creditCents)} on the 4-weekly plan).</>}
      </p>
      <div className="mt-4 flex items-center gap-2 rounded-lg border border-border bg-background px-3 py-2.5">
        <span className="min-w-0 flex-1 truncate text-[13px]">{url.replace(/^https?:\/\//, '')}</span>
        <button onClick={copy} className="flex shrink-0 items-center gap-1.5 text-[11px] uppercase tracking-[0.06em]">
          {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}{copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      {canShare && (
        <button onClick={share} className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-foreground/60 px-4 py-3 text-[12px] font-medium uppercase tracking-[0.08em]">
          <Share2 className="h-4 w-4" strokeWidth={1.5} /> Share
        </button>
      )}
      {data.joined > 0 && (
        <p className="mt-4 text-[12px] text-muted-foreground">
          {data.joined} {data.joined === 1 ? 'friend' : 'friends'} joined · {data.paying} started
          {data.earnedCents > 0 ? ` · ${euros(data.earnedCents)} earned` : ''}
        </p>
      )}
    </section>
  );
};

export default ReferralCard;
