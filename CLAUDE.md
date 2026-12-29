# RTC APP — Generalist Fitness (called "Minimum Fitness" until 22 Dec 2026)

Membership app for the robbethecoach brand. Product brief lives in the claude.ai project "Minimum fitness" (RTC-APP-project-brief.md).

## Product rules
- No chat and no bot voice. The app gives short plan suggestions with a one-line reason; members accept or dismiss them.
- Everyone follows the same session variation (`workout_blocks` + `exercises` = Robbe's 4-week upload; `day_type` is the session code A–F, optionally U1/U2/L). Per member: focus scores 1–5 and 3–6 days decide which sessions (`src/lib/allocation.ts`), sets scale with the scores (min 2), loads come from logged sets (`src/lib/strength.ts`), deload timing (`member_plans.deload_week`) and overrides from accepted suggestions (`member_exercise_overrides`).
- Every set is logged with weight, reps and RIR (`exercise_sets`). No intervals before a 30-minute test exists (`conditioning_tests`).
- Escalation is a hard rule: pain, injury, under-eating, cycle issues, pregnancy or medical flags → refer to GP / physio / dietitian, never a training tweak.
- Robbe never talks to members. He feeds the method via `robbe_questions` / `robbe_answers` and `method_rules`.

## Stack
React 18 + Vite + TypeScript, Tailwind + shadcn/ui, TanStack Query, Supabase. Package manager: bun (`bun install`, `bun run build`, `bunx vitest run`).

## Conventions
- Plan logic lives in `src/lib/` (allocation, prescription, strength, zones, nutrition, session, feed), pure and tested. Numbers marked PLACEHOLDER are Robbe's to set.
- Robbe's Feed (`/feed`, admin only): exercise library (`exercise_library`: role main/accessory/extra, quality strength/mobility/power, region, pattern, unit, cues, regression/progression, superset ok, EMOM) and 4-week blocks (`training_blocks` → sessions in `workout_blocks` → placements in `exercises.library_id`). `src/lib/session.ts` orders sessions, pairs supersets, drops extras by focus or the member's session length (default 60 min, member is asked) and estimates duration.
- Schema changes: new file in `supabase/migrations/`, RLS on every table, admin checks through `public.has_role(auth.uid(), 'admin')`.
- Members change suggestion status only through `public.decide_suggestion()`.
- Supabase project: `tmthanzdkvqutkajsyji` (rtc-minimum-fitness, Robbe's own org). After a schema change, regenerate `src/integrations/supabase/types.ts`.
- Installable web app (vite-plugin-pwa): Supabase calls are network-only, never cached.
- Brand: cream #F3EEE6, ink #1D1D1B, green #365142; Bodoni Moda (italic display) + Outfit; minimal UI, no gradients.
- Finishing a session goes through `public.complete_session()` (session and sets in one transaction). Exercises with logged sets can't be deleted from a block.
- Per exercise: `overload_by` / `overload_note` = what to add next (`src/lib/overload.ts`, shown from week 2, not in the deload); `machine_id` = the machine version members can switch to. `exercise_sets.library_id` = the card really done: read weight history by it, never through `exercises`.
- Runs can be filled in from a watch file (GPX, TCX, FIT, Garmin zip): `src/lib/runFile.ts`, read on the device, never uploaded. No Strava link: its API policy bans AI use, keeping data over 7 days and combining it (checked 22 Dec 2026).
- The Chain: `chain_links` (menu), `chain_choices`, `chain_logs`; rules in `src/lib/chain.ts`. The old `chain_tasks` / `chain_user_progress` tables are unused.
- Lists that can pass 1,000 rows are read with `fetchAll` (`src/lib/fetchAll.ts`).
- Beta offer (4–31 Jan 2027): 25 free testers (`memberships.beta_tester`) + 50 founding spots. Both can buy the pass: €100 once for 12 weeks (1 Feb–25 Apr, `pass_*` columns, plan `beta-12w`), no renewal; a founding invite only gives access once paid. After the beta: €49/4w or €250/6m by choice. The dates live in three places that must match: `src/lib/beta.ts`, `BETA` in `supabase/functions/_shared/common.ts`, `public.beta_ends_at()`.
- Edge functions are deployed as one bundled file each: `npx esbuild supabase/functions/<fn>/index.ts --bundle --format=esm --target=esnext --external:npm:* --charset=utf8`. Edit the source here, never the deployed bundle. `verify_jwt` is true only for functions a signed-in member or Robbe calls.
