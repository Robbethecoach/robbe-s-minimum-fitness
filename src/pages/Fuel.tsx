import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { addDays, format, isToday, parseISO } from 'date-fns';
import { Camera, ChevronLeft, ChevronRight, Trash2, X } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { useUserProfile } from '@/hooks/useUserProfile';
import { type FoodLog, shrinkPhoto, useFoodFlag, useFuelProfile } from '@/hooks/useFuel';
import { callFunction } from '@/lib/functions';
import { MEALS, type Meal, dayTotals, fuelTargets, mid } from '@/lib/fuel';
import FuelSetup from '@/components/fuel/FuelSetup';
import AiLabel from '@/components/AiLabel';

const label = 'text-[12px] font-medium uppercase tracking-[0.08em] text-muted-foreground';
const MEAL_LABEL: Record<Meal, string> = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner', snack: 'Snack' };

const mealForNow = (): Meal => {
  const h = new Date().getHours();
  return h < 11 ? 'breakfast' : h < 15 ? 'lunch' : h < 17 ? 'snack' : h < 22 ? 'dinner' : 'snack';
};

export const FoodReferralCard = () => (
  <div className="rounded-xl border border-border bg-card p-5">
    <p className={label}>Numbers paused</p>
    <p className="mt-2 text-[14px] leading-relaxed">
      Some of what you wrote suggests food may feel stressful right now. That deserves real support, so the app has switched off
      calories and grams and keeps to habits. A registered dietitian or your GP can help. In Belgium you can find a dietitian via
      the VBVD (vbvd.be). If you ever feel unsafe, call 112.
    </p>
  </div>
);

const Bar = ({ name, value, target, unit, low }: { name: string; value: number; target: number; unit: string; low?: boolean }) => {
  const pct = Math.min(100, target ? (value / target) * 100 : 0);
  return (
    <div>
      <div className="flex items-baseline justify-between text-[13px]">
        <span>{name}</span>
        <span className="text-muted-foreground">~{value} / {target} {unit}{low ? ' min' : ''}</span>
      </div>
      <div className="mt-1.5 h-1.5 rounded-full bg-border"><div className="h-1.5 rounded-full bg-primary" style={{ width: `${pct}%` }} /></div>
    </div>
  );
};

const LogPhoto = ({ path }: { path: string }) => {
  const { data: url } = useQuery({
    queryKey: ['food_photo', path],
    queryFn: async () => (await supabase.storage.from('food-photos').createSignedUrl(path, 3600)).data?.signedUrl ?? null,
    staleTime: 50 * 60 * 1000,
  });
  return url ? <img src={url} alt="" className="h-16 w-16 shrink-0 rounded-lg object-cover" /> : <div className="h-16 w-16 shrink-0 rounded-lg bg-border" />;
};

