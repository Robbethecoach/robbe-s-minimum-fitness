import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { format, parseISO } from 'date-fns';
import { ChevronLeft } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { useFoodFlag } from '@/hooks/useFuel';
import { callFunction } from '@/lib/functions';
import { mondayOf } from '@/lib/fuel';
import AiLabel from '@/components/AiLabel';
import { FoodReferralCard } from './Fuel';

interface Review {
  id: string;
  week_start: string;
  verdict: string;
  numbers: { days_logged?: number; meals_logged?: number; avg_kcal?: number | null; avg_protein?: number | null; avg_fibre?: number | null; target_kcal?: number | null; target_protein?: number | null; target_fibre?: number | null };
  worked: string[];
  went_wrong: string[];
  focus: string;
  adjustment: string | null;
  habits_only: boolean;
  seen_at: string | null;
}

const label = 'text-[12px] font-medium uppercase tracking-[0.08em] text-muted-foreground';

/** /fuel/review — the weekly Fuel review (AI, labelled "Fuel coach"), latest first. */
const FuelReview = () => {
  const { user } = useAuth();
  const qc = useQueryClient();
  const { data: flagged } = useFoodFlag();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);

  const { data: reviews = [], isLoading } = useQuery({
    queryKey: ['fuel_reviews', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase.from('fuel_reviews').select('*').eq('user_id', user!.id).order('week_start', { ascending: false }).limit(12);
      if (error) throw error;
      return data as unknown as Review[];
    },
    enabled: !!user,
  });

  const latest = reviews[0];
  useEffect(() => {
    if (latest && !latest.seen_at) {
      supabase.from('fuel_reviews').update({ seen_at: new Date().toISOString() }).eq('id', latest.id).then(() => qc.invalidateQueries({ queryKey: ['fuel_review_unseen'] }));
    }
  }, [latest, qc]);

  const thisWeek = mondayOf(new Date());
  const hasThisWeek = reviews.some((r) => r.week_start === thisWeek);

  const runNow = async () => {
    setBusy(true); setError('');
    try {
      await callFunction('fuel-review', { week: 'current' });
      await qc.invalidateQueries({ queryKey: ['fuel_reviews', user!.id] });
    } catch (e) {
      setError((e as Error).message === 'ai_not_configured' ? 'Reviews are not switched on yet.' : 'Log a few meals first, then try again.');
    }
    setBusy(false);
  };

  const Card = ({ r, full }: { r: Review; full: boolean }) => (
    <article className="rounded-xl border border-border bg-card p-5">
      <div className="flex items-center justify-between">
        <p className={label}>Week of {format(parseISO(r.week_start), 'd MMM')}</p>
        <span className="flex items-center gap-2 text-[11px] text-muted-foreground">Fuel coach <AiLabel /></span>
      </div>
      <p className="mt-3 font-serif italic text-2xl leading-snug">{r.verdict}</p>
      {full && (
        <>
          {!r.habits_only && r.numbers.days_logged != null && (
            <div className="mt-5 grid grid-cols-3 gap-2 text-center">
              {[
                ['Protein', r.numbers.avg_protein, r.numbers.target_protein, 'g'],
                ['Fibre', r.numbers.avg_fibre, r.numbers.target_fibre, 'g'],
                ['Energy', r.numbers.avg_kcal, r.numbers.target_kcal, 'kcal'],
              ].map(([k, v, t, u]) => (
                <div key={k as string} className="rounded-lg border border-border p-2.5">
                  <p className="text-[11px] uppercase tracking-[0.08em] text-muted-foreground">{k}</p>
                  <p className="mt-1 text-[15px]">{v ?? '–'}<span className="text-[11px] text-muted-foreground"> / {t ?? '–'} {u}</span></p>
                </div>
              ))}
              <p className="col-span-3 text-[11px] text-muted-foreground">Average per logged day · {r.numbers.days_logged} days, {r.numbers.meals_logged} meals logged</p>
            </div>
          )}
          {r.worked.length > 0 && (
            <div className="mt-5">
              <p className={label}>What worked</p>
              <ul className="mt-2 space-y-1.5 text-[14px] leading-relaxed">{r.worked.map((w, i) => <li key={i}>— {w}</li>)}</ul>
            </div>
          )}
          {r.went_wrong.length > 0 && (
            <div className="mt-5">
              <p className={label}>Where it slipped</p>
              <ul className="mt-2 space-y-1.5 text-[14px] leading-relaxed">{r.went_wrong.map((w, i) => <li key={i}>— {w}</li>)}</ul>
            </div>
          )}
          <div className="mt-5 rounded-lg bg-primary p-4 text-primary-foreground">
            <p className="text-[11px] uppercase tracking-[0.12em] opacity-80">Focus next week</p>
            <p className="mt-1 text-[15px] leading-relaxed">{r.focus}</p>
          </div>
          {r.adjustment && <p className="mt-4 text-[13px] leading-relaxed"><span className="font-medium">Plan change: </span>{r.adjustment}</p>}
        </>
      )}
    </article>
  );

  return (
    <div className="min-h-screen px-6 pb-28 pt-20 md:pt-24">
      <div className="mx-auto max-w-lg">
        <Link to="/fuel" className="inline-flex items-center gap-1 text-[13px] text-muted-foreground"><ChevronLeft className="h-4 w-4" /> Fuel</Link>
        <h1 className="mt-2 font-serif italic text-4xl md:text-5xl">Weekly review</h1>
        <p className="mt-3 text-[14px] leading-relaxed text-muted-foreground">Every Monday morning, from last week's diary. Written automatically within Robbe's method, not by Robbe.</p>
        {flagged && <div className="mt-6"><FoodReferralCard /></div>}

        <div className="mt-6 space-y-4">
          {isLoading && <p className="text-[13px] text-muted-foreground">Loading…</p>}
          {latest && <Card r={latest} full />}
          {reviews.slice(1).map((r) => (
            <button key={r.id} onClick={() => setOpenId(openId === r.id ? null : r.id)} className="block w-full text-left">
              <Card r={r} full={openId === r.id} />
            </button>
          ))}
          {!isLoading && !reviews.length && <p className="text-[14px] text-muted-foreground">Your first review arrives the Monday after your first logged week.</p>}
        </div>

        {!hasThisWeek && (
          <div className="mt-8">
            <button onClick={runNow} disabled={busy} className="w-full rounded-lg border border-border px-6 py-3 text-[13px] font-medium uppercase tracking-[0.08em] disabled:opacity-60">
              {busy ? 'Writing your review…' : 'Review this week so far'}
            </button>
            {error && <p className="mt-2 text-[13px] text-destructive">{error}</p>}
          </div>
        )}
      </div>
    </div>
  );
};

export default FuelReview;
