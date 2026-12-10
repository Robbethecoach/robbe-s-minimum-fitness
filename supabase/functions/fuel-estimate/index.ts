// Food diary estimate: a member logs a meal (text, photo or a recipe from the book); this writes
// a kcal / protein / fibre range (Arne briefing format). Signals of an unhealthy relationship with food
// open a food_relationship flag: the app then drops the numbers and shows the dietitian referral card.
import { admin, cors, json, userFrom } from '../_shared/common.ts';
import { FUEL_VOICE, MODEL_FAST, aiConfigured, askJson, toBase64 } from '../_shared/ai.ts';

interface Estimate {
  kcal_low: number; kcal_high: number;
  protein_low: number; protein_high: number;
  fibre_low: number; fibre_high: number;
  note: string;
  concern: boolean;
  concern_reason?: string;
}

const SYSTEM = `${FUEL_VOICE}

Task: estimate what one logged meal contains. Use typical European portions and products unless the text says otherwise.
Give honest RANGES (low–high), wider when the input is vague or the photo hides things (oil, sauces, portion size).
"note": one short sentence on the biggest uncertainty, or one practical observation (max 20 words). No judgement.
"concern": true only if the member's own words show an unhealthy relationship with food: guilt or shame about eating,
compensating (skipping meals, purging or extra exercise to "earn" or "burn off" food), fear of foods, obsessive weighing,
or eating far too little on purpose. Ordinary dieting language ("trying to eat less sugar") is not a concern.
Reply with JSON only:
{"kcal_low":0,"kcal_high":0,"protein_low":0,"protein_high":0,"fibre_low":0,"fibre_high":0,"note":"","concern":false,"concern_reason":""}`;

const clampInt = (n: unknown, max: number) => Math.max(0, Math.min(max, Math.round(Number(n) || 0)));

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const user = await userFrom(req);
  if (!user) return json({ error: 'unauthorized' }, 401);
  const { log_id } = await req.json().catch(() => ({}));
  if (!log_id) return json({ error: 'log_id required' }, 400);

  const db = admin();
  const { data: log } = await db.from('food_logs').select('*').eq('id', log_id).eq('user_id', user.id).maybeSingle();
  if (!log) return json({ error: 'not_found' }, 404);

  const save = (e: Partial<Estimate> & { status: string }) =>
    db.from('food_logs').update({
      status: e.status,
      kcal_low: e.kcal_low ?? null, kcal_high: e.kcal_high ?? null,
      protein_low: e.protein_low ?? null, protein_high: e.protein_high ?? null,
      fibre_low: e.fibre_low ?? null, fibre_high: e.fibre_high ?? null,
      estimate_note: e.note ?? null,
    }).eq('id', log_id);

  try {
    // A recipe from the book with numbers and no extra note: use the recipe's per-serving values (±10%).
    let recipeText = '';
    if (log.recipe_id) {
      const { data: r } = await db.from('recipes').select('title, servings, ingredients, kcal, protein_g, fibre_g').eq('id', log.recipe_id).maybeSingle();
      if (r && r.kcal != null && !log.photo_path && (!log.note || log.note.startsWith(r.title))) {
        const band = (v: number | null, lo = 0.9, hi = 1.1) => (v == null ? [null, null] : [Math.round(v * lo), Math.round(v * hi)]);
        const [kl, kh] = band(r.kcal); const [pl, ph] = band(r.protein_g); const [fl, fh] = band(r.fibre_g);
        await save({ status: 'estimated', kcal_low: kl!, kcal_high: kh!, protein_low: pl ?? undefined, protein_high: ph ?? undefined, fibre_low: fl ?? undefined, fibre_high: fh ?? undefined, note: `One serving of ${r.title}.` });
        return json({ ok: true, source: 'recipe' });
      }
      if (r) recipeText = `From the recipe book: "${r.title}" (recipe serves ${r.servings}; ingredients: ${JSON.stringify(r.ingredients)}). Assume one serving unless the note says otherwise.`;
    }

    if (!aiConfigured()) {
      await save({ status: 'failed', note: 'Estimates are not switched on yet.' });
      return json({ error: 'ai_not_configured' }, 503);
    }

    const content: Parameters<typeof askJson>[0]['content'] = [];
    if (log.photo_path) {
      const { data: file } = await db.storage.from('food-photos').download(log.photo_path);
      if (file) {
        const type = file.type && file.type.startsWith('image/') && file.type !== 'image/heic' ? file.type : 'image/jpeg';
        content.push({ type: 'image', source: { type: 'base64', media_type: type, data: toBase64(new Uint8Array(await file.arrayBuffer())) } });
      }
    }
    content.push({ type: 'text', text: [`Meal: ${log.meal}.`, recipeText, log.note ? `Member's note: ${log.note}` : 'No note, photo only.'].filter(Boolean).join('\n') });

    const e = await askJson<Estimate>({ model: MODEL_FAST, system: SYSTEM, content, maxTokens: 400 });
    const lowHigh = (a: unknown, b: unknown, max: number) => {
      const lo = clampInt(a, max), hi = clampInt(b, max);
      return [Math.min(lo, hi), Math.max(lo, hi)];
    };
    const [kl, kh] = lowHigh(e.kcal_low, e.kcal_high, 6000);
    const [pl, ph] = lowHigh(e.protein_low, e.protein_high, 400);
    const [fl, fh] = lowHigh(e.fibre_low, e.fibre_high, 150);
    await save({ status: 'estimated', kcal_low: kl, kcal_high: kh, protein_low: pl, protein_high: ph, fibre_low: fl, fibre_high: fh, note: String(e.note ?? '').slice(0, 200) });

    if (e.concern) {
      const { data: open } = await db.from('escalation_flags').select('id').eq('user_id', user.id).eq('category', 'food_relationship').eq('status', 'open').limit(1);
      if (!open?.length) {
        await db.from('escalation_flags').insert({
          user_id: user.id, source: 'engine', category: 'food_relationship', refer_to: 'dietitian',
          detail: `Food diary: ${String(e.concern_reason ?? '').slice(0, 300)}`,
        });
      }
    }
    return json({ ok: true, concern: !!e.concern });
  } catch (err) {
    console.error('fuel-estimate', err);
    await save({ status: 'failed', note: 'Could not estimate this one. Try again later.' });
    return json({ error: String(err) }, 500);
  }
});