/** /fuel — targets, the food diary for a day, and the way to recipes and the weekly review. */
const Fuel = () => {
  const { user } = useAuth();
  const qc = useQueryClient();
  const { data: profile, isLoading } = useFuelProfile();
  const { data: flagged } = useFoodFlag();
  const { data: userProfile } = useUserProfile();
  const [day, setDay] = useState(() => format(new Date(), 'yyyy-MM-dd'));
  const [meal, setMeal] = useState<Meal>(mealForNow);
  const [note, setNote] = useState('');
  const [photo, setPhoto] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!photo) return setPreview(null);
    const u = URL.createObjectURL(photo);
    setPreview(u);
    return () => URL.revokeObjectURL(u);
  }, [photo]);

  const { data: logs = [] } = useQuery({
    queryKey: ['food_logs', user?.id, day],
    queryFn: async () => {
      const { data, error } = await supabase.from('food_logs').select('*').eq('user_id', user!.id).eq('eaten_on', day).order('created_at');
      if (error) throw error;
      return data as unknown as FoodLog[];
    },
    enabled: !!user && !!profile,
    // Poll while an estimate is still running.
    refetchInterval: (q) => ((q.state.data as FoodLog[] | undefined)?.some((l) => l.status === 'pending') ? 3000 : false),
  });

  const { data: unseenReview } = useQuery({
    queryKey: ['fuel_review_unseen', user?.id],
    queryFn: async () => {
      const { count } = await supabase.from('fuel_reviews').select('id', { count: 'exact', head: true }).eq('user_id', user!.id).is('seen_at', null);
      return (count ?? 0) > 0;
    },
    enabled: !!user && !!profile,
  });

  const trainingDays = Math.min(6, Math.max(3, (userProfile?.preferred_days as string[] | undefined)?.length ?? 3));
  const targets = useMemo(() => (profile ? fuelTargets(profile, trainingDays) : null), [profile, trainingDays]);
  const totals = dayTotals(logs);
  const showNumbers = !!profile?.show_numbers && !flagged;

  if (isLoading) return <div className="min-h-screen px-6 pt-24"><p className="mx-auto max-w-lg text-[13px] text-muted-foreground">Loading…</p></div>;

  if (!profile || editing) {
    return (
      <div className="min-h-screen px-6 pb-28 pt-20 md:pt-24">
        <div className="mx-auto max-w-lg">
          <p className="text-[12px] uppercase tracking-[0.12em] text-muted-foreground">Fuel</p>
          <h1 className="mt-1 font-serif italic text-4xl md:text-5xl">{profile ? 'Your Fuel settings' : 'Set up Fuel'}</h1>
          {!profile && <p className="mt-4 text-[15px] leading-relaxed text-muted-foreground">Eight quick answers give you a protein, fibre and energy target. You can change them any time.</p>}
          <div className="mt-8"><FuelSetup existing={profile} onDone={() => setEditing(false)} /></div>
          {profile && <button onClick={() => setEditing(false)} className="mt-4 w-full text-[13px] text-muted-foreground underline">Cancel</button>}
        </div>
      </div>
    );
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setError('');
    if (!note.trim() && !photo) return setError('Add a photo or a few words about what you ate.');
    setSaving(true);
    try {
      let photo_path: string | null = null;
      if (photo) {
        const blob = await shrinkPhoto(photo);
        photo_path = `${user.id}/${crypto.randomUUID()}.jpg`;
        const { error: upErr } = await supabase.storage.from('food-photos').upload(photo_path, blob, { contentType: 'image/jpeg' });
        if (upErr) throw upErr;
      }
      const { data: row, error: insErr } = await supabase
        .from('food_logs')
        .insert({ user_id: user.id, eaten_on: day, meal, note: note.trim().slice(0, 1000) || null, photo_path })
        .select('id')
        .single();
      if (insErr) throw insErr;
      setNote(''); setPhoto(null);
      await qc.invalidateQueries({ queryKey: ['food_logs', user.id, day] });
      callFunction('fuel-estimate', { log_id: row.id })
        .catch(() => undefined)
        .finally(() => {
          qc.invalidateQueries({ queryKey: ['food_logs', user.id, day] });
          qc.invalidateQueries({ queryKey: ['food_flag', user.id] });
        });
    } catch {
      setError('Could not save. Try again.');
    }
    setSaving(false);
  };

  const remove = async (log: FoodLog) => {
    await supabase.from('food_logs').delete().eq('id', log.id);
    if (log.photo_path) await supabase.storage.from('food-photos').remove([log.photo_path]);
    qc.invalidateQueries({ queryKey: ['food_logs', user!.id, day] });
  };

  const retry = async (log: FoodLog) => {
    await callFunction('fuel-estimate', { log_id: log.id }).catch(() => undefined);
    qc.invalidateQueries({ queryKey: ['food_logs', user!.id, day] });
  };

  const dayDate = parseISO(day);
  const shift = (n: number) => setDay(format(addDays(dayDate, n), 'yyyy-MM-dd'));

  return (
    <div className="min-h-screen px-6 pb-28 pt-20 md:pt-24">
      <div className="mx-auto max-w-lg">
        <div className="flex items-end justify-between">
          <div>
            <p className="text-[12px] uppercase tracking-[0.12em] text-muted-foreground">Fuel</p>
            <h1 className="mt-1 font-serif italic text-4xl md:text-5xl">{isToday(dayDate) ? 'Today' : format(dayDate, 'EEEE d MMM')}</h1>
          </div>
          <div className="flex gap-1 pb-1">
            <button aria-label="Previous day" onClick={() => shift(-1)} className="rounded-full border border-border p-2"><ChevronLeft className="h-4 w-4" /></button>
            <button aria-label="Next day" disabled={isToday(dayDate)} onClick={() => shift(1)} className="rounded-full border border-border p-2 disabled:opacity-30"><ChevronRight className="h-4 w-4" /></button>
          </div>
        </div>

        {flagged && <div className="mt-6"><FoodReferralCard /></div>}

        <section className="mt-6 rounded-xl border border-border bg-card p-5">
          {showNumbers && targets ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <p className={label}>So far · estimates</p>
                <span className="text-[12px] text-muted-foreground">{totals.estimated} of {totals.logged} meals counted</span>
              </div>
              <Bar name="Protein" value={mid(totals.protein)} target={targets.protein.target} unit="g" />
              <Bar name="Fibre" value={mid(totals.fibre)} target={targets.fibreMin} unit="g" low />
              <Bar name="Energy" value={mid(totals.kcal)} target={targets.energy.target} unit="kcal" />
              <p className="text-[12px] leading-relaxed text-muted-foreground">
                Protein first, then plants. Energy is a range: {targets.energy.low}–{targets.energy.high} kcal is on target.
              </p>
            </div>
          ) : (
            <div>
              <p className={label}>Today's habits</p>
              <ul className="mt-3 space-y-1.5 text-[14px]">
                <li>Protein at every meal</li>
                <li>Two fists of plants a day</li>
                <li>Regular meals, nothing skipped</li>
              </ul>
              <p className="mt-3 text-[12px] text-muted-foreground">{logs.length} {logs.length === 1 ? 'meal' : 'meals'} logged</p>
            </div>
          )}
        </section>

        <form onSubmit={submit} className="mt-6 rounded-xl border border-border bg-card p-5">
          <p className={label}>Log a meal</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {MEALS.map((m) => (
              <button key={m} type="button" onClick={() => setMeal(m)}
                className={`rounded-full border px-4 py-1.5 text-[13px] ${meal === m ? 'border-primary bg-primary text-primary-foreground' : 'border-border'}`}>
                {MEAL_LABEL[m]}
              </button>
            ))}
          </div>
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={2}
            maxLength={1000}
            placeholder="e.g. 2 eggs, 2 slices of sourdough, half an avocado"
            className="mt-3 w-full rounded-lg border border-border bg-background px-4 py-3 text-sm focus:outline-none focus:ring-1 focus:ring-foreground/30"
          />
          {preview && (
            <div className="relative mt-3 inline-block">
              <img src={preview} alt="" className="h-24 w-24 rounded-lg object-cover" />
              <button type="button" aria-label="Remove photo" onClick={() => setPhoto(null)} className="absolute -right-2 -top-2 rounded-full bg-foreground p-1 text-background"><X className="h-3 w-3" /></button>
            </div>
          )}
          <input ref={fileRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => setPhoto(e.target.files?.[0] ?? null)} />
          {error && <p className="mt-2 text-[13px] text-destructive">{error}</p>}
          <div className="mt-3 flex gap-2">
            <button type="button" onClick={() => fileRef.current?.click()} className="flex items-center gap-2 rounded-lg border border-border px-4 py-3 text-[13px]">
              <Camera className="h-4 w-4" strokeWidth={1.5} /> Photo
            </button>
            <button disabled={saving} className="flex-1 rounded-lg bg-primary px-6 py-3 text-[13px] font-medium uppercase tracking-[0.08em] text-primary-foreground disabled:opacity-60">
              {saving ? 'Saving…' : 'Log it'}
            </button>
          </div>
          <p className="mt-3 text-[12px] text-muted-foreground">Ate something from the <Link to="/fuel/recipes" className="underline">recipe book</Link>? Log it from the recipe.</p>
        </form>

        <section className="mt-6 space-y-5">
          {MEALS.filter((m) => logs.some((l) => l.meal === m)).map((m) => (
            <div key={m}>
              <p className={label}>{MEAL_LABEL[m]}</p>
              <div className="mt-2 space-y-2">
                {logs.filter((l) => l.meal === m).map((l) => (
                  <div key={l.id} className="flex gap-3 rounded-xl border border-border bg-card p-3">
                    {l.photo_path && <LogPhoto path={l.photo_path} />}
                    <div className="min-w-0 flex-1">
                      <p className="text-[14px] leading-snug">{l.note ?? (l.recipe_id ? 'From the recipe book' : 'Photo')}</p>
                      {l.status === 'pending' && <p className="mt-1 text-[12px] text-muted-foreground">Estimating…</p>}
                      {l.status === 'failed' && (
                        <p className="mt-1 text-[12px] text-muted-foreground">{l.estimate_note ?? 'No estimate.'} <button onClick={() => retry(l)} className="underline">Try again</button></p>
                      )}
                      {l.status === 'estimated' && showNumbers && (
                        <p className="mt-1 text-[12px] text-muted-foreground">
                          {l.kcal_low}–{l.kcal_high} kcal · {l.protein_low}–{l.protein_high} g protein · {l.fibre_low}–{l.fibre_high} g fibre
                        </p>
                      )}
                      {l.status === 'estimated' && showNumbers && l.estimate_note && (
                        <p className="mt-1 flex items-start gap-2 text-[12px] text-muted-foreground"><AiLabel className="shrink-0" />{l.estimate_note}</p>
                      )}
                    </div>
                    <button aria-label="Delete" onClick={() => remove(l)} className="self-start p-1 text-muted-foreground"><Trash2 className="h-4 w-4" strokeWidth={1.5} /></button>
                  </div>
                ))}
              </div>
            </div>
          ))}
          {!logs.length && <p className="text-[13px] text-muted-foreground">Nothing logged {isToday(dayDate) ? 'yet today' : 'this day'}.</p>}
        </section>

        <nav className="mt-10 grid grid-cols-2 gap-3">
          <Link to="/fuel/review" className="relative rounded-xl border border-border bg-card p-5">
            {unseenReview && <span className="absolute right-4 top-4 h-2 w-2 rounded-full bg-primary" aria-label="New" />}
            <p className="font-serif italic text-xl">Weekly review</p>
            <p className="mt-1 text-[12px] text-muted-foreground">Every Monday</p>
          </Link>
          <Link to="/fuel/recipes" className="rounded-xl border border-border bg-card p-5">
            <p className="font-serif italic text-xl">Recipes</p>
            <p className="mt-1 text-[12px] text-muted-foreground">Robbe's recipe book</p>
          </Link>
          <Link to="/fuel/how-i-eat" className="rounded-xl border border-border bg-card p-5">
            <p className="font-serif italic text-xl">How I eat</p>
            <p className="mt-1 text-[12px] text-muted-foreground">The principles</p>
          </Link>
          <button onClick={() => setEditing(true)} className="rounded-xl border border-border bg-card p-5 text-left">
            <p className="font-serif italic text-xl">Settings</p>
            <p className="mt-1 text-[12px] text-muted-foreground">Goal, weight, numbers</p>
          </button>
        </nav>
        <p className="mt-6 text-[11px] leading-relaxed text-muted-foreground">
          Estimates and reviews are generated automatically from Robbe's method and can be off. They are not medical or dietary advice.
        </p>
      </div>
    </div>
  );
};

export default Fuel;
