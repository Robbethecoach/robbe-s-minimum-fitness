import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { format } from 'date-fns';
import { Check } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useWeekPlan } from '@/hooks/useWeekPlan';
import { useChainStreak } from '@/hooks/useChainStreak';
import { SESSION_NAMES, STRENGTH_SESSIONS } from '@/lib/allocation';
import { SESSION_MINUTES, nextSession, todayNotes } from '@/lib/today';
import InstallCard from '@/components/InstallCard';
import { useRunningPlan } from '@/hooks/useRunningPlan';
import { formatPace } from '@/lib/zones';

/** /today — the member's home: today's session, the week at a glance, a few plan notes. */
const Today = () => {
  const { user, profile, activeBlock, plan, currentWeek, target, hasRunTest, week, weekStart, isCompleted } = useWeekPlan();
  const { data: streak } = useChainStreak();
  const running = useRunningPlan();
  const todayDate = format(new Date(), 'yyyy-MM-dd');

  const { data: checkinDone } = useQuery({
    queryKey: ['checkin_this_week', user?.id, weekStart.toISOString()],
    queryFn: async () => {
      const { count } = await supabase
        .from('weekly_checkins')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', user!.id)
        .gte('created_at', weekStart.toISOString());
      return (count ?? 0) > 0;
    },
    enabled: !!user,
  });

  if (profile === undefined || (activeBlock === undefined && !!profile?.onboarding_completed)) {
    return <div className="min-h-screen px-6 pt-24"><p className="mx-auto max-w-lg text-[13px] text-muted-foreground">Loading your week…</p></div>;
  }

  if (profile === null || (profile && !profile.onboarding_completed)) {
    return (
      <div className="min-h-screen px-6 pb-28 pt-24">
        <div className="mx-auto max-w-lg">
          <h1 className="font-serif italic text-4xl">Welcome</h1>
          <p className="mt-4 text-[15px] text-muted-foreground">Your plan is built from a short setup: your focus, your days and a few health questions. About 3 minutes.</p>
          <Link to="/onboarding" className="mt-8 inline-block rounded-lg bg-primary px-8 py-[14px] text-[13px] font-medium uppercase tracking-[0.08em] text-primary-foreground">
            Finish my setup
          </Link>
        </div>
      </div>
    );
  }

  if (profile && week.length === 0) {
    return (
      <div className="min-h-screen px-6 pb-28 pt-24">
        <div className="mx-auto max-w-lg">
          <h1 className="font-serif italic text-4xl">No training days yet</h1>
          <p className="mt-4 text-[15px] text-muted-foreground">Pick the days you train in your setup and your week appears here.</p>
          <Link to="/onboarding" className="mt-8 inline-block rounded-lg bg-primary px-8 py-[14px] text-[13px] font-medium uppercase tracking-[0.08em] text-primary-foreground">
            Pick my days
          </Link>
        </div>
      </div>
    );
  }

  const slot = week.find((w) => w.date === todayDate);
  const next = nextSession(week, todayDate);
  const run = slot?.session === 'RUN' ? running.sessionFor(slot.day) : null;
  const doneOn = (w: { session: string | null; view: Parameters<typeof isCompleted>[0]; date: string }) =>
    w.session === 'RUN' ? !!running.loggedOn(w.date) : isCompleted(w.view, w.date);
  const done = slot ? doneOn(slot) : false;
  const conditioningPlanned = week.some((w) => w.session && ['E', 'F', 'RUN'].includes(w.session));
  const notes = todayNotes({
    weekInBlock: currentWeek,
    isDeload: target.isDeload,
    hasBlock: !!activeBlock,
    needsTest: conditioningPlanned && !hasRunTest,
    weekday: new Date().getDay(),
    checkinDoneThisWeek: !!checkinDone,
  });
  const doneCount = week.filter((w) => w.session && doneOn(w)).length;
  const plannedCount = week.filter((w) => w.session).length;

  return (
    <div className="min-h-screen px-6 pb-28 pt-20 md:pt-24">
      <div className="mx-auto max-w-lg">
        <p className="text-[12px] uppercase tracking-[0.12em] text-muted-foreground">{format(new Date(), 'EEEE d MMMM')}</p>
        <p className="mt-1 text-[13px] text-muted-foreground">
          Block {activeBlock?.block_number ?? plan?.block_number ?? 1} · week {currentWeek} · {target.isDeload ? 'deload' : target.label}
        </p>

        <InstallCard />

        {/* Today's session */}
        <section className="mt-6 rounded-2xl border border-border bg-card p-6">
          {slot?.session ? (
            <>
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-[11px] uppercase tracking-[0.12em] text-muted-foreground">Today</p>
                  <h1 className="mt-1 font-serif italic text-4xl">{run ? run.title : slot.view?.title ?? SESSION_NAMES[slot.session]}</h1>
                  <p className="mt-2 text-[13px] text-muted-foreground">
                    {run
                      ? `${run.minutes} min${run.km ? ` · ~${run.km} km` : ''}${run.pace ? ` · zone ${run.zone} ${formatPace(run.pace.fast)}–${formatPace(run.pace.slow)} /km` : ''}`
                      : `Session ${slot.session === 'RUN' ? 'run' : slot.session} · ${SESSION_MINUTES[slot.session]}`}
                    {STRENGTH_SESSIONS.includes(slot.session) && !target.isDeload ? ` · stop ${target.rirMain} reps before failure on main lifts` : ''}
                  </p>
                </div>
                {done && <span className="flex items-center gap-1 rounded-full bg-accent/15 px-3 py-1 text-[12px] text-accent"><Check className="h-3.5 w-3.5" /> Done</span>}
              </div>
              {slot.view || run ? (
                <Link
                  to={`/move?day=${slot.date}`}
                  className={`mt-6 block rounded-lg px-6 py-[14px] text-center text-[13px] font-medium uppercase tracking-[0.08em] ${done ? 'border border-border text-foreground' : 'bg-primary text-primary-foreground'}`}
                >
                  {done ? 'View session' : 'Start session'}
                </Link>
              ) : (
                <p className="mt-6 text-[13px] text-muted-foreground">
                  {slot.session === 'RUN' ? (running.needsIntake ? 'Answer five running questions in Move to get your plan.' : 'Your running plan is on its way.') : "This session isn't uploaded yet for this week."}
                </p>
              )}
            </>
          ) : (
            <>
              <p className="text-[11px] uppercase tracking-[0.12em] text-muted-foreground">Today</p>
              <h1 className="mt-1 font-serif italic text-4xl">Rest day</h1>
              <p className="mt-2 text-[14px] text-muted-foreground">A 20 to 30 minute walk keeps you moving without taking from recovery.</p>
              {next && (
                <p className="mt-4 text-[13px]">
                  Next: <span className="font-medium">{next.day} · {next.view?.title ?? (next.session ? SESSION_NAMES[next.session] : '')}</span>
                </p>
              )}
            </>
          )}
        </section>

        {/* Plan notes */}
        {notes.length > 0 && (
          <section className="mt-4 space-y-2">
            {notes.map((n) => (
              <Link key={n.key} to={n.to} className="flex items-center justify-between gap-3 rounded-xl bg-secondary px-4 py-3 text-[14px]">
                <span>{n.text}</span>
                <span aria-hidden="true" className="text-muted-foreground">→</span>
              </Link>
            ))}
          </section>
        )}

        {/* The week */}
        <section className="mt-8">
          <div className="mb-3 flex items-baseline justify-between">
            <h2 className="text-[12px] font-medium uppercase tracking-[0.08em]">This week</h2>
            <span className="text-[12px] text-muted-foreground">{doneCount} of {plannedCount} done</span>
          </div>
          <div className="grid grid-cols-7 gap-1.5">
            {week.map((w) => {
              const isDone = w.session ? doneOn(w) : false;
              const isToday = w.date === todayDate;
              return (
                <Link
                  key={w.date}
                  to={w.view || w.session === 'RUN' ? `/move?day=${w.date}` : '/move'}
                  className={`flex flex-col items-center gap-1 rounded-lg py-2 ${isToday ? 'bg-primary text-primary-foreground' : 'bg-card'}`}
                >
                  <span className={`text-[11px] ${isToday ? 'opacity-80' : 'text-muted-foreground'}`}>{w.day.slice(0, 2)}</span>
                  <span className="font-serif text-lg leading-none">{w.session ? (w.session === 'RUN' ? 'R' : w.session) : '·'}</span>
                  <span className="h-3.5">{isDone && <Check className="h-3.5 w-3.5" strokeWidth={2.5} />}</span>
                </Link>
              );
            })}
          </div>
        </section>

        {/* Chain */}
        <Link to="/chain" className="mt-8 flex items-center justify-between rounded-xl border border-border px-4 py-3.5">
          <span>
            <span className="block text-[11px] uppercase tracking-[0.12em] text-muted-foreground">The chain</span>
            <span className="block text-[15px]">{streak ? `${streak} day${streak === 1 ? '' : 's'} in a row` : 'Start your chain today'}</span>
          </span>
          <span aria-hidden="true">→</span>
        </Link>
      </div>
    </div>
  );
};

export default Today;
