// Recipe book: Robbe adds a recipe, this generates the vegetarian and vegan variants once (stored, labelled).
// Also fills per-serving kcal / protein / fibre when Robbe left them empty. Admin only.
import { admin, cors, json, userFrom } from '../_shared/common.ts';
import { FUEL_VOICE, MODEL_REVIEW, aiConfigured, askJson } from '../_shared/ai.ts';

interface Variant {
  title: string;
  ingredients: { amount: number | null; unit: string; name: string }[];
  steps: string[];
  kcal: number; protein_g: number; fibre_g: number;
  note: string;
}
interface Answer {
  original: { kcal: number; protein_g: number; fibre_g: number; is_vegetarian: boolean; is_vegan: boolean };
  vegetarian: Variant | null;
  vegan: Variant | null;
}

const SYSTEM = `${FUEL_VOICE}

Task: for a recipe from Robbe's recipe book, estimate the original's nutrition per serving and write a vegetarian and a vegan
variant. Keep the dish recognisable, same servings, same structure. Swap animal protein for a protein-rich equivalent
(tofu, tempeh, seitan, legumes, eggs/dairy for vegetarian only) and keep protein as close as you can.
"note": one sentence for members, e.g. "Swaps the chicken for tempeh." If protein per serving drops by more than 15%,
say so plainly in the note with the numbers, e.g. "Protein drops from 42 g to 30 g per serving."
If the original already is vegetarian, set "vegetarian" to null; if it already is vegan, set both to null.
Amounts are for the full recipe (all servings), units g, ml, tsp, tbsp or empty for countables.
Reply with JSON only:
{"original":{"kcal":0,"protein_g":0,"fibre_g":0,"is_vegetarian":false,"is_vegan":false},
 "vegetarian":{"title":"","ingredients":[{"amount":0,"unit":"g","name":""}],"steps":[""],"kcal":0,"protein_g":0,"fibre_g":0,"note":""},
 "vegan":{...same shape...}}`;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const user = await userFrom(req);
  if (!user) return json({ error: 'unauthorized' }, 401);
  const db = admin();
  const { data: isAdmin } = await db.rpc('has_role', { _user_id: user.id, _role: 'admin' });
  if (!isAdmin) return json({ error: 'forbidden' }, 403);
  if (!aiConfigured()) return json({ error: 'ai_not_configured' }, 503);

  const { recipe_id } = await req.json().catch(() => ({}));
  const { data: r } = await db.from('recipes').select('*').eq('id', recipe_id).is('variant_of', null).maybeSingle();
  if (!r) return json({ error: 'not_found' }, 404);

  try {
    const a = await askJson<Answer>({
      model: MODEL_REVIEW,
      system: SYSTEM,
      maxTokens: 3000,
      content: [{ type: 'text', text: JSON.stringify({ title: r.title, servings: r.servings, ingredients: r.ingredients, steps: r.steps }) }],
    });

    const fill: Record<string, number> = {};
    if (r.kcal == null && a.original?.kcal) fill.kcal = Math.round(a.original.kcal);
    if (r.protein_g == null && a.original?.protein_g != null) fill.protein_g = Math.round(a.original.protein_g);
    if (r.fibre_g == null && a.original?.fibre_g != null) fill.fibre_g = Math.round(a.original.fibre_g);
    const tags = new Set<string>(r.tags ?? []);
    if (a.original?.is_vegan) { tags.add('vegan'); tags.add('vegetarian'); } else if (a.original?.is_vegetarian) tags.add('vegetarian');
    await db.from('recipes').update({ ...fill, tags: [...tags], updated_at: new Date().toISOString() }).eq('id', r.id);

    const made: string[] = [];
    for (const kind of ['vegetarian', 'vegan'] as const) {
      const v = a[kind];
      if (!v) continue;
      const { error } = await db.from('recipes').upsert({
        variant_of: r.id, variant_kind: kind,
        title: v.title || `${r.title} (${kind})`,
        intro: r.intro, servings: r.servings, minutes: r.minutes, meal: r.meal,
        ingredients: v.ingredients ?? [], steps: v.steps ?? [],
        tags: kind === 'vegan' ? ['vegan', 'vegetarian'] : ['vegetarian'],
        kcal: Math.round(v.kcal), protein_g: Math.round(v.protein_g), fibre_g: Math.round(v.fibre_g),
        variant_note: String(v.note ?? '').slice(0, 300),
        image_path: r.image_path, published: r.published,
        updated_at: new Date().toISOString(),
      }, { onConflict: 'variant_of,variant_kind' });
      if (error) throw error;
      made.push(kind);
    }
    return json({ ok: true, made });
  } catch (err) {
    console.error('fuel-variants', err);
    return json({ error: String(err) }, 500);
  }
});
