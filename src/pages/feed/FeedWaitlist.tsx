import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { format } from 'date-fns';
import { supabase } from '@/integrations/supabase/client';
import FeedLayout from './FeedLayout';

interface Row {
  email: string;
  goal: string | null;
  marketing_ok: boolean;
  ref: string | null;
  source: string | null;
  confirmed_at: string | null;
  unsubscribed_at: string | null;
  invited_at: string | null;
  created_at: string;
}

const GOAL_LABEL: Record<string, string> = { strength: 'Stronger', running: 'Running', pain_free: 'Pain-free' };
/** Target from the launch roadmap: 300 confirmed people by Sun 3 Jan. */
export const WAITLIST_TARGET = 300;

/** Feed › Waitlist: who signed up for the founding launch, by goal and by source. */
const FeedWaitlist = () => {
  const { data: rows = [], isLoading } = useQuery({
    queryKey: ['waitlist'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('waitlist')
        .select('email, goal, marketing_ok, ref, source, confirmed_at, unsubscribed_at, invited_at, created_at')
        .order('created_at', { ascending: false })
        .limit(5000);
      if (error) throw error;
      return data as Row[];
    },
  });

  const stats = useMemo(() => {
    const live = rows.filter((r) => !r.unsubscribed_at);
    const confirmed = live.filter((r) => r.confirmed_at);
    const count = (key: (r: Row) => string | null) => {
      const m = new Map<string, number>();
      for (const r of confirmed) {
        const k = key(r) ?? 'direct';
        m.set(k, (m.get(k) ?? 0) + 1);
      }
      return [...m.entries()].sort((a, b) => b[1] - a[1]);
    };
    return {
      confirmed: confirmed.length,
      pending: live.length - confirmed.length,
      left: rows.length - live.length,
      emailsOk: confirmed.filter((r) => r.marketing_ok).length,
      goals: count((r) => (r.goal ? GOAL_LABEL[r.goal] : null)),
      sources: count((r) => r.ref ?? r.source),
    };
  }, [rows]);

  const tile = 'rounded-xl border border-border bg-card p-4';
  const label = 'text-[11px] tracking-[0.08em] uppercase text-muted-foreground';
  const pct = Math.min(100, Math.round((stats.confirmed / WAITLIST_TARGET) * 100));

  const copyEmails = () => {
    const list = rows.filter((r) => r.confirmed_at && !r.unsubscribed_at).map((r) => r.email).join('\n');
    navigator.clipboard?.writeText(list);
  };

  return (
    <FeedLayout>
      <h1 className="mb-2 mt-1 font-serif text-4xl italic">Waitlist</h1>
      <p className="mb-6 text-sm text-muted-foreground">
        Page: <a href="/start" target="_blank" rel="noreferrer" className="underline underline-offset-2">app.robbethecoach.com/start</a> · add <code>?ref=name</code> to see where people come from.
      </p>
      {isLoading ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : (
        <div className="space-y-6">
          <div className={tile}>
            <div className="flex items-baseline justify-between">
              <p className={label}>Confirmed vs target of {WAITLIST_TARGET} by Sun 3 Jan</p>
              <p className="text-2xl">{stats.confirmed}</p>
            </div>
            <div className="mt-3 h-2 rounded-full bg-muted">
              <div className="h-2 rounded-full bg-accent" style={{ width: `${pct}%` }} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <div className={tile}><p className={label}>Confirmed</p><p className="mt-1 text-2xl">{stats.confirmed}</p></div>
            <div className={tile}><p className={label}>Not confirmed yet</p><p className="mt-1 text-2xl">{stats.pending}</p></div>
            <div className={tile}><p className={label}>Want emails before launch</p><p className="mt-1 text-2xl">{stats.emailsOk}</p></div>
            <div className={tile}><p className={label}>Left the list</p><p className="mt-1 text-2xl">{stats.left}</p></div>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {[{ t: 'What they want most', list: stats.goals }, { t: 'Coming from', list: stats.sources }].map(({ t, list }) => (
              <div key={t} className={tile}>
                <p className={label}>{t}</p>
                <ul className="mt-3 space-y-1.5 text-sm">
                  {list.map(([k, n]) => (
                    <li key={k} className="flex justify-between gap-3"><span className="truncate">{k}</span><span className="text-muted-foreground">{n}</span></li>
                  ))}
                  {!list.length && <li className="text-muted-foreground">Nobody yet.</li>}
                </ul>
              </div>
            ))}
          </div>
          <div className={tile}>
            <div className="flex items-center justify-between">
              <p className={label}>Latest sign-ups</p>
              <button onClick={copyEmails} className="text-[12px] underline underline-offset-2">Copy confirmed emails</button>
            </div>
            <ul className="mt-3 divide-y divide-border text-sm">
              {rows.slice(0, 100).map((r) => (
                <li key={r.email} className="flex flex-wrap justify-between gap-2 py-2">
                  <span className={r.unsubscribed_at ? 'line-through text-muted-foreground' : ''}>{r.email}</span>
                  <span className="text-[12px] text-muted-foreground">
                    {r.goal ? GOAL_LABEL[r.goal] : '—'} · {r.confirmed_at ? 'confirmed' : 'not confirmed'}
                    {r.ref ? ` · via ${r.ref}` : ''} · {format(new Date(r.created_at), 'd MMM')}
                  </span>
                </li>
              ))}
              {!rows.length && <li className="py-2 text-muted-foreground">Nobody yet.</li>}
            </ul>
          </div>
        </div>
      )}
    </FeedLayout>
  );
};

export default FeedWaitlist;
