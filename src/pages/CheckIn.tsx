import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { format, subWeeks } from 'date-fns';
import { supabase } from '@/integrations/supabase/client';
import { useWeekPlan } from '@/hooks/useWeekPlan';
import { useRunningPlan } from '@/hooks/useRunningPlan';

interface CheckinRow {
  id: string;
  created_at: string;
  sleep_quality: number;
  energy_levels: number;
  stress_level: number | null;
  nutrition_adherence: number;
  workouts_completed: number;
  pain: boolean;
  weight_kg: number | null;
  waist_cm: number | null;
}

const SCALES = [
  { key: 'sleep', label: 'Sleep', low: 'poor', high: 'great' },
  { key: 'energy', label: 'Energy', low: 'flat', high: 'full' },
  { key: 'stress', label: 'Stress', low: 'calm', high: 'a lot' },
  { key: 'food', label: 'Eating to plan', low: 'off', high: 'on track' },
] as const;
type ScaleKey = (typeof SCALES)[number]['key'];

const avg = (xs: (number | null)[]) => {
  const v = xs.filter((x): x is number => x != null);
  return v.length ? Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 10) / 10 : null;
};

/** /check-in — one minute at the end of the week, then the weekly overview. */
const CheckIn = () => {
  const queryClient = useQueryClient();
  const { user, week, weekStart, isCompleted } = useWeekPlan();
  const running = useRunningPlan();
  const [scores, setScores] = useState<Record<ScaleKey, number>>({ sleep: 6, energy: 6, stress: 5, food: 6 });
  const [pain, setPain] = useState<boolean | null>(null);
  const [painDetail, setPainDetail] = useState('');
  const [hard, setHard] = useState('');
  const [weight, setWeight] = useState('');
  const [waist, setWaist] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(false);

  const { data: history = [] } = useQuery({
    queryKey: ['checkins', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('weekly_checkins')
        .select('id, created_at, sleep_quality, energy_levels, stress_level, nutrition_adherence, workouts_completed, pain, weight_kg, waist_cm')
        .eq('user_id', user!.id)
        .gte('created_at', subWeeks(new Date(), 12).toISOString())
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data as CheckinRow[];
    },
    enabled: !!user,
  });

  const doneThisWeek = history.find((h) => new Date(h.created_at) >= weekStart);
  const planned = week.filter((w) => w.session).length;
  const done = week.filter((w) => w.session && (w.session === 'RUN' ? !!running.loggedOn(w.date) : isCompleted(w.view, w.date))).length;

  const num = (v: string, min: number, max: number) => {
    const n = Number(v.replace(',', '.'));
    return v.trim() && Number.isFinite(n) && n >= min && n <= max ? n : null;
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setError('');
    if (pain === null) return setError('Answer the pain question.');
    if (weight.trim() && num(weight, 20, 400) === null) return setError('Weight should be in kg, between 20 and 400.');
    if (waist.trim() && num(waist, 30, 250) === null) return setError('Waist should be in cm, between 30 and 250.');
    setSaving(true);
    const { error: insertError } = await supabase.from('weekly_checkins').insert({
      user_id: user.id,
      sleep_quality: scores.sleep,
      energy_levels: scores.energy,
      stress_level: scores.stress,
      nutrition_adherence: scores.food,
      workouts_completed: Math.min(7, done),
      pain,
      pain_detail: pain ? painDetail.trim().slice(0, 500) || null : null,
      hard_this_week: hard.trim().slice(0, 1000) || null,
      weight_kg: num(weight, 20, 400),
      waist_cm: num(waist, 30, 250),
    });
    if (!insertError && pain) {
      // Escalation is a hard rule: pain goes to a professional, never to a training tweak.
      const { error: flagError } = await supabase.from('escalation_flags').insert({
        user_id: user.id, category: 'pain', source: 'checkin', refer_to: 'physio', detail: painDetail.trim().slice(0, 500) || null,
      });
      if (flagError) console.error('pain flag not saved', flagError); // the check-in itself holds the pain answer
    }
    setSaving(false);
    if (insertError) return setError('Could not save. Try again.');
    setEditing(false);
    await queryClient.invalidateQueries({ queryKey: ['checkins', user.id] });
    await queryClient.invalidateQueries({ queryKey: ['checkin_this_week'] });
  };

  const recent = history.slice(0, 4);
  const weights = history.filter((h) => h.weight_kg != null);
  const weightChange = weights.length >= 2 ? Math.round((weights[0].weight_kg! - weights[weights.length - 1].weight_kg!) * 10) / 10 : null;
  const label = 'text-[12px] font-medium uppercase tracking-[0.08em] text-muted-foreground';
  const input = 'w-full rounded-lg border border-border bg-card px-4 py-3 text-sm focus:outline-none focus:ring-1 focus:ring-foreground/30';
  const showForm = !doneThisWeek || editing;
  const painFlagged = (doneThisWeek?.pain && !editing) || false;

  return (
    <div className="min-h-screen px-6 pb-28 pt-20 md:pt-24">
      <div className="mx-auto max-w-lg">
        <p className="text-[12px] uppercase tracking-[0.12em] text-muted-foreground">Week of {format(weekStart, 'd MMMM')}</p>
        <h1 className="mt-1 font-serif italic text-4xl md:text-5xl">Check-in</h1>

        <section className="mt-6 grid grid-cols-2 gap-3">
          <div className="rounded-xl border border-border bg-card p-4">
            <p className="text-[11px] uppercase tracking-[0.08em] text-muted-foreground">Sessions this week</p>
            <p className="mt-1 text-2xl">{done} <span className="text-base text-muted-foreground">of {planned}</span></p>
          </div>
          <div className="rounded-xl border border-border bg-card p-4">
            <p className="text-[11px] uppercase tracking-[0.08em] text-muted-foreground">Body weight</p>
            <p className="mt-1 text-2xl">
              {weights[0]?.weight_kg ?? '—'}
              {weights[0] && <span className="text-base text-muted-foreground"> kg</span>}
            </p>
            {weightChange !== null && (
              <p className="text-[12px] text-muted-foreground">{weightChange > 0 ? '+' : ''}{weightChange} kg since {format(new Date(weights[weights.length - 1].created_at), 'd MMM')}</p>
            )}
          </div>
        </section>

        {painFlagged && (
          <div className="mt-4 rounded-xl border border-destructive/40 bg-destructive/5 px-4 py-3 text-[14px]">
            You reported pain this week. Have it checked by a physiotherapist or your GP before you train through it. Skip the exercises that hurt until then.
          </div>
        )}

        {showForm ? (
          <form onSubmit={submit} className="mt-8 flex flex-col gap-8">
            {SCALES.map((s) => (
              <div key={s.key}>
                <div className="mb-3 flex items-baseline justify-between">
                  <span className={label}>{s.label}</span>
                  <span className="text-[13px]">{scores[s.key]}/10</span>
                </div>
                <div className="grid grid-cols-10 gap-1" role="radiogroup" aria-label={s.label}>
                  {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
                    <button
                      key={n} type="button" role="radio" aria-checked={scores[s.key] === n} aria-label={`${s.label} ${n}`}
                      onClick={() => setScores((p) => ({ ...p, [s.key]: n }))}
                      className={`h-9 rounded-md text-[12px] ${scores[s.key] >= n ? 'bg-accent text-accent-foreground' : 'bg-card border border-border text-muted-foreground'}`}
                    >
                      {n}
                    </button>
                  ))}
                </div>
                <div className="mt-1 flex justify-between text-[11px] text-muted-foreground"><span>{s.low}</span><span>{s.high}</span></div>
              </div>
            ))}

            <div>
              <span className={label}>Any pain this week?</span>
              <div className="mt-3 flex gap-2">
                {[false, true].map((v) => (
                  <button key={String(v)} type="button" onClick={() => setPain(v)} aria-pressed={pain === v}
                    className={`rounded-full border px-5 py-2 text-[13px] ${pain === v ? 'border-foreground bg-foreground text-background' : 'border-border text-muted-foreground'}`}>
                    {v ? 'Yes' : 'No'}
                  </button>
                ))}
              </div>
              {pain && (
                <div className="mt-3 space-y-3">
                  <textarea value={painDetail} onChange={(e) => setPainDetail(e.target.value)} rows={2} className={`${input} resize-none`} placeholder="Where, and when does it hurt?" />
                  <p className="rounded-lg bg-destructive/5 px-3 py-2 text-[13px]">Pain is one for a physiotherapist or your GP, not for a training tweak. Have it checked before you train through it.</p>
                </div>
              )}
            </div>

            <div>
              <span className={label}>What felt hard? (optional)</span>
              <textarea value={hard} onChange={(e) => setHard(e.target.value)} rows={3} className={`${input} mt-3 resize-none`} placeholder="A session, sleep, work, food…" />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className={label}>Weight, kg (optional)
                <input inputMode="decimal" value={weight} onChange={(e) => setWeight(e.target.value)} className={`${input} mt-2 normal-case tracking-normal`} />
              </label>
              <label className={label}>Waist, cm (optional)
                <input inputMode="decimal" value={waist} onChange={(e) => setWaist(e.target.value)} className={`${input} mt-2 normal-case tracking-normal`} />
              </label>
            </div>

            {error && <p className="text-sm text-destructive">{error}</p>}
            <button type="submit" disabled={saving}
              className="rounded-lg bg-primary px-8 py-[14px] text-[13px] font-medium uppercase tracking-[0.08em] text-primary-foreground disabled:opacity-40">
              {saving ? 'Saving…' : 'Save check-in'}
            </button>
          </form>
        ) : (
          <div className="mt-8 rounded-xl border border-border bg-card p-5">
            <p className="font-serif italic text-2xl">Done for this week</p>
            <p className="mt-1 text-[14px] text-muted-foreground">Saved {format(new Date(doneThisWeek!.created_at), 'EEEE d MMMM')}. Next check-in from Saturday.</p>
            <button onClick={() => setEditing(true)} className="mt-3 text-[13px] underline underline-offset-2">Add another check-in</button>
          </div>
        )}

        {recent.length > 0 && (
          <section className="mt-10">
            <h2 className="mb-3 text-[12px] font-medium uppercase tracking-[0.08em]">Last {recent.length} weeks</h2>
            <div className="grid grid-cols-4 gap-2 text-center">
              {[
                { t: 'Sleep', v: avg(recent.map((r) => r.sleep_quality)) },
                { t: 'Energy', v: avg(recent.map((r) => r.energy_levels)) },
                { t: 'Stress', v: avg(recent.map((r) => r.stress_level)) },
                { t: 'Sessions', v: avg(recent.map((r) => r.workouts_completed)) },
              ].map((x) => (
                <div key={x.t} className="rounded-lg bg-card py-3">
                  <p className="text-[11px] text-muted-foreground">{x.t}</p>
                  <p className="text-lg">{x.v ?? '—'}</p>
                </div>
              ))}
            </div>
            <p className="mt-2 text-[12px] text-muted-foreground">Averages. Sessions per week, the others out of 10.</p>
          </section>
        )}

        <Link to="/today" className="mt-10 inline-block text-[13px] text-muted-foreground underline underline-offset-2">Back to today</Link>
      </div>
    </div>
  );
};

export default CheckIn;
