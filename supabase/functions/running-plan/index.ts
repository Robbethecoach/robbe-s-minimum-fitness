// Running plan for one 4-week block (decided 10 Dec 2026).
// The AI writes the plan; checkPlan() (HOME TURF checklist) decides. Up to 3 attempts, the errors are fed back.
// Paces, heart rates and km always come from code (zones from the member's 30-minute test, never from goal time).
// AI off or 3 failures → the rules-only plan, so a member is never left without runs.
// _shared/running.ts is a copy of src/lib/running.ts (tested there).
import { admin, cors, json, userFrom } from '../_shared/common.ts';
import { MODEL_REVIEW, aiConfigured, askJson } from '../_shared/ai.ts';
import { DAYS, type PlanContext, type RunPlan, type Weekday, checkPlan, fillTargets, fitBasicPlan } from '../_shared/running.ts';

const GOAL_LABEL: Record<string, string> = { '5k': '5 km', '10k': '10 km', half_marathon: 'half marathon', marathon: 'marathon' };

const SYSTEM = `You are the running-plan writer for Generalist Fitness, an evidence-based training app built on Robbe's method.
You write ONE 4-week block (or the number of weeks given) of running for one member. Strength sessions A and B
(heavy legs: A = squat pattern, B = hinge pattern) and mobility C/D are already fixed in the member's week.

The plan must follow the HOME TURF checklist exactly:
- Weekly volume rises at most 10% per week. Rest weeks follow the block: 3 build weeks + 1 rest week (newer runners
  with under 2 years of running hold week 3 at week 2's volume).
- Polarised: 75–95% of running TIME is easy (zone 1–2). Hard time = minutes at zone 3 or above.
- Session types: easy (zone 1–2), long (zone 2), tempo (zone 3), intervals (zone 4–5). Use all four across the block
  where the volume allows; at most two hard sessions (tempo/intervals) a week, never on back-to-back days.
- Never tempo or intervals the day before a heavy legs session (A or B).
- Paces come from the member's test zones; you only give zones and minutes, never paces or goal-time pace.
- Taper: in the 2 weeks before the race, volume about half of the biggest week, keep a little intensity.
  After the race: easy running only.
- Long runs on the last run day of the week when possible, and the long run is the longest easy run of the week.
  Build the long run before adding intensity.
Write in plain English, short, calm. "structure" says exactly how to run it, e.g.
"15 min easy · 5 × 3 min zone 4, 2 min easy jog · 10 min easy". "focus" is one sentence per week, "summary" 1–2 sentences.

Reply with JSON only:
{"summary":"","weeks":[{"week":1,"kind":"build|rest|taper|race|recovery","focus":"",
 "sessions":[{"day":"Tue","type":"easy|long|tempo|intervals","title":"","minutes":40,"hard_minutes":0,"zone":2,"structure":""}]}]}`;

const addDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const user = await userFrom(req);
  if (!user) return json({ error: 'unauthorized' }, 401);
  const db = admin();
  const body = await req.json().catch(() => ({}));

  const blockStart = String(body.block_start ?? '');
  const blockWeeks = Math.min(6, Math.max(1, Number(body.block_weeks) || 4));
  const deloadWeek = Math.min(blockWeeks, Math.max(1, Number(body.deload_week) || blockWeeks));
  const speed = Number(body.threshold?.speed_kmh);
  const hr = body.threshold?.hr ? Number(body.threshold.hr) : null;
  const template: Partial<Record<Weekday, string>> = {};
  for (const d of DAYS) if (typeof body.template?.[d] === 'string') template[d] = String(body.template[d]).slice(0, 4);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(blockStart)) return json({ error: 'block_start required' }, 400);
  if (!(speed >= 5 && speed <= 26) || (hr != null && !(hr >= 100 && hr <= 225))) return json({ error: 'test_required' }, 400);
  if (!Object.values(template).includes('RUN')) return json({ error: 'no_run_days' }, 400);

  const { data: existing } = await db.from('running_plans').select('*').eq('user_id', user.id).eq('block_start', blockStart).maybeSingle();
  if (existing && !body.force) return json({ plan: existing });

  const [{ data: profile }, { data: intake }, { data: previous }] = await Promise.all([
    db.from('user_profiles').select('conditioning_goal').eq('user_id', user.id).maybeSingle(),
    db.from('running_intake').select('*').eq('user_id', user.id).maybeSingle(),
    db.from('running_plans').select('plan').eq('user_id', user.id).lt('block_start', blockStart).order('block_start', { ascending: false }).limit(1),
  ]);
  const goal = profile?.conditioning_goal;
  if (!goal || !GOAL_LABEL[goal]) return json({ error: 'no_running_goal' }, 400);
  if (!intake) return json({ error: 'intake_required' }, 400);

  // Baseline: the last build week of the previous block, else what the member runs now.
  const prevBuild = (previous?.[0]?.plan as RunPlan | undefined)?.weeks?.filter((w) => w.kind === 'build').at(-1)?.km;
  const baselineKm = Number(prevBuild ?? intake.km_per_week ?? 0);

  let raceWeek: number | null = null;
  let raceDay: Weekday | null = null;
  if (intake.race_date) {
    const diff = Math.floor((Date.parse(`${intake.race_date}T00:00:00Z`) - Date.parse(`${blockStart}T00:00:00Z`)) / 86400000);
    if (diff >= 0 && diff < blockWeeks * 7) {
      raceWeek = Math.floor(diff / 7) + 1;
      raceDay = DAYS[(new Date(`${intake.race_date}T00:00:00Z`).getUTCDay() + 6) % 7];
    } else if (diff >= blockWeeks * 7 && diff < blockWeeks * 7 + 7) {
      raceWeek = blockWeeks + 1; // race in the first week of the next block: this block ends with the taper week
    }
  }

  const ctx: PlanContext = {
    goal, template, blockWeeks, deloadWeek, baselineKm,
    yearsRunning: Number(intake.years_running ?? 0), raceWeek, raceDay,
    thresholdSpeedKmh: speed, thresholdHr: hr,
  };

  let plan: RunPlan | null = null;
  let source: 'ai' | 'rules' = 'rules';
  let attempts = 0;
  let notes: string[] = [];
  if (aiConfigured()) {
    const brief = {
      goal: GOAL_LABEL[goal],
      race_date: intake.race_date, race_week_in_this_block: raceWeek, race_day: raceDay,
      goal_time: intake.goal_time_sec ? `${Math.floor(intake.goal_time_sec / 3600)}h${String(Math.floor((intake.goal_time_sec % 3600) / 60)).padStart(2, '0')}` : null,
      weeks_in_block: blockWeeks, rest_week: deloadWeek,
      member_week: DAYS.map((d) => `${d}: ${template[d] ?? 'rest'}`).join(', '),
      run_days: DAYS.filter((d) => template[d] === 'RUN'),
      km_per_week_now: baselineKm, years_running: ctx.yearsRunning, other_sports: intake.other_sports ?? null,
      threshold_pace_per_km: `${Math.floor(3600 / speed / 60)}:${String(Math.round((3600 / speed) % 60)).padStart(2, '0')}`,
      easy_speed_kmh: Math.round(speed * 0.75 * 10) / 10,
    };
    let feedback = '';
    while (attempts < 3 && !plan) {
      attempts += 1;
      try {
        const draft = await askJson<RunPlan>({
          model: MODEL_REVIEW, system: SYSTEM, maxTokens: 4000,
          content: [{ type: 'text', text: `Member: ${JSON.stringify(brief)}${feedback}` }],
        });
        const errors = checkPlan(draft, ctx);
        if (!errors.length) { plan = draft; source = 'ai'; }
        else {
          notes = errors;
          feedback = `\n\nYour previous plan broke these rules. Fix all of them and send the full plan again:\n- ${errors.join('\n- ')}`;
        }
      } catch (err) {
        notes = [String(err)];
      }
    }
  } else {
    notes = ['AI not configured: rules-only plan.'];
  }
  if (!plan) plan = fitBasicPlan(ctx);

  const filled = fillTargets(plan, ctx);
  const { data: saved, error } = await db.from('running_plans').upsert({
    user_id: user.id, block_start: blockStart, goal, plan: filled, context: ctx, source, attempts, notes: source === 'ai' ? [] : notes,
    created_at: new Date().toISOString(),
  }, { onConflict: 'user_id,block_start' }).select('*').single();
  if (error) return json({ error: error.message }, 500);
  return json({ plan: saved, block_end: addDays(blockStart, blockWeeks * 7 - 1) });
});
