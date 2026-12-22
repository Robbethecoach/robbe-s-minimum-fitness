import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { format, parseISO } from 'date-fns';
import { ArrowLeft, Check, FileUp } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { formatPace } from '@/lib/zones';
import { clock, parseRunFile } from '@/lib/runFile';
import type { RunSession, RunWeek } from '@/lib/running';
import type { RunLog, RunningPlanRow } from '@/hooks/useRunningPlan';
import AiLabel from '@/components/AiLabel';

const label = 'text-[12px] font-medium uppercase tracking-[0.08em] text-muted-foreground';
const input = 'w-full rounded-lg border border-border bg-card px-4 py-3 text-sm focus:outline-none focus:ring-1 focus:ring-foreground/30';
const TYPE_LABEL: Record<RunSession['type'], string> = { easy: 'Easy', long: 'Long run', tempo: 'Tempo', intervals: 'Intervals' };

/** One line for lists: "Tempo · 45 min · ~9 km". */
export const runSummary = (s: RunSession) => `${s.title || TYPE_LABEL[s.type]} · ${s.minutes} min${s.km ? ` · ~${s.km} km` : ''}`;

const paceText = (s: RunSession) => (s.pace ? `${formatPace(s.pace.fast)}–${formatPace(s.pace.slow)} /km` : null);
const hrText = (s: RunSession) => (s.hr ? `${s.hr.low ?? '<'}${s.hr.low && s.hr.high ? '–' : ''}${s.hr.high ?? '+'} bpm` : null);

const parseTime = (v: string): number | null => {
  const t = v.trim();
  if (!t) return null;
  const parts = t.split(/[:.]/).map(Number);
  if (parts.some((n) => !Number.isFinite(n))) return null;
  if (parts.length === 1) return Math.round(parts[0] * 60); // minutes
  if (parts.length === 2) return parts[0] * 60 + parts[1]; // mm:ss
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return null;
};

/** The few running questions, asked once when a running goal meets a 30-minute test. */
export const RunningIntake = ({ userId, goalLabel, onSaved }: { userId: string; goalLabel: string; onSaved: () => void }) => {
  const [f, setF] = useState({ race_date: '', goal_time: '', km: '', years: '', other: '' });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const set = (k: keyof typeof f, v: string) => setF((p) => ({ ...p, [k]: v }));

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const km = Number(f.km.replace(',', '.'));
    const years = Number((f.years || '0').replace(',', '.'));
    // Goal time as h:mm (or h:mm:ss): "1:45" = 1 h 45.
    const gp = f.goal_time.trim().split(':').map(Number);
    const goalSec = f.goal_time.trim() && gp.every(Number.isFinite) && gp.length >= 2 ? gp[0] * 3600 + gp[1] * 60 + (gp[2] ?? 0) : null;
    if (!f.km.trim() || !(km >= 0 && km <= 250)) return setError('How many km do you run a week now? 0 is fine.');
    if (!(years >= 0 && years <= 80)) return setError('Years of running looks off.');
    if (f.goal_time.trim() && !(goalSec && goalSec >= 600 && goalSec <= 36000)) return setError('Goal time as h:mm, e.g. 1:45 or 0:48.');
    setSaving(true);
    const { error: err } = await supabase.from('running_intake').upsert({
      user_id: userId, race_date: f.race_date || null, goal_time_sec: goalSec, km_per_week: km, years_running: years,
      other_sports: f.other.trim().slice(0, 300) || null, updated_at: new Date().toISOString(),
    });
    setSaving(false);
    if (err) return setError('Could not save. Try again.');
    onSaved();
  };

  return (
    <form onSubmit={save} className="mb-10 rounded-2xl border border-border bg-card p-5">
      <p className="font-serif italic text-2xl">Your running plan</p>
      <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">Five questions for your {goalLabel} plan. Paces come from your 30-minute test.</p>
      <div className="mt-5 grid grid-cols-2 gap-3">
        <label><span className={label}>Race date</span><input type="date" className={`${input} mt-2`} value={f.race_date} onChange={(e) => set('race_date', e.target.value)} /></label>
        <label><span className={label}>Goal time</span><input className={`${input} mt-2`} placeholder="h:mm, optional" value={f.goal_time} onChange={(e) => set('goal_time', e.target.value)} /></label>
        <label><span className={label}>Km a week now</span><input inputMode="decimal" className={`${input} mt-2`} placeholder="20" value={f.km} onChange={(e) => set('km', e.target.value)} /></label>
        <label><span className={label}>Years running</span><input inputMode="decimal" className={`${input} mt-2`} placeholder="3" value={f.years} onChange={(e) => set('years', e.target.value)} /></label>
      </div>
      <label className="mt-3 block"><span className={label}>Other sports (optional)</span><input className={`${input} mt-2`} placeholder="e.g. padel twice a week" value={f.other} onChange={(e) => set('other', e.target.value)} /></label>
      {error && <p className="mt-3 text-[13px] text-destructive">{error}</p>}
      <button disabled={saving} className="mt-5 w-full rounded-lg bg-primary px-6 py-3 text-[13px] font-medium uppercase tracking-[0.08em] text-primary-foreground disabled:opacity-60">
        {saving ? 'Saving…' : 'Build my plan'}
      </button>
    </form>
  );
};

