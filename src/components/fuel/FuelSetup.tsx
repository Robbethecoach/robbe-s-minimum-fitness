import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import type { FuelProfileRow } from '@/hooks/useFuel';

const label = 'text-[12px] font-medium uppercase tracking-[0.08em] text-muted-foreground';
const input = 'w-full rounded-lg border border-border bg-card px-4 py-3 text-sm focus:outline-none focus:ring-1 focus:ring-foreground/30';

const Choice = <T extends string | number>({ value, options, onChange }: { value: T; options: { v: T; l: string }[]; onChange: (v: T) => void }) => (
  <div className="mt-2 flex flex-wrap gap-2">
    {options.map((o) => (
      <button
        key={String(o.v)}
        type="button"
        onClick={() => onChange(o.v)}
        className={`rounded-full border px-4 py-2 text-[13px] ${value === o.v ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card'}`}
      >
        {o.l}
      </button>
    ))}
  </div>
);

/** Fuel intake: the few answers behind the member's protein, fibre and energy targets. */
const FuelSetup = ({ existing, onDone }: { existing?: FuelProfileRow | null; onDone?: () => void }) => {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [f, setF] = useState({
    sex: existing?.sex ?? ('' as '' | 'female' | 'male'),
    birth_year: existing ? String(existing.birth_year) : '',
    height_cm: existing ? String(existing.height_cm) : '',
    weight_kg: existing ? String(existing.weight_kg) : '',
    goal: existing?.goal ?? ('maintain' as FuelProfileRow['goal']),
    daytime: existing?.daytime ?? 0,
    steps: existing?.steps ?? 1,
    other_sport: existing?.other_sport ?? 0,
    diet: existing?.diet ?? ('omnivore' as FuelProfileRow['diet']),
    show_numbers: existing?.show_numbers ?? true,
  });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((p) => ({ ...p, [k]: v }));
  const num = (v: string) => Number(v.replace(',', '.'));

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const year = num(f.birth_year), h = num(f.height_cm), w = num(f.weight_kg);
    if (!f.sex) return setError('Pick female or male (used for the energy formula).');
    if (!(year >= 1920 && year <= 2012)) return setError('Birth year looks off.');
    if (!(h >= 120 && h <= 230)) return setError('Height in cm, between 120 and 230.');
    if (!(w >= 30 && w <= 300)) return setError('Weight in kg, between 30 and 300.');
    setSaving(true);
    const { error: err } = await supabase.from('fuel_profiles').upsert({
      user_id: user!.id, sex: f.sex, birth_year: year, height_cm: h, weight_kg: w, goal: f.goal,
      daytime: f.daytime, steps: f.steps, other_sport: f.other_sport, diet: f.diet, show_numbers: f.show_numbers,
      updated_at: new Date().toISOString(),
    });
    setSaving(false);
    if (err) return setError('Could not save. Try again.');
    await qc.invalidateQueries({ queryKey: ['fuel_profile', user!.id] });
    onDone?.();
  };

  return (
    <form onSubmit={save} className="space-y-6">
      <div>
        <p className={label}>Goal</p>
        <Choice value={f.goal} onChange={(v) => set('goal', v)} options={[{ v: 'fat_loss', l: 'Lose fat' }, { v: 'maintain', l: 'Maintain' }, { v: 'build_muscle', l: 'Build muscle' }]} />
      </div>
      <div>
        <p className={label}>Sex</p>
        <Choice value={f.sex} onChange={(v) => set('sex', v)} options={[{ v: 'female', l: 'Female' }, { v: 'male', l: 'Male' }]} />
      </div>
      <div className="grid grid-cols-3 gap-3">
        <label><span className={label}>Born</span><input className={`${input} mt-2`} inputMode="numeric" placeholder="1990" value={f.birth_year} onChange={(e) => set('birth_year', e.target.value)} /></label>
        <label><span className={label}>Height cm</span><input className={`${input} mt-2`} inputMode="decimal" placeholder="175" value={f.height_cm} onChange={(e) => set('height_cm', e.target.value)} /></label>
        <label><span className={label}>Weight kg</span><input className={`${input} mt-2`} inputMode="decimal" placeholder="72" value={f.weight_kg} onChange={(e) => set('weight_kg', e.target.value)} /></label>
      </div>
      <div>
        <p className={label}>Your day job</p>
        <Choice value={f.daytime} onChange={(v) => set('daytime', v)} options={[{ v: 0, l: 'Mostly sitting' }, { v: 1, l: 'Partly on my feet' }, { v: 2, l: 'Physically heavy' }]} />
      </div>
      <div>
        <p className={label}>Steps a day, outside training</p>
        <Choice value={f.steps} onChange={(v) => set('steps', v)} options={[{ v: 0, l: 'Under 5k' }, { v: 1, l: '5–8k' }, { v: 2, l: '8–12k' }, { v: 3, l: 'Over 12k' }]} />
      </div>
      <div>
        <p className={label}>Other sport a week</p>
        <Choice value={f.other_sport} onChange={(v) => set('other_sport', v)} options={[{ v: 0, l: 'None' }, { v: 1, l: '1–3 hours' }, { v: 2, l: 'More than 3 hours' }]} />
      </div>
      <div>
        <p className={label}>I eat</p>
        <Choice value={f.diet} onChange={(v) => set('diet', v)} options={[{ v: 'omnivore', l: 'Everything' }, { v: 'vegetarian', l: 'Vegetarian' }, { v: 'vegan', l: 'Vegan' }]} />
      </div>
      <label className="flex items-start gap-3 rounded-lg border border-border bg-card p-4">
        <input type="checkbox" className="mt-1" checked={!f.show_numbers} onChange={(e) => set('show_numbers', !e.target.checked)} />
        <span className="text-[13px] leading-relaxed">Hide the numbers. You keep the diary and the weekly review, without calories or grams.</span>
      </label>
      {error && <p className="text-[13px] text-destructive">{error}</p>}
      <button disabled={saving} className="w-full rounded-lg bg-primary px-8 py-[14px] text-[13px] font-medium uppercase tracking-[0.08em] text-primary-foreground disabled:opacity-60">
        {saving ? 'Saving…' : existing ? 'Save' : 'Show my targets'}
      </button>
    </form>
  );
};

export default FuelSetup;
