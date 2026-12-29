import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { callFunction } from '@/lib/functions';
import { BETA } from '@/lib/beta';
import { FOUNDING_LIMIT, euros } from '@/lib/membership';

// The same offer is in the emails: functions/waitlist and functions/_shared/lifecycle.ts.

const GOALS = [
  { key: 'strength', label: 'Get stronger' },
  { key: 'running', label: 'Run better' },
  { key: 'pain_free', label: 'Move without pain' },
] as const;
type Goal = (typeof GOALS)[number]['key'];

const POINTS = [
  { title: 'A new 4-week block every month', body: 'Three building weeks and a deload. Everyone trains the same sessions; the dose fits your focus and your days.' },
  { title: 'Weights from your own numbers', body: 'Log weight, reps and how many reps you had left. The app turns that into a load range for every lift, week after week.' },
  { title: 'Strength, mobility and conditioning', body: 'Pick what matters most to you, 3 to 6 days a week. A running goal gets zones from your own test.' },
];

const referrerHost = () => {
  try {
    return document.referrer ? new URL(document.referrer).hostname : null;
  } catch {
    return null;
  }
};

type Status = 'idle' | 'sending' | 'sent' | 'confirmed' | 'left' | 'error';

/** /start — the waitlist page for the beta. Public, one screen, no menu. */
const Start = () => {
  const [params] = useSearchParams();
  const [email, setEmail] = useState('');
  const [goal, setGoal] = useState<Goal | null>(null);
  const [marketing, setMarketing] = useState(false);
  const [website, setWebsite] = useState(''); // honeypot, hidden from people
  const [status, setStatus] = useState<Status>('idle');
  const [error, setError] = useState('');
  const [delayed, setDelayed] = useState(false);

  // Links from the emails: confirm the spot, or leave the list.
  useEffect(() => {
    const confirm = params.get('confirm');
    const unsubscribe = params.get('unsubscribe');
    const token = confirm ?? unsubscribe;
    if (!token) return;
    setStatus('sending');
    callFunction<{ left?: boolean }>('waitlist', { action: confirm ? 'confirm' : 'unsubscribe', token })
      .then((r) => setStatus(confirm && !r?.left ? 'confirmed' : 'left'))
      .catch((e: Error) => {
        setError(e.message);
        setStatus('error');
      });
  }, [params]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!goal) return setError('Pick what you want most.');
    setStatus('sending');
    try {
      const res = await callFunction<{ delayed?: boolean }>('waitlist', {
        email,
        goal,
        marketing,
        website,
        ref: params.get('ref'),
        source: params.get('utm_source') ?? referrerHost(),
      });
      setDelayed(!!res?.delayed);
      setStatus('sent');
    } catch (err) {
      setError((err as Error).message);
      setStatus('idle');
    }
  };

  const input =
    'w-full border border-border bg-card px-4 py-3 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-foreground/30 rounded-lg';
  const pill = (on: boolean) =>
    `rounded-full border px-4 py-2 text-[13px] transition-colors ${on ? 'border-foreground bg-foreground text-background' : 'border-border text-muted-foreground hover:text-foreground'}`;

  const fromEmailLink = params.get('confirm') || params.get('unsubscribe');

  return (
    <div className="min-h-screen">
      <header className="mx-auto flex max-w-5xl items-center justify-between px-6 py-6">
        <span className="font-serif italic text-xl">robbethecoach</span>
        <Link to="/auth" className="text-[12px] font-medium tracking-[0.1em] uppercase text-muted-foreground hover:text-foreground">
          Sign in
        </Link>
      </header>

      <main className="mx-auto grid max-w-5xl gap-10 px-6 pb-20 pt-6 md:grid-cols-[1.1fr_1fr] md:grid-rows-[auto_1fr] md:gap-x-16 md:gap-y-10 md:pt-14">
        <section>
          <p className="text-[12px] tracking-[0.12em] uppercase text-muted-foreground">Generalist Fitness · Beta</p>
          <h1 className="mt-4 font-serif italic text-4xl leading-[1.1] md:text-6xl">
            Train 3 to 6 days a week on a plan that adjusts to you.
          </h1>
          <p className="mt-6 max-w-md text-[15px] leading-relaxed text-muted-foreground">
            My coaching method as an app: strength, mobility and conditioning in 4-week blocks, with loads from your own
            numbers. Without the coaching price.
          </p>
        </section>

        {/* On a phone the form comes before the details. */}
        <section className="order-3 md:order-none md:col-start-1 md:row-start-2">
          <ul className="space-y-6">
            {POINTS.map((p) => (
              <li key={p.title} className="border-l border-accent pl-4">
                <p className="font-medium text-[15px]">{p.title}</p>
                <p className="mt-1 text-[14px] leading-relaxed text-muted-foreground">{p.body}</p>
              </li>
            ))}
          </ul>
          <p className="mt-10 text-[13px] text-muted-foreground">Robbe, coach in Gent for seven years.</p>
        </section>

        <section className="order-2 md:order-none md:col-start-2 md:row-span-2 md:row-start-1 md:pt-4">
          <div className="rounded-2xl border border-border bg-card p-6 md:p-8">
            <p className="text-[12px] tracking-[0.12em] uppercase text-accent">Beta · starts {BETA.startLabel}</p>
            <p className="mt-2 font-serif italic text-3xl">The first {BETA.seats} train free</p>
            <p className="mt-3 text-[14px] leading-relaxed text-muted-foreground">
              4 weeks, until {BETA.lastDayLabel}. No card needed. Spots go in order of sign-up.
            </p>
            <p className="mt-3 text-[14px] leading-relaxed text-muted-foreground">
              <span className="text-foreground">Then {FOUNDING_LIMIT} founding spots: {euros(BETA.passCents)} for 12 weeks.</span> You pay once, train
              along in the beta for free, and your 12 weeks run from {BETA.passStartLabel} to {BETA.passEndLabel}. Nothing renews.
            </p>

            <div className="mt-6 border-t border-border pt-6">
              {status === 'sent' ? (
                <div role="status">
                  <p className="font-serif italic text-2xl">Check your inbox</p>
                  <p className="mt-2 text-[14px] leading-relaxed text-muted-foreground">
                    {delayed
                      ? "Your sign-up is saved. It's busy right now, so the confirmation email can take up to a day. Click the link in it to confirm your spot."
                      : 'Click the link in the email to confirm your spot. No email after a few minutes? Look in your spam folder.'}
                  </p>
                </div>
              ) : status === 'confirmed' ? (
                <div role="status">
                  <p className="font-serif italic text-2xl">You're on the list</p>
                  <p className="mt-2 text-[14px] leading-relaxed text-muted-foreground">
                    The beta starts {BETA.startLabel}. You get your personal invite by email, in order of sign-up.
                  </p>
                </div>
              ) : status === 'left' ? (
                <div role="status">
                  <p className="font-serif italic text-2xl">You've left the waitlist</p>
                  <p className="mt-2 text-[14px] text-muted-foreground">No more emails. You can join again any time.</p>
                </div>
              ) : fromEmailLink && status !== 'error' ? (
                <p className="text-[13px] text-muted-foreground">One moment…</p>
              ) : (
                <form onSubmit={submit} className="flex flex-col gap-5">
                  <div>
                    <p className="mb-2 text-[13px]">What do you want most?</p>
                    <div className="flex flex-wrap gap-2">
                      {GOALS.map((g) => (
                        <button key={g.key} type="button" aria-pressed={goal === g.key} onClick={() => setGoal(g.key)} className={pill(goal === g.key)}>
                          {g.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <input type="email" required placeholder="Your email" value={email} onChange={(e) => setEmail(e.target.value)} className={input} autoComplete="email" aria-label="Email" />
                  <input
                    type="text" tabIndex={-1} autoComplete="off" aria-hidden="true" name="website"
                    value={website} onChange={(e) => setWebsite(e.target.value)} className="hidden"
                  />
                  <label className="flex items-start gap-3 text-[13px] leading-relaxed text-muted-foreground">
                    <input type="checkbox" checked={marketing} onChange={(e) => setMarketing(e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 accent-[hsl(var(--accent))]" />
                    <span>Also send me a few short emails on the method before the beta starts (optional).</span>
                  </label>
                  {error && <p className="text-sm text-destructive">{error}</p>}
                  <button type="submit" disabled={status === 'sending'}
                    className="rounded-lg bg-primary px-8 py-[14px] text-[13px] font-medium tracking-[0.08em] uppercase text-primary-foreground transition-colors hover:bg-foreground/90 disabled:opacity-40">
                    {status === 'sending' ? '...' : 'Join the waitlist'}
                  </button>
                  <p className="text-[12px] leading-relaxed text-muted-foreground">
                    We'll ask you to confirm by email. See the <Link to="/privacy" className="underline underline-offset-2">privacy policy</Link>.
                  </p>
                </form>
              )}
              {status === 'error' && <p className="text-sm text-destructive">{error}</p>}
            </div>
          </div>
        </section>
      </main>

      <footer className="mx-auto flex max-w-5xl gap-4 px-6 pb-10 text-[12px] text-muted-foreground">
        <Link to="/terms" className="hover:text-foreground">Terms</Link>
        <Link to="/privacy" className="hover:text-foreground">Privacy</Link>
        <span>robbethecoach · Gent</span>
      </footer>
    </div>
  );
};

export default Start;