/** One run: what to do, at which pace and heart rate, and logging it. */
export const RunDetail = ({
  userId, date, day, session, week, plan, logged, onBack,
}: { userId: string; date: string; day: string; session: RunSession; week: RunWeek; plan: RunningPlanRow; logged: RunLog | null; onBack: () => void }) => {
  const qc = useQueryClient();
  const [f, setF] = useState({ km: '', time: '', hr: '', feel: 3 });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const [imported, setImported] = useState('');

  const importFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // the same file can be picked again
    if (!file) return;
    setError('');
    setImported('');
    try {
      const run = await parseRunFile(await file.arrayBuffer());
      setF((p) => ({ ...p, km: run.km ? String(run.km) : '', time: run.seconds ? clock(run.seconds) : '', hr: run.avgHr ? String(run.avgHr) : '' }));
      const other = run.start && format(run.start, 'yyyy-MM-dd') !== date;
      setImported(other
        ? `This run is from ${format(run.start!, 'EEE d MMM')}. It will be saved on ${format(parseISO(date), 'EEE d MMM')}.`
        : 'Filled in from your file. Check it, pick how it felt, then tap Done.');
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const km = f.km.trim() ? Number(f.km.replace(',', '.')) : null;
    const sec = parseTime(f.time);
    const hr = f.hr.trim() ? Number(f.hr) : null;
    if (km != null && !(km > 0 && km < 300)) return setError('Distance in km.');
    if (f.time.trim() && !(sec && sec > 0)) return setError('Time as minutes or h:mm:ss.');
    if (hr != null && !(hr >= 40 && hr <= 230)) return setError('Average heart rate between 40 and 230.');
    setSaving(true);
    const { error: err } = await supabase.from('run_logs').insert({
      user_id: userId, run_date: date, plan_id: plan.id, session_type: session.type,
      distance_km: km, duration_sec: sec, avg_hr: hr, feel: f.feel,
    });
    setSaving(false);
    if (err) return setError('Could not save. Try again.');
    qc.invalidateQueries({ queryKey: ['run_logs'] });
    onBack();
  };

  const pace = paceText(session);
  const hr = hrText(session);
  return (
    <div className="min-h-screen px-6 pb-28 pt-20 md:pt-24">
      <div className="mx-auto max-w-lg">
        <button onClick={onBack} className="inline-flex items-center gap-2 text-[12px] font-medium uppercase tracking-[0.08em] text-muted-foreground">
          <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.5} /> Week
        </button>
        <p className="mt-6 text-[12px] uppercase tracking-[0.12em] text-muted-foreground">{day} · week {week.week} · {week.kind}</p>
        <h1 className="mt-1 font-serif italic text-4xl">{session.title || TYPE_LABEL[session.type]}</h1>
        <p className="mt-2 text-[14px] text-muted-foreground">{session.minutes} min{session.km ? ` · about ${session.km} km` : ''}</p>

        <section className="mt-6 rounded-2xl border border-border bg-card p-5">
          <p className={label}>How to run it</p>
          <p className="mt-2 text-[15px] leading-relaxed">{session.structure}</p>
          <div className="mt-4 grid grid-cols-2 gap-3">
            <div className="rounded-lg border border-border p-3">
              <p className="text-[11px] uppercase tracking-[0.08em] text-muted-foreground">Zone {session.zone} pace</p>
              <p className="mt-1 text-[15px]">{pace ?? '–'}</p>
            </div>
            <div className="rounded-lg border border-border p-3">
              <p className="text-[11px] uppercase tracking-[0.08em] text-muted-foreground">Heart rate</p>
              <p className="mt-1 text-[15px]">{hr ?? 'Talk test'}</p>
            </div>
          </div>
          {session.type !== 'easy' && session.type !== 'long' && (
            <p className="mt-3 text-[12px] text-muted-foreground">Warm-up and cool-down are zone 2. The pace above is for the main set.</p>
          )}
        </section>

        <p className="mt-4 flex items-start gap-2 text-[13px] leading-relaxed text-muted-foreground">
          {plan.source === 'ai' && <AiLabel className="shrink-0" />}
          <span>{week.focus}</span>
        </p>

        {logged ? (
          <section className="mt-6 flex items-center gap-3 rounded-2xl border border-border p-5">
            <Check className="h-5 w-5 text-accent" strokeWidth={2} />
            <p className="text-[14px]">
              Logged{logged.distance_km ? ` · ${logged.distance_km} km` : ''}{logged.duration_sec ? ` · ${Math.round(logged.duration_sec / 60)} min` : ''}{logged.avg_hr ? ` · ${logged.avg_hr} bpm` : ''}
            </p>
          </section>
        ) : (
          <form onSubmit={save} className="mt-6 rounded-2xl border border-border bg-card p-5">
            <p className={label}>Log this run</p>
            {/* No accept filter: iPhones grey out .fit and .tcx when one is set. */}
            <label className="mt-3 flex h-11 cursor-pointer items-center justify-center gap-2 rounded-lg border border-border text-[13px] focus-within:ring-1 focus-within:ring-foreground/30 hover:border-foreground/40">
              <FileUp className="h-4 w-4 text-muted-foreground" strokeWidth={1.5} /> Import from your watch
              <input type="file" className="sr-only" onChange={importFile} />
            </label>
            <p className="mt-2 text-[12px] leading-relaxed text-muted-foreground" role="status">
              {imported || 'Export the run from Garmin, Coros, Polar or Suunto as GPX, TCX or FIT. The file stays on your phone.'}
            </p>
            <div className="mt-3 grid grid-cols-3 gap-3">
              <label><span className="text-[11px] text-muted-foreground">Km</span><input inputMode="decimal" className={`${input} mt-1`} value={f.km} onChange={(e) => setF({ ...f, km: e.target.value })} /></label>
              <label><span className="text-[11px] text-muted-foreground">Time</span><input className={`${input} mt-1`} placeholder="45 or 45:30" value={f.time} onChange={(e) => setF({ ...f, time: e.target.value })} /></label>
              <label><span className="text-[11px] text-muted-foreground">Avg HR</span><input inputMode="numeric" className={`${input} mt-1`} value={f.hr} onChange={(e) => setF({ ...f, hr: e.target.value })} /></label>
            </div>
            <p className="mt-4 text-[11px] text-muted-foreground">How did it feel?</p>
            <div className="mt-2 grid grid-cols-5 gap-2">
              {[1, 2, 3, 4, 5].map((n) => (
                <button key={n} type="button" onClick={() => setF({ ...f, feel: n })}
                  className={`rounded-lg border py-2 text-[13px] ${f.feel === n ? 'border-primary bg-primary text-primary-foreground' : 'border-border'}`}>
                  {['Awful', 'Hard', 'OK', 'Good', 'Great'][n - 1]}
                </button>
              ))}
            </div>
            {error && <p className="mt-3 text-[13px] text-destructive">{error}</p>}
            <button disabled={saving} className="mt-5 w-full rounded-lg bg-primary px-6 py-3 text-[13px] font-medium uppercase tracking-[0.08em] text-primary-foreground disabled:opacity-60">
              {saving ? 'Saving…' : 'Done'}
            </button>
          </form>
        )}

        <section className="mt-10">
          <p className={label}>Your running this block</p>
          {plan.plan.summary && <p className="mt-2 text-[13px] leading-relaxed text-muted-foreground">{plan.plan.summary}</p>}
          <div className="mt-3 space-y-2">
            {plan.plan.weeks.map((w) => (
              <div key={w.week} className={`flex items-center justify-between rounded-lg px-4 py-2.5 text-[13px] ${w.week === week.week ? 'bg-primary text-primary-foreground' : 'bg-card'}`}>
                <span>Week {w.week} · {w.kind}</span>
                <span>{w.km} km · {w.sessions.map((s) => TYPE_LABEL[s.type].split(' ')[0].toLowerCase()).join(', ')}</span>
              </div>
            ))}
          </div>
          <p className="mt-3 text-[11px] text-muted-foreground">
            {plan.source === 'ai' ? 'Written by AI within Robbe\'s rules and checked against them by the app.' : 'Built from Robbe\'s rules.'} Pain or injury: stop and see a physio.
          </p>
        </section>
      </div>
    </div>
  );
};
