import { useState } from 'react';
import { Check } from 'lucide-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import { supabase } from '@/integrations/supabase/client';
import { useChain } from '@/hooks/useChain';
import { DUE_LABEL, MAX_LINKS, MIN_LINKS, isDue, shiftDay } from '@/lib/chain';

const DAYS_BACK = 6;

/** /chain — pick 2 to 4 links from Robbe's menu, tick them off each day. Never miss twice. */
const TheChain = () => {
  const qc = useQueryClient();
  const { user, today, trainingDays, state, data, isLoading, error: loadError } = useChain();
  const [day, setDay] = useState(today);
  const [picking, setPicking] = useState<string[] | null>(null);
  const [error, setError] = useState('');
  const refresh = () => qc.invalidateQueries({ queryKey: ['chain', user?.id] });

  const toggle = useMutation({
    mutationFn: async ({ key, done }: { key: string; done: boolean }) => {
      const { error } = done
        ? await supabase.from('chain_logs').delete().eq('user_id', user!.id).eq('link_key', key).eq('day_date', day)
        : await supabase.from('chain_logs').upsert({ user_id: user!.id, link_key: key, day_date: day }, { onConflict: 'user_id,link_key,day_date', ignoreDuplicates: true });
      if (error) throw error;
    },
    onMutate: () => setError(''),
    onSuccess: refresh,
    onError: () => setError('Could not save. Try again.'),
  });

  const save = useMutation({
    mutationFn: async (keys: string[]) => {
      const current = data!.choices.map((c) => c.link_key);
      const added = keys.filter((k) => !current.includes(k));
      const removed = current.filter((k) => !keys.includes(k));
      if (added.length) {
        const { error } = await supabase.from('chain_choices').insert(added.map((link_key) => ({ user_id: user!.id, link_key, starts_on: today })));
        if (error) throw error;
      }
      if (removed.length) {
        const { error } = await supabase.from('chain_choices').delete().eq('user_id', user!.id).in('link_key', removed);
        if (error) throw error;
      }
    },
    onMutate: () => setError(''),
    onSuccess: async () => { await refresh(); setPicking(null); window.scrollTo(0, 0); },
    onError: () => setError('Could not save your links. Try again.'),
  });

  const shell = (children: React.ReactNode) => (
    <div className="min-h-screen px-6 pb-28 pt-20 md:pt-24">
      <div className="mx-auto max-w-lg">
        <p className="text-[12px] uppercase tracking-[0.12em] text-muted-foreground">The Chain</p>
        {children}
      </div>
    </div>
  );

  if (loadError) return shell(<p className="mt-4 text-sm text-destructive">Could not load your chain. Refresh the page.</p>);
  if (isLoading || !data || !state) return shell(<p className="mt-4 text-[13px] text-muted-foreground">Loading…</p>);

  const chosenKeys = data.choices.map((c) => c.link_key).filter((k) => data.links.some((l) => l.key === k));
  const selection = picking ?? (chosenKeys.length ? null : []);

  if (selection) {
    const pick = (key: string) => setPicking(selection.includes(key) ? selection.filter((k) => k !== key) : [...selection, key]);
    return shell(
      <>
        <h1 className="mt-1 font-serif text-4xl italic md:text-5xl">Pick your links</h1>
        <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">
          Choose {MIN_LINKS} to {MAX_LINKS} small habits. Tick them off each day. Missing one once is fine; twice in a row breaks the chain.
        </p>
        {['Move', 'Fuel', 'Recover'].map((pillar) => (
          <section key={pillar} className="mt-8">
            <h2 className="mb-3 text-[12px] font-medium uppercase tracking-[0.08em]">{pillar}</h2>
            <div className="space-y-2">
              {data.links.filter((l) => l.pillar === pillar).map((l) => {
                const on = selection.includes(l.key);
                return (
                  <button key={l.key} type="button" aria-pressed={on} onClick={() => pick(l.key)} disabled={!on && selection.length >= MAX_LINKS}
                    className={`flex w-full items-start justify-between gap-4 rounded-xl border px-4 py-3 text-left transition-colors disabled:opacity-40 ${on ? 'border-accent bg-accent/10' : 'border-border bg-card'}`}>
                    <span>
                      <span className="block text-[15px]">{l.title}</span>
                      <span className="mt-0.5 block text-[13px] text-muted-foreground">{l.done_when}</span>
                    </span>
                    {on && <Check className="mt-1 h-4 w-4 shrink-0 text-accent" />}
                  </button>
                );
              })}
            </div>
          </section>
        ))}
        {error && <p className="mt-4 text-sm text-destructive">{error}</p>}
        <button onClick={() => save.mutate(selection)} disabled={selection.length < MIN_LINKS || save.isPending}
          className="mt-8 w-full rounded-lg bg-primary px-8 py-[14px] text-[13px] font-medium uppercase tracking-[0.08em] text-primary-foreground disabled:opacity-40">
          {save.isPending ? 'Saving…' : selection.length < MIN_LINKS ? `Pick at least ${MIN_LINKS}` : `Start with ${selection.length} links`}
        </button>
        {chosenKeys.length > 0 && <button onClick={() => { setPicking(null); setError(''); }} className="mt-4 w-full text-center text-[13px] text-muted-foreground underline underline-offset-2">Cancel</button>}
      </>,
    );
  }

  const mine = data.links.filter((l) => chosenKeys.includes(l.key));
  const due = mine.filter((l) => isDue(l.due, day, trainingDays));
  const later = mine.filter((l) => !due.includes(l));
  const isDone = (key: string) => data.logs.some((l) => l.link_key === key && l.day_date === day);

  return shell(
    <>
      <h1 className="mt-1 font-serif text-4xl italic md:text-5xl">{state.streak ? `${state.streak} ${state.streak === 1 ? 'day' : 'days'}` : 'Start today'}</h1>
      <p className="mt-3 text-[15px] text-muted-foreground">Never miss twice. One miss is fine, the second one in a row breaks the chain.</p>

      <div className="mt-8 flex items-center justify-between">
        <button onClick={() => setDay(shiftDay(day, -1))} disabled={day <= shiftDay(today, -DAYS_BACK)} aria-label="Previous day" className="px-2 py-1 text-muted-foreground disabled:opacity-30">←</button>
        <p className="text-[14px]">{day === today ? 'Today' : format(new Date(`${day}T00:00:00`), 'EEEE d MMMM')}</p>
        <button onClick={() => setDay(shiftDay(day, 1))} disabled={day >= today} aria-label="Next day" className="px-2 py-1 text-muted-foreground disabled:opacity-30">→</button>
      </div>

      <div className="mt-4 space-y-2">
        {due.map((l) => {
          const done = isDone(l.key);
          return (
            <button key={l.key} type="button" aria-pressed={done} disabled={toggle.isPending} onClick={() => toggle.mutate({ key: l.key, done })}
              className={`flex w-full items-center gap-4 rounded-xl border px-4 py-4 text-left ${done ? 'border-accent/40 bg-accent/10' : 'border-border bg-card'}`}>
              <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border ${done ? 'border-accent bg-accent text-accent-foreground' : 'border-foreground/30'}`}>
                {done && <Check className="h-4 w-4" />}
              </span>
              <span>
                <span className="block text-[15px]">{l.title}</span>
                <span className="mt-0.5 block text-[13px] text-muted-foreground">{l.done_when}</span>
                {day === today && state.atRisk.includes(l.key) && <span className="mt-1 block text-[13px] font-medium text-accent">Missed last time: do this one today.</span>}
              </span>
            </button>
          );
        })}
        {!due.length && <p className="rounded-xl bg-card px-4 py-4 text-[14px] text-muted-foreground">None of your links are due on this day.</p>}
      </div>
      {later.length > 0 && <p className="mt-3 text-[13px] text-muted-foreground">Not due: {later.map((l) => `${l.title} (${DUE_LABEL[l.due]})`).join(', ')}</p>}
      {error && <p className="mt-4 text-sm text-destructive">{error}</p>}
      <button onClick={() => setPicking(chosenKeys)} className="mt-8 text-[13px] text-muted-foreground underline underline-offset-2">Change my links</button>
    </>,
  );
};

export default TheChain;
