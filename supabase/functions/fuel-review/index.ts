// Weekly Fuel review (Arne briefing structure): short verdict · numbers · what worked (max 3) ·
// where it went wrong (no judgement, find the cause) · one focus for next week.
// Numbers and the kcal adjustment are computed in code; the model only writes the words.
// Callers: pg_cron on Mondays (x-cron-token) for everyone who logged last week; a member for their own
// week ({ week: 'last' | 'current' }); an admin for anyone ({ user_id }).
// An open food_relationship flag or show_numbers = false → habits only, no numbers.
import { admin, cors, json, userFrom } from '../_shared/common.ts';
import { FUEL_VOICE, MODEL_REVIEW, aiConfigured, askJson } from '../_shared/ai.ts';
import { type FuelProfileRow, lastWeekMonday, targets, weeklyAdjustment } from '../_shared/fuel.ts';

const SYSTEM = `${FUEL_VOICE}

Task: write the member's weekly Fuel review from their food diary and the computed numbers.
Structure (JSON only):
{"verdict":"one or two sentences, the honest headline of the week",
 "worked":["max 3 specific things that went well, each one short sentence"],
 "went_wrong":["max 3 moments that went off plan; describe the likely cause (timing, planning, hunger, social), never blame"],
 "focus":"ONE concrete, doable focus for next week, one sentence"}
Rules: refer to real meals from the diary. Protein first, then fibre and plants, then energy.
If "habits_only" is true: do not mention calories, grams, weight or any number; talk about regular meals, plants,
protein at each meal, eating enough and enjoying food.
Do not repeat the "adjustment" text (the app shows it separately) and do not invent other calorie changes.`;

