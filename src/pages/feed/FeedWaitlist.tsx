import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import { supabase } from '@/integrations/supabase/client';
import { callFunction } from '@/lib/functions';
import { fetchAll } from '@/lib/fetchAll';
import { BETA, betaOn } from '@/lib/beta';
import { FOUNDING_LIMIT, euros } from '@/lib/membership';
import FeedLayout from './FeedLayout';

interface Row {
  email: string;
  goal: string | null;
  marketing_ok: boolean;
  ref: string | null;
  source: string | null;
  confirmed_at: string | null;
  confirm_sent_at: string | null;
  unsubscribed_at: string | null;
  invited_at: string | null;
  invite_kind: string | null;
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
      return fetchAll<Row>((from, to) => supabase
        .from('waitlist')
        .select('email, goal, marketing_ok, ref, source, confirmed_at, confirm_sent_at, unsubscribed_at, invited_at, invite_kind, created_at')
        .order('created_at', { ascending: false })
        .order('id')
        .range(from, to));
    },
  });
  // Page views of /start per ?ref= tag, to see which post turns visitors into sign-ups.
  const { data: visits = [] } = useQuery({
    queryKey: ['waitlist_visits'],
    queryFn: () => fetchAll<{ ref: string | null }>((from, to) => supabase
      .from('app_visits').select('id, ref').eq('path', '/start').not('ref', 'is', null).order('id').range(from, to)),
  });

  const qc = useQueryClient();
  const [kind, setKind] = useState<'beta' | 'founding'>('beta');
  const { data: seats } = useQuery({
    queryKey: ['beta-seats'],
    queryFn: async () => {
      const [beta, founding] = await Promise.all([supabase.rpc('beta_seats_left'), supabase.rpc('founding_spots_left')]);
      if (beta.error || founding.error) throw beta.error ?? founding.error;
      return { beta: beta.data as number, founding: founding.data as number };
    },
  });
  const [batch, setBatch] = useState('25');
  const [asking, setAsking] = useState(false);
  const invite = useMutation({
    mutationFn: (limit: number) => callFunction<{ sent: number; stopped: boolean; full: boolean }>('waitlist', { action: 'invite', kind, limit }),
    onSettled: () => { setAsking(false); qc.invalidateQueries({ queryKey: ['waitlist'] }); qc.invalidateQueries({ queryKey: ['invites'] }); qc.invalidateQueries({ queryKey: ['beta-seats'] }); },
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
      waitingForMail: live.filter((r) => !r.confirmed_at && !r.confirm_sent_at).length,
      invited: rows.filter((r) => r.invited_at).length,
      toInvite: confirmed.filter((r) => !r.invited_at).length,
      // Beta spots that were not claimed in 3 days: these people can still get a founding invite.
      expired: confirmed.filter((r) => r.invite_kind === 'beta' && r.invited_at && Date.now() - Date.parse(r.invited_at) > 3 * 86400000).length,
      emailsOk: confirmed.filter((r) => r.marketing_ok).length,
      goals: count((r) => (r.goal ? GOAL_LABEL[r.goal] : null)),
      sources: count((r) => r.ref ?? r.source),
    };
  }, [rows]);

  const tile = 'rounded-xl border border-border bg-card p-4';
  const label = 'text-[11px] tracking-[0.08em] uppercase text-muted-foreground';
  const pct = Math.min(100, Math.round((stats.confirmed / WAITLIST_TARGET) * 100));

  const size = Math.min(Number(batch) || 0, kind === 'beta' ? seats?.beta ?? 0 : 100, kind === 'beta' ? stats.toInvite : stats.toInvite + stats.expired);
  const validBatch = Number.isInteger(Number(batch)) && Number(batch) >= 1 && Number(batch) <= 100 && size > 0 && betaOn();
  const viewsByRef = useMemo(() => {
    const m = new Map<string, number>();
    for (const v of visits) if (v.ref) m.set(v.ref, (m.get(v.ref) ?? 0) + 1);
    return m;
  }, [visits]);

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
          {stats.waitingForMail > 0 && (
            <p className="text-sm text-muted-foreground">{stats.waitingForMail} confirmation {stats.waitingForMail === 1 ? 'email is' : 'emails are'} still in the queue. The app tries again every 10 minutes.</p>
          )}
          <div className={tile}>
            <p className={label}>Invite the waitlist</p>
            <p className="mt-2 text-sm">{stats.toInvite} confirmed and not invited yet · {stats.invited} invited</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {(['beta', 'founding'] as const).map((k) => (
                <button key={k} type="button" aria-pressed={kind === k} onClick={() => { setKind(k); setAsking(false); invite.reset(); }}
                  className={`rounded-full border px-3 py-1.5 text-[12px] ${kind === k ? 'border-foreground bg-foreground text-background' : 'border-border text-muted-foreground'}`}>
                  {k === 'beta' ? `Beta testers · ${seats?.beta ?? '…'} of ${BETA.seats} free` : `Founding · ${seats?.founding ?? '…'} of ${FOUNDING_LIMIT} free`}
                </button>
              ))}
            </div>
            <p className="mt-3 text-[12px] text-muted-foreground">
              {kind === 'beta'
                ? `Step 1. Free until ${BETA.lastDayLabel}. The spot is kept for 3 days; after that it opens up again for the next person.`
                : `Step 2, once the beta spots are given out. They pay ${euros(BETA.passCents)} once for 3 blocks and get in right away. Testers who let their spot go are included.`}{' '}
              Longest on the list goes first. The free Brevo plan sends 300 emails a day in total.
            </p>
            {kind === 'founding' && !!seats?.beta && stats.toInvite > 0 && (
              <p className="mt-2 text-[12px] text-destructive">There {seats.beta === 1 ? 'is' : 'are'} still {seats.beta} free beta {seats.beta === 1 ? 'spot' : 'spots'}. Give those out first, or the first people on the list have to pay.</p>
            )}
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <input aria-label="Number of people to invite" inputMode="numeric" value={batch} onChange={(e) => { setBatch(e.target.value); setAsking(false); }} className="h-10 w-20 rounded-md border border-border bg-background px-3 text-sm" />
              {asking ? (
                <>
                  <button onClick={() => invite.mutate(Number(batch))} disabled={invite.isPending} className="h-10 rounded-lg bg-primary px-4 text-sm text-primary-foreground disabled:opacity-40">
                    {invite.isPending ? 'Sending…' : `Yes, email ${size} ${size === 1 ? 'person' : 'people'}`}
                  </button>
                  <button onClick={() => setAsking(false)} disabled={invite.isPending} className="h-10 px-2 text-sm text-muted-foreground">Cancel</button>
                </>
              ) : (
                <button onClick={() => setAsking(true)} disabled={!validBatch} className="h-10 rounded-lg border border-border px-4 text-sm disabled:opacity-40">Send invites</button>
              )}
            </div>
            {invite.data && <p className="mt-2 text-sm">{invite.data.sent} {invite.data.sent === 1 ? 'invite' : 'invites'} sent.{invite.data.stopped ? ' Then an email failed, probably the daily limit. The others are still on the list: try again later.' : ''}{invite.data.full ? ' All spots are taken.' : ''}</p>}
            {invite.error && <p className="mt-2 text-sm text-destructive">{(invite.error as Error).message}</p>}
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {[{ t: 'What they want most', list: stats.goals }, { t: 'Coming from', list: stats.sources }].map(({ t, list }) => (
              <div key={t} className={tile}>
                <p className={label}>{t}</p>
                <ul className="mt-3 space-y-1.5 text-sm">
                  {list.map(([k, n]) => (
                    <li key={k} className="flex justify-between gap-3"><span className="truncate">{k}</span><span className="text-muted-foreground">{n}{t === 'Coming from' && viewsByRef.has(k) ? ` of ${viewsByRef.get(k)} page views` : ''}</span></li>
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
                    {r.goal ? GOAL_LABEL[r.goal] : '—'} · {r.invited_at ? (r.invite_kind ? `invited (${r.invite_kind})` : 'invited') : r.confirmed_at ? 'confirmed' : 'not confirmed'}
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
