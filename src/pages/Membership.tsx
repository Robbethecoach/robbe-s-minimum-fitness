import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { format } from 'date-fns';
import { useMembership } from '@/hooks/useMembership';
import { callFunction } from '@/lib/functions';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { FOUNDING_LIMIT, PERIOD_LABEL, PLAN_PRICES, type Period, euros, perMonthCents } from '@/lib/membership';
import { BETA, betaOn } from '@/lib/beta';
import ReferralCard from '@/components/ReferralCard';

const POINTS = [
  'Your plan, adapted to your focus and your week',
  'A new training block from Robbe every 4 weeks',
  'Zones and weights that move with your progress',
  'The Chain, Fuel and weekly check-ins',
];

/** /membership — status, subscribe (Stripe Checkout) and manage billing (Stripe portal). */
const Membership = () => {
  const { state, membership, isLoading, refetch } = useMembership();
  const [params] = useSearchParams();
  const justPaid = params.get('paid') === '1';
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [period, setPeriod] = useState<Period>('4w');

  const { data: spotsLeft } = useQuery({
    queryKey: ['founding-spots'],
    queryFn: async () => {
      const { data, error: rpcError } = await supabase.rpc('founding_spots_left');
      if (rpcError) throw rpcError;
      return data as number;
    },
    staleTime: 60_000,
  });
  const beta = betaOn();
  const tester = !!membership?.beta_tester;
  // Founding members and testers keep the founding price after their blocks.
  const founding = (spotsLeft ?? 1) > 0 || !!membership?.founding_number || tester;
  const prices = founding ? PLAN_PRICES.founding : PLAN_PRICES.regular;
  const periods = (['4w', '6m'] as Period[]).filter((p) => prices[p] !== null);

  // Stripe's webhook can land a few seconds after the redirect: poll briefly.
  useEffect(() => {
    if (!justPaid || state?.kind === 'paid' || state?.kind === 'pass') return;
    const id = setInterval(() => refetch(), 2500);
    const stop = setTimeout(() => clearInterval(id), 30000);
    return () => { clearInterval(id); clearTimeout(stop); };
  }, [justPaid, state?.kind, refetch]);

  const go = async (fn: 'create-checkout' | 'customer-portal') => {
    setBusy(true);
    setError('');
    try {
      const { url } = await callFunction<{ url: string }>(fn, fn === 'create-checkout' ? { period } : {});
      window.location.href = url;
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  const primary = 'w-full rounded-lg bg-primary px-8 py-[14px] text-[13px] font-medium tracking-[0.08em] uppercase text-primary-foreground transition-colors hover:bg-foreground/90 disabled:opacity-40';
  const secondary = 'w-full rounded-lg border border-foreground/60 px-8 py-[13px] text-[13px] font-medium tracking-[0.08em] uppercase disabled:opacity-40';

  if (isLoading || !state) {
    return <div className="flex min-h-screen items-center justify-center"><p className="text-xs tracking-[0.1em] uppercase text-muted-foreground">Loading...</p></div>;
  }

  const headline =
    state.kind === 'admin' ? 'Coach account'
    : state.kind === 'pass' ? 'You’re in'
    : state.kind === 'trial' && tester ? 'Beta tester'
    : state.kind === 'trial' ? `${state.daysLeft} free ${state.daysLeft === 1 ? 'day' : 'days'} left`
    : state.kind === 'paid' ? 'You’re a member'
    : state.kind === 'past_due' ? 'Payment needs attention'
    : state.kind === 'ending' ? 'Membership ending'
    : justPaid ? 'Almost there' : beta && !tester && !membership?.trial_ends_at ? 'Your founding spot' : 'Keep training';

  // The 3 blocks are sold during the beta; the plans that renew come back after it, or near the end of the blocks.
  const sellsPass = beta && !justPaid && ['trial', 'none', 'ending'].includes(state.kind);
  const sellsPlan = !beta && !justPaid && (['trial', 'none', 'ending'].includes(state.kind) || (state.kind === 'pass' && state.daysLeft <= 21));
  const soldOut = sellsPass && !tester && spotsLeft === 0;

  return (
    <div className="flex min-h-screen items-center justify-center px-6 pt-20 pb-16">
      <div className="w-full max-w-sm">
        <p className="text-center text-[12px] tracking-[0.1em] uppercase text-muted-foreground">Membership</p>
        <h1 className="mt-3 text-center font-serif italic text-3xl md:text-4xl">{headline}</h1>
        {membership?.founding_number && (
          <p className="mt-3 text-center">
            <span className="inline-block rounded-full border border-accent px-3 py-1 text-[12px] tracking-[0.08em] uppercase text-accent">
              Founding member #{membership.founding_number}
            </span>
          </p>
        )}

        <div className="mt-6 text-center text-sm text-muted-foreground leading-relaxed">
          {state.kind === 'admin' && <p>You have full access as the coach. Members see their own status here.</p>}
          {state.kind === 'pass' && (
            <p>
              {beta ? `You train for free until ${BETA.lastDayLabel}. Your 3 blocks run from ${BETA.passStartLabel} to ${BETA.passEndLabel}.` : `Your 3 blocks run until ${BETA.passEndLabel}.`} They stop by themselves: nothing renews.
              {sellsPlan && ' Choose a plan now and the first payment is on 26 April.'}
            </p>
          )}
          {state.kind === 'trial' && tester && <p>You train for free until {BETA.lastDayLabel}. Want to keep going after that? Book the next 3 blocks below.</p>}
          {state.kind === 'trial' && !tester && <p>Your free days end on {format(state.endsAt, 'd MMMM')}. Subscribe now and you keep the free days you have left: the first payment is on that date.</p>}
          {state.kind === 'paid' && (
            <p>{state.cancelling && state.renewsAt ? `Cancelled. You keep access until ${format(state.renewsAt, 'd MMMM')}.` : state.renewsAt ? `Renews on ${format(state.renewsAt, 'd MMMM')}.` : 'Thanks for training with me.'}</p>
          )}
          {state.kind === 'past_due' && <p>Your last payment didn't go through. Update your card to keep your plan.</p>}
          {state.kind === 'ending' && <p>You keep access until {format(state.endsAt, 'd MMMM')}.</p>}
          {state.kind === 'none' && (justPaid
            ? <p>Payment received. Activating your membership…</p>
            : beta && !tester && !membership?.trial_ends_at
            ? <p>Pay once and you can start today: until {BETA.lastDayLabel} you train along in the beta for free.</p>
            : <p>Your free days are over. Pick up where you left off: your plan, your weights and your chain are all still here.</p>)}
        </div>

        {sellsPass && (
          <div className="mt-10 rounded-xl border border-border bg-card p-6">
            <p className="text-[11px] tracking-[0.1em] uppercase text-accent">
              {tester ? 'For beta testers' : `Founding member${spotsLeft !== undefined ? ` · ${spotsLeft} of ${FOUNDING_LIMIT} spots left` : ''}`}
            </p>
            <p className="mt-3 font-serif italic text-3xl">{euros(BETA.passCents)} for 3 blocks</p>
            <p className="mt-2 text-[13px] leading-relaxed text-muted-foreground">
              12 weeks, from {BETA.passStartLabel} to {BETA.passEndLabel}. One payment, VAT included. It stops by itself, nothing renews.
            </p>
            <p className="mt-2 text-[13px] leading-relaxed text-muted-foreground">
              After that you can go on for {euros(PLAN_PRICES.founding['4w'])} every 4 weeks or {euros(PLAN_PRICES.founding['6m'])} for 6 months. Only if you want to.
            </p>
            <ul className="mt-5 space-y-2 text-sm">
              {POINTS.map((p) => <li key={p} className="flex gap-2"><span className="text-accent">—</span>{p}</li>)}
            </ul>
            {soldOut ? (
              <p className="mt-6 text-sm">All {FOUNDING_LIMIT} founding spots are taken.</p>
            ) : (
              <button onClick={() => go('create-checkout')} disabled={busy} className={`${primary} mt-6`}>
                {busy ? '...' : `Pay ${euros(BETA.passCents)} once`}
              </button>
            )}
            <p className="mt-3 text-center text-[11px] text-muted-foreground">You can book this until {BETA.lastDayLabel}.</p>
          </div>
        )}

        {sellsPlan && (
          <div className="mt-10 rounded-xl border border-border bg-card p-6">
            {founding && (
              <p className="text-[11px] tracking-[0.1em] uppercase text-accent">
                Founding member price{spotsLeft !== undefined ? ` · ${spotsLeft} of ${FOUNDING_LIMIT} spots left` : ''}
              </p>
            )}
            <div className={`${founding ? 'mt-4' : ''} grid gap-2 ${periods.length > 1 ? 'grid-cols-2' : 'grid-cols-1'}`}>
              {periods.map((p) => {
                const cents = prices[p] as number;
                const selected = period === p || periods.length === 1;
                return (
                  <button
                    key={p}
                    onClick={() => setPeriod(p)}
                    className={`rounded-lg border p-4 text-left transition-colors ${selected ? 'border-foreground bg-background' : 'border-border'}`}
                  >
                    <p className="text-[11px] tracking-[0.08em] uppercase text-muted-foreground">{PERIOD_LABEL[p]}</p>
                    <p className="mt-1 font-serif italic text-3xl">{euros(cents)}</p>
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      {p === '6m' ? `${euros(perMonthCents(cents, p))} a month` : 'cancel any time'}
                    </p>
                  </button>
                );
              })}
            </div>
            <p className="mt-3 text-[12px] text-muted-foreground">
              VAT included{founding ? ' · your price stays the same as long as you\'re a member' : ''}
              {founding ? ` · after ${FOUNDING_LIMIT} members the price goes to ${euros(PLAN_PRICES.regular['4w'])} every 4 weeks or ${euros(PLAN_PRICES.regular['6m'])} every 6 months` : ''}
            </p>
            <ul className="mt-5 space-y-2 text-sm">
              {POINTS.map((p) => <li key={p} className="flex gap-2"><span className="text-accent">—</span>{p}</li>)}
            </ul>
            <button onClick={() => go('create-checkout')} disabled={busy} className={`${primary} mt-6`}>
              {busy ? '...' : state.kind === 'trial' ? 'Subscribe now' : 'Subscribe'}
            </button>
          </div>
        )}

        {(state.kind === 'paid' || state.kind === 'past_due' || ((state.kind === 'ending' || state.kind === 'pass') && membership?.stripe_customer_id)) && (
          <button onClick={() => go('customer-portal')} disabled={busy} className={`${state.kind === 'past_due' ? primary : secondary} mt-10`}>
            {busy ? '...' : state.kind === 'past_due' ? 'Update card' : state.kind === 'pass' ? 'Payment and invoice' : 'Manage billing'}
          </button>
        )}

        {error && <p className="mt-4 text-center text-sm text-destructive">{error}</p>}

        {/* Friend links give free days, so they open after the beta. */}
        {!beta && state.kind !== 'admin' && state.kind !== 'none' && <ReferralCard />}
        <p className="mt-10 text-center text-[11px] text-muted-foreground">Payments are handled by Stripe. Your card never touches this app.</p>
        <p className="mt-2 text-center text-[11px] text-muted-foreground">
          <Link to="/terms" className="underline underline-offset-2">Terms</Link> · <Link to="/privacy" className="underline underline-offset-2">Privacy</Link>
        </p>
      </div>
    </div>
  );
};

export default Membership;
