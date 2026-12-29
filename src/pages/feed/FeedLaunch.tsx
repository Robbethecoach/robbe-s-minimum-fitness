import { useQuery } from '@tanstack/react-query';
import { format } from 'date-fns';
import { supabase } from '@/integrations/supabase/client';
import { LAUNCH, type LaunchStats, daysUntil, funnel } from '@/lib/launch';
import { BETA } from '@/lib/beta';
import FeedLayout from './FeedLayout';

const PLAN_LABEL: Record<string, string> = {
  'founding-4w': '€49 / 4 weeks', 'founding-6m': '€250 / 6 months', 'regular-4w': '€75 / 4 weeks', 'regular-6m': '€400 / 6 months', 'beta-12w': '€100 / 3 blocks',
};

/** Feed › Launch: the numbers for the Monday review, from waitlist to paying members. */
const FeedLaunch = () => {
  const { data: s, isLoading, error } = useQuery({
    queryKey: ['launch_stats'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('launch_stats');
      if (error) throw error;
      return data as unknown as LaunchStats;
    },
    refetchInterval: 60_000,
  });

  const tile = 'rounded-xl border border-border bg-card p-4';
  const label = 'text-[11px] tracking-[0.08em] uppercase text-muted-foreground';
  const toLaunch = daysUntil(LAUNCH.betaStarts);
  const toClose = daysUntil(LAUNCH.betaEnds);
  const countdown =
    toLaunch > 0 ? `${toLaunch} days until the beta starts (Mon 4 Jan)`
    : toLaunch === 0 ? 'The beta starts today'
    : toClose >= 0 ? `Beta: ${toClose} days left (ends Sun 31 Jan)`
    : 'The beta has ended';

  return (
    <FeedLayout>
      <h1 className="mb-1 mt-1 font-serif text-4xl italic">Launch</h1>
      <p className="mb-6 text-sm text-muted-foreground">{countdown}</p>
      {isLoading && <p className="text-sm text-muted-foreground">Loading…</p>}
      {error && <p className="text-sm text-destructive">Could not load the numbers.</p>}
      {s && (
        <div className="space-y-6">
          {/* Headline numbers */}
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <div className={tile}>
              <p className={label}>Waitlist</p>
              <p className="mt-1 text-2xl">{s.waitlist_confirmed} <span className="text-sm text-muted-foreground">/ {LAUNCH.waitlistTarget}</span></p>
              <p className="text-[12px] text-muted-foreground">+{s.waitlist_last_24h} last 24 h · {s.waitlist_pending} unconfirmed</p>
            </div>
            <div className={tile}>
              <p className={label}>Founding spots</p>
              <p className="mt-1 text-2xl">{s.founding_taken} <span className="text-sm text-muted-foreground">/ {LAUNCH.foundingSpots}</span></p>
              <p className="text-[12px] text-muted-foreground">{s.founding_left} left</p>
            </div>
            <div className={tile}>
              <p className={label}>Beta testers</p>
              <p className="mt-1 text-2xl">{s.beta_testers} <span className="text-sm text-muted-foreground">/ {BETA.seats}</span></p>
              <p className="text-[12px] text-muted-foreground">{s.beta_left} still to give out</p>
            </div>
            <div className={tile}>
              <p className={label}>Weekly active</p>
              <p className="mt-1 text-2xl">
                {s.weekly_active} <span className="text-sm text-muted-foreground">/ {s.with_access}</span>
              </p>
              <p className="text-[12px] text-muted-foreground">
                2+ sessions in 7 days · target {Math.round(LAUNCH.weeklyActiveTarget * 100)}%
                {s.with_access ? ` · now ${Math.round((s.weekly_active / s.with_access) * 100)}%` : ''}
              </p>
            </div>
          </div>

          {/* Funnel */}
          <div className={tile}>
            <p className={label}>From waitlist to plan</p>
            <ul className="mt-4 space-y-3">
              {funnel(s).map((step, i, all) => {
                const max = Math.max(1, ...all.map((x) => x.count));
                return (
                  <li key={step.key} className="grid grid-cols-[minmax(0,11rem)_1fr_auto] items-center gap-3 text-sm">
                    <span className={step.key === 'active' ? 'font-medium' : ''}>{step.label}</span>
                    <span className="h-2.5 rounded-full bg-muted">
                      <span className={`block h-2.5 rounded-full ${step.key === 'active' ? 'bg-accent' : 'bg-foreground/30'}`} style={{ width: `${(step.count / max) * 100}%` }} />
                    </span>
                    <span className="w-24 text-right tabular-nums">
                      {step.count}
                      {step.share !== null && <span className="ml-2 text-[12px] text-muted-foreground">{step.share}%</span>}
                    </span>
                  </li>
                );
              })}
            </ul>
            <p className="mt-3 text-[12px] text-muted-foreground">
              Highlighted: the step that predicts paying. Targets: 50% start, 90% setup, 75% train twice, 50% choose a plan. The 3 blocks count as a plan. Testers count as started without being on the waitlist.
            </p>
          </div>

          {/* Last 14 days */}
          {s.by_day && (
            <div className={tile}>
              <div className="flex items-baseline justify-between">
                <p className={label}>Last 14 days</p>
                <p className="flex gap-3 text-[11px] text-muted-foreground">
                  <span><span className="mr-1 inline-block h-2 w-2 rounded-sm bg-foreground/30" />waitlist</span>
                  <span><span className="mr-1 inline-block h-2 w-2 rounded-sm bg-foreground/70" />started</span>
                  <span><span className="mr-1 inline-block h-2 w-2 rounded-sm bg-accent" />plan</span>
                </p>
              </div>
              <div className="mt-4 grid items-end gap-1.5" style={{ gridTemplateColumns: 'repeat(14, minmax(0, 1fr))' }}>
                {s.by_day.map((d) => {
                  const max = Math.max(1, ...s.by_day!.map((x) => x.waitlist + x.members + x.plans));
                  const h = (n: number) => `${(n / max) * 96}px`;
                  return (
                    <div key={d.day} className="flex flex-col items-center gap-1" title={`${format(new Date(d.day), 'd MMM')}: ${d.waitlist} waitlist, ${d.members} started, ${d.plans} plans`}>
                      <div className="flex h-24 w-full flex-col justify-end overflow-hidden rounded-sm">
                        <div className="bg-accent" style={{ height: h(d.plans) }} />
                        <div className="bg-foreground/70" style={{ height: h(d.members) }} />
                        <div className="bg-foreground/30" style={{ height: h(d.waitlist) }} />
                      </div>
                      <span className="text-[10px] text-muted-foreground">{format(new Date(d.day), 'd')}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Members */}
          <div className="grid gap-3 md:grid-cols-3">
            <div className={tile}><p className={label}>Paying now</p><p className="mt-1 text-2xl">{s.paying}</p></div>
            <div className={tile}><p className={label}>Bought 3 blocks (€100)</p><p className="mt-1 text-2xl">{s.passes}</p></div>
            <div className={tile}><p className={label}>Cancelled</p><p className="mt-1 text-2xl">{s.canceled}</p></div>
          </div>

          {/* Founders */}
          <div className={tile}>
            <p className={label}>Founding members</p>
            <ul className="mt-3 divide-y divide-border text-sm">
              {s.founders.map((f) => (
                <li key={f.number} className="flex flex-wrap justify-between gap-2 py-2">
                  <span><span className="mr-3 tabular-nums text-muted-foreground">#{f.number}</span>{f.email}</span>
                  <span className="text-[12px] text-muted-foreground">{f.plan ? PLAN_LABEL[f.plan] ?? f.plan : 'plan pending'} · {f.plan === 'beta-12w' ? 'paid' : f.status}</span>
                </li>
              ))}
              {!s.founders.length && <li className="py-2 text-muted-foreground">No founding members yet. Number 1 is whoever pays first.</li>}
            </ul>
          </div>
        </div>
      )}
    </FeedLayout>
  );
};

export default FeedLaunch;