const DAY = 86400000;
const isoDay = (d: Date) => d.toISOString().slice(0, 10);

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const db = admin();
  const body = await req.json().catch(() => ({}));

  // Who and which week.
  let userIds: string[] = [];
  let weekStart = lastWeekMonday();
  const token = req.headers.get('x-cron-token') ?? '';
  const { data: cronOk } = token ? await db.rpc('check_cron_token', { _token: token }) : { data: false };
  if (cronOk) {
    const end = isoDay(new Date(Date.parse(weekStart) + 7 * DAY));
    const { data } = await db.from('food_logs').select('user_id').gte('eaten_on', weekStart).lt('eaten_on', end);
    userIds = [...new Set((data ?? []).map((r) => r.user_id))];
  } else {
    const user = await userFrom(req);
    if (!user) return json({ error: 'unauthorized' }, 401);
    const { data: isAdmin } = await db.rpc('has_role', { _user_id: user.id, _role: 'admin' });
    userIds = [isAdmin && body.user_id ? body.user_id : user.id];
    if (body.week === 'current') weekStart = isoDay(new Date(Date.parse(lastWeekMonday()) + 7 * DAY));
  }
  if (!aiConfigured()) return json({ error: 'ai_not_configured' }, 503);

  const weekEnd = isoDay(new Date(Date.parse(weekStart) + 7 * DAY));
  const results: Record<string, string> = {};

  for (const uid of userIds) {
    try {
      const [{ data: profile }, { data: up }, { data: logs }, { data: checkins }, { data: flags }] = await Promise.all([
        db.from('fuel_profiles').select('*').eq('user_id', uid).maybeSingle(),
        db.from('user_profiles').select('preferred_days').eq('user_id', uid).maybeSingle(),
        db.from('food_logs').select('eaten_on, meal, note, status, kcal_low, kcal_high, protein_low, protein_high, fibre_low, fibre_high, recipe_id')
          .eq('user_id', uid).gte('eaten_on', weekStart).lt('eaten_on', weekEnd).order('eaten_on'),
        db.from('weekly_checkins').select('created_at, weight_kg, nutrition_adherence').eq('user_id', uid)
          .lt('created_at', `${weekEnd}T23:59:59Z`).order('created_at', { ascending: true }).limit(12),
        db.from('escalation_flags').select('id').eq('user_id', uid).eq('category', 'food_relationship').eq('status', 'open').limit(1),
      ]);
      if (!logs?.length) { results[uid] = 'no_logs'; continue; }
      const p = profile as FuelProfileRow | null;
      const habitsOnly = !!flags?.length || p?.show_numbers === false;

      // Numbers: averages per logged day, from range midpoints.
      const days = new Map<string, { kcal: number; protein: number; fibre: number }>();
      for (const l of logs) {
        if (l.status !== 'estimated') continue;
        const d = days.get(l.eaten_on) ?? { kcal: 0, protein: 0, fibre: 0 };
        d.kcal += ((l.kcal_low ?? 0) + (l.kcal_high ?? 0)) / 2;
        d.protein += ((l.protein_low ?? 0) + (l.protein_high ?? 0)) / 2;
        d.fibre += ((l.fibre_low ?? 0) + (l.fibre_high ?? 0)) / 2;
        days.set(l.eaten_on, d);
      }
      const dayVals = [...days.values()];
      const avg = (k: 'kcal' | 'protein' | 'fibre') => (dayVals.length ? Math.round(dayVals.reduce((s, d) => s + d[k], 0) / dayVals.length) : null);
      const loggedDays = new Set(logs.map((l) => l.eaten_on)).size;
      const t = p ? targets(p, Math.min(6, Math.max(3, up?.preferred_days?.length ?? 3))) : null;
      const numbers = { days_logged: loggedDays, meals_logged: logs.length, avg_kcal: avg('kcal'), avg_protein: avg('protein'), avg_fibre: avg('fibre'), target_kcal: t?.kcal ?? null, target_protein: t?.protein ?? null, target_fibre: t?.fibre ?? 30 };

      // Adjustment rule (Arne briefing), only with numbers on.
      const weights = (checkins ?? []).filter((c) => c.weight_kg != null).map((c) => Number(c.weight_kg)).slice(-4);
      const lastAdh = (checkins ?? []).at(-1)?.nutrition_adherence ?? 0;
      const adjustment = !habitsOnly && p ? weeklyAdjustment(p.goal, weights, lastAdh >= 7 || loggedDays >= 5) : null;

      const diary = logs.map((l) => `${l.eaten_on} ${l.meal}: ${l.note ?? (l.recipe_id ? 'recipe from the book' : 'photo')}${!habitsOnly && l.status === 'estimated' ? ` (~${Math.round(((l.kcal_low ?? 0) + (l.kcal_high ?? 0)) / 2)} kcal, ~${Math.round(((l.protein_low ?? 0) + (l.protein_high ?? 0)) / 2)} g protein)` : ''}`).join('\n');
      const facts = { habits_only: habitsOnly, goal: p?.goal ?? 'unknown', diet: p?.diet ?? 'omnivore', numbers: habitsOnly ? undefined : numbers, adjustment };

      const r = await askJson<{ verdict: string; worked: string[]; went_wrong: string[]; focus: string }>({
        model: MODEL_REVIEW, system: SYSTEM, maxTokens: 900,
        content: [{ type: 'text', text: `Facts: ${JSON.stringify(facts)}\n\nDiary (week of ${weekStart}):\n${diary}` }],
      });
      const { error } = await db.from('fuel_reviews').upsert({
        user_id: uid, week_start: weekStart,
        verdict: String(r.verdict ?? '').slice(0, 400),
        worked: (r.worked ?? []).slice(0, 3).map((s) => String(s).slice(0, 240)),
        went_wrong: (r.went_wrong ?? []).slice(0, 3).map((s) => String(s).slice(0, 240)),
        focus: String(r.focus ?? '').slice(0, 240),
        numbers: habitsOnly ? {} : numbers,
        adjustment, habits_only: habitsOnly, seen_at: null, created_at: new Date().toISOString(),
      }, { onConflict: 'user_id,week_start' });
      if (error) throw error;
      results[uid] = 'ok';
    } catch (err) {
      console.error('fuel-review', uid, err);
      results[uid] = String(err);
    }
  }
  return json({ week_start: weekStart, results });
});
