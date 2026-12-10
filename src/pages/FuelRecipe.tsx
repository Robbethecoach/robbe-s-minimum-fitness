import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import { ChevronLeft, Minus, Plus } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { recipeImageUrl } from '@/hooks/useFuel';
import { callFunction } from '@/lib/functions';
import { MEALS, type Meal, formatAmount, scaleIngredients } from '@/lib/fuel';
import AiLabel from '@/components/AiLabel';
import type { RecipeRow } from './FuelRecipes';

const label = 'text-[12px] font-medium uppercase tracking-[0.08em] text-muted-foreground';
const MEAL_LABEL: Record<Meal, string> = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner', snack: 'Snack' };

/** /fuel/recipes/:id — one recipe, its AI veggie/vegan variants, portion scaling, "I ate this". */
const FuelRecipe = () => {
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const { user } = useAuth();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [servings, setServings] = useState<number | null>(null);
  const [logMeal, setLogMeal] = useState<Meal | null>(null);
  const [saving, setSaving] = useState(false);

  const { data: all = [] } = useQuery({
    queryKey: ['recipe', id],
    queryFn: async () => {
      const { data, error } = await supabase.from('recipes').select('*').or(`id.eq.${id},variant_of.eq.${id}`);
      if (error) throw error;
      return data as unknown as RecipeRow[];
    },
    enabled: !!id,
  });
  const original = all.find((r) => r.id === id);
  const kind = params.get('v');
  const recipe = all.find((r) => r.variant_kind === kind) ?? original;
  if (!original || !recipe) return <div className="min-h-screen px-6 pt-24"><p className="mx-auto max-w-lg text-[13px] text-muted-foreground">Loading…</p></div>;

  const n = servings ?? recipe.servings;
  const items = scaleIngredients(recipe.ingredients ?? [], recipe.servings, n);
  const img = recipeImageUrl(original.image_path);
  const tabs = [{ k: null, l: 'Original' }, ...all.filter((r) => r.variant_kind).sort((a, b) => (a.variant_kind === 'vegetarian' ? -1 : b.variant_kind === 'vegetarian' ? 1 : 0)).map((r) => ({ k: r.variant_kind, l: r.variant_kind === 'vegan' ? 'Vegan' : 'Vegetarian' }))];

  const logIt = async (meal: Meal) => {
    if (!user) return;
    setSaving(true);
    const { data: row, error } = await supabase
      .from('food_logs')
      .insert({ user_id: user.id, eaten_on: format(new Date(), 'yyyy-MM-dd'), meal, recipe_id: recipe.id, note: `${recipe.title} (1 serving)` })
      .select('id')
      .single();
    if (!error && row) {
      await callFunction('fuel-estimate', { log_id: row.id }).catch(() => undefined);
      qc.invalidateQueries({ queryKey: ['food_logs'] });
      navigate('/fuel');
    }
    setSaving(false);
  };

  return (
    <div className="min-h-screen pb-28">
      {img && <img src={img} alt="" className="h-64 w-full object-cover md:h-80" />}
      <div className={`mx-auto max-w-lg px-6 ${img ? 'pt-6' : 'pt-20 md:pt-24'}`}>
        <Link to="/fuel/recipes" className="inline-flex items-center gap-1 text-[13px] text-muted-foreground"><ChevronLeft className="h-4 w-4" /> Recipes</Link>
        <h1 className="mt-2 font-serif italic text-4xl leading-tight">{recipe.title}</h1>
        {recipe.intro && <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">{recipe.intro}</p>}

        {tabs.length > 1 && (
          <div className="mt-5 flex gap-2">
            {tabs.map((t) => (
              <button key={t.l} onClick={() => { setServings(null); setParams(t.k ? { v: t.k } : {}); }}
                className={`rounded-full border px-4 py-1.5 text-[13px] ${recipe.variant_kind === t.k ? 'border-primary bg-primary text-primary-foreground' : 'border-border'}`}>
                {t.l}
              </button>
            ))}
          </div>
        )}
        {recipe.variant_note && (
          <p className="mt-3 flex items-start gap-2 text-[13px] text-muted-foreground"><AiLabel className="shrink-0" />{recipe.variant_note}</p>
        )}

        <div className="mt-6 grid grid-cols-3 gap-3 text-center">
          {[
            ['Protein', recipe.protein_g, 'g'],
            ['Fibre', recipe.fibre_g, 'g'],
            ['Energy', recipe.kcal, 'kcal'],
          ].map(([k, v, u]) => (
            <div key={k as string} className="rounded-xl border border-border bg-card p-3">
              <p className="text-[11px] uppercase tracking-[0.08em] text-muted-foreground">{k}</p>
              <p className="mt-1 text-lg">{v != null ? `${Math.round(Number(v))} ${u}` : '–'}</p>
            </div>
          ))}
        </div>
        <p className="mt-2 text-[11px] text-muted-foreground">Per serving, estimated.</p>

        <section className="mt-8">
          <div className="flex items-center justify-between">
            <p className={label}>Ingredients</p>
            <div className="flex items-center gap-3">
              <button aria-label="Fewer servings" onClick={() => setServings(Math.max(1, n - 1))} className="rounded-full border border-border p-1.5"><Minus className="h-3.5 w-3.5" /></button>
              <span className="text-[13px]">{n} {n === 1 ? 'serving' : 'servings'}</span>
              <button aria-label="More servings" onClick={() => setServings(Math.min(12, n + 1))} className="rounded-full border border-border p-1.5"><Plus className="h-3.5 w-3.5" /></button>
            </div>
          </div>
          <ul className="mt-3 divide-y divide-border border-y border-border">
            {items.map((i, idx) => (
              <li key={idx} className="flex gap-4 py-2.5 text-[14px]">
                <span className="w-20 shrink-0 text-muted-foreground">{i.amount != null ? `${formatAmount(i.amount, i.unit)} ${i.unit}`.trim() : ''}</span>
                <span>{i.name}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="mt-8">
          <p className={label}>Method</p>
          <ol className="mt-3 space-y-4">
            {recipe.steps.map((s, idx) => (
              <li key={idx} className="flex gap-4 text-[14px] leading-relaxed">
                <span className="font-serif italic text-xl leading-none text-muted-foreground">{idx + 1}</span>
                <span>{s}</span>
              </li>
            ))}
          </ol>
        </section>

        <section className="mt-10 rounded-xl border border-border bg-card p-5">
          <p className={label}>I ate this today</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {MEALS.map((m) => (
              <button key={m} onClick={() => setLogMeal(m)} className={`rounded-full border px-4 py-1.5 text-[13px] ${logMeal === m ? 'border-primary bg-primary text-primary-foreground' : 'border-border'}`}>
                {MEAL_LABEL[m]}
              </button>
            ))}
          </div>
          <button disabled={!logMeal || saving} onClick={() => logMeal && logIt(logMeal)}
            className="mt-4 w-full rounded-lg bg-primary px-6 py-3 text-[13px] font-medium uppercase tracking-[0.08em] text-primary-foreground disabled:opacity-50">
            {saving ? 'Logging…' : 'Log one serving'}
          </button>
        </section>
      </div>
    </div>
  );
};

export default FuelRecipe;
