import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ChevronLeft } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { recipeImageUrl, useFuelProfile } from '@/hooks/useFuel';
import { MEALS, type Meal } from '@/lib/fuel';

export interface RecipeRow {
  id: string;
  title: string;
  intro: string | null;
  servings: number;
  minutes: number | null;
  meal: Meal | null;
  ingredients: { amount: number | null; unit: string; name: string }[];
  steps: string[];
  tags: string[];
  kcal: number | null;
  protein_g: number | null;
  fibre_g: number | null;
  image_path: string | null;
  published: boolean;
  variant_of: string | null;
  variant_kind: 'vegetarian' | 'vegan' | null;
  variant_note: string | null;
  created_at: string;
}

const MEAL_LABEL: Record<Meal, string> = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner', snack: 'Snack' };

/** /fuel/recipes — Robbe's recipe book (originals; variants live on the recipe page). */
const FuelRecipes = () => {
  const { data: profile } = useFuelProfile();
  const [meal, setMeal] = useState<Meal | 'all'>('all');
  const { data: recipes = [], isLoading } = useQuery({
    queryKey: ['recipes'],
    queryFn: async () => {
      const { data, error } = await supabase.from('recipes').select('*').eq('published', true).order('created_at', { ascending: false });
      if (error) throw error;
      return data as unknown as RecipeRow[];
    },
  });
  const originals = recipes.filter((r) => !r.variant_of && (meal === 'all' || r.meal === meal));
  const variantFor = (id: string) => recipes.find((r) => r.variant_of === id && r.variant_kind === (profile?.diet === 'omnivore' ? null : profile?.diet));
  const shown = (r: RecipeRow) => {
    const isOk = profile?.diet === 'vegan' ? r.tags.includes('vegan') : profile?.diet === 'vegetarian' ? r.tags.includes('vegetarian') : true;
    return isOk ? r : variantFor(r.id) ?? r;
  };

  return (
    <div className="min-h-screen px-6 pb-28 pt-20 md:pt-24">
      <div className="mx-auto max-w-lg">
        <Link to="/fuel" className="inline-flex items-center gap-1 text-[13px] text-muted-foreground"><ChevronLeft className="h-4 w-4" /> Fuel</Link>
        <h1 className="mt-2 font-serif italic text-4xl md:text-5xl">Recipes</h1>
        <p className="mt-3 text-[14px] text-muted-foreground">What Robbe actually cooks. {profile?.diet && profile.diet !== 'omnivore' ? `Shown ${profile.diet} where there is a variant.` : ''}</p>
        <div className="mt-6 flex flex-wrap gap-2">
          {(['all', ...MEALS] as const).map((m) => (
            <button key={m} onClick={() => setMeal(m)} className={`rounded-full border px-4 py-1.5 text-[13px] ${meal === m ? 'border-primary bg-primary text-primary-foreground' : 'border-border'}`}>
              {m === 'all' ? 'All' : MEAL_LABEL[m]}
            </button>
          ))}
        </div>
        <div className="mt-6 space-y-3">
          {isLoading && <p className="text-[13px] text-muted-foreground">Loading…</p>}
          {!isLoading && !originals.length && <p className="text-[13px] text-muted-foreground">The first recipes are on their way.</p>}
          {originals.map((orig) => {
            const r = shown(orig);
            const img = recipeImageUrl(orig.image_path);
            return (
              <Link key={orig.id} to={`/fuel/recipes/${orig.id}${r.variant_kind ? `?v=${r.variant_kind}` : ''}`} className="flex gap-4 rounded-xl border border-border bg-card p-3">
                {img ? <img src={img} alt="" className="h-20 w-20 shrink-0 rounded-lg object-cover" /> : <div className="h-20 w-20 shrink-0 rounded-lg bg-border" />}
                <div className="min-w-0 py-1">
                  <p className="font-serif italic text-lg leading-tight">{r.title}</p>
                  <p className="mt-1 text-[12px] text-muted-foreground">
                    {[r.minutes ? `${r.minutes} min` : null, r.protein_g != null ? `${Math.round(r.protein_g)} g protein` : null, r.kcal != null ? `${Math.round(r.kcal)} kcal` : null].filter(Boolean).join(' · ')}
                    {r.variant_kind ? ` · ${r.variant_kind}` : ''}
                  </p>
                </div>
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default FuelRecipes;
