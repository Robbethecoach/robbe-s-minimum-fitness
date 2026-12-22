-- Beta readiness (22 Dec 2026): waitlist mail queue, safe set logging, runs in the launch numbers,
-- account deletion that removes everything, visit sources, and the Chain menu.

-- 1. Waitlist: know which emails went out, so a failed or rate-limited send is retried.
ALTER TABLE public.waitlist
  ADD COLUMN IF NOT EXISTS confirm_sent_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS welcome_sent_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS mail_attempts INT NOT NULL DEFAULT 0;

SELECT cron.schedule('waitlist-mail-retry', '*/10 * * * *', $$
  SELECT net.http_post(
    url := 'https://tmthanzdkvqutkajsyji.supabase.co/functions/v1/waitlist',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-token', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'trial_reminders_token')
    ),
    body := '{"action":"retry"}'::jsonb,
    timeout_milliseconds := 60000
  );
$$);

-- 2. Visits: the ?ref= / utm_source tag of the link that brought someone in.
ALTER TABLE public.app_visits ADD COLUMN IF NOT EXISTS ref TEXT CHECK (char_length(ref) <= 60);

-- 3. A session and its sets are saved together or not at all, and saving again is safe.
CREATE OR REPLACE FUNCTION public.complete_session(_workout_block_id UUID, _week_number INT, _day_date DATE, _sets JSONB)
RETURNS UUID LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE cid UUID;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'not signed in'; END IF;
  INSERT INTO public.user_workout_completions (user_id, workout_block_id, week_number, day_date)
  VALUES (auth.uid(), _workout_block_id, _week_number, _day_date)
  ON CONFLICT (user_id, workout_block_id, day_date) DO UPDATE SET week_number = EXCLUDED.week_number
  RETURNING id INTO cid;
  INSERT INTO public.exercise_sets (user_id, completion_id, exercise_id, set_number, weight_kg, reps, rir)
  SELECT auth.uid(), cid, s.exercise_id, s.set_number, s.weight_kg, s.reps, s.rir
  FROM jsonb_to_recordset(coalesce(_sets, '[]'::jsonb))
    AS s(exercise_id UUID, set_number SMALLINT, weight_kg NUMERIC, reps SMALLINT, rir NUMERIC)
  ON CONFLICT (completion_id, exercise_id, set_number)
  DO UPDATE SET weight_kg = EXCLUDED.weight_kg, reps = EXCLUDED.reps, rir = EXCLUDED.rir;
  RETURN cid;
END $$;
REVOKE EXECUTE ON FUNCTION public.complete_session(UUID, INT, DATE, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.complete_session(UUID, INT, DATE, JSONB) TO authenticated;

-- Holds are logged in seconds in the same column, so 100 was too low.
ALTER TABLE public.exercise_sets DROP CONSTRAINT IF EXISTS exercise_sets_reps_check;
ALTER TABLE public.exercise_sets ADD CONSTRAINT exercise_sets_reps_check CHECK (reps BETWEEN 0 AND 1000);

-- 4. Taking an exercise out of a block can no longer delete sets members logged on it.
ALTER TABLE public.exercise_sets DROP CONSTRAINT IF EXISTS exercise_sets_exercise_id_fkey;
ALTER TABLE public.exercise_sets ADD CONSTRAINT exercise_sets_exercise_id_fkey
  FOREIGN KEY (exercise_id) REFERENCES public.exercises(id) ON DELETE RESTRICT;

-- 5. Deleting an account deletes the profile and the sessions too.
ALTER TABLE public.user_profiles ADD CONSTRAINT user_profiles_user_id_fkey
  FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public.user_workout_completions ADD CONSTRAINT user_workout_completions_user_id_fkey
  FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public.chain_user_progress ADD CONSTRAINT chain_user_progress_user_id_fkey
  FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

-- 6. Runs count as sessions in the launch numbers.
DO $do$
DECLARE
  def TEXT := pg_get_functiondef('public.launch_stats()'::regprocedure);
  old TEXT := 'SELECT c.user_id, c.completed_at FROM public.user_workout_completions c JOIN m USING (user_id)';
BEGIN
  IF position('public.run_logs' IN def) > 0 THEN RETURN; END IF;
  IF position(old IN def) = 0 THEN RAISE EXCEPTION 'launch_stats has changed: update this migration'; END IF;
  EXECUTE replace(def, old, old || '
    UNION ALL
    SELECT r.user_id, r.created_at FROM public.run_logs r JOIN m USING (user_id)');
END $do$;

-- 7. The Chain: a menu of links (Robbe's 14, agreed 3 Dec), the member's own choice, and one row per link done.
CREATE TABLE public.chain_links (
  key TEXT PRIMARY KEY CHECK (key ~ '^[a-z0-9_]{2,40}$'),
  pillar TEXT NOT NULL CHECK (pillar IN ('Move', 'Fuel', 'Recover')),
  title TEXT NOT NULL CHECK (char_length(title) BETWEEN 1 AND 80),
  done_when TEXT NOT NULL CHECK (char_length(done_when) <= 200),
  -- Which days the link is due: every day, days without training, the evening before training, Monday to Friday.
  due TEXT NOT NULL DEFAULT 'daily' CHECK (due IN ('daily', 'rest_day', 'before_training', 'weekday')),
  sort_order INT NOT NULL DEFAULT 0,
  active BOOLEAN NOT NULL DEFAULT true
);
CREATE TABLE public.chain_choices (
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  link_key TEXT NOT NULL REFERENCES public.chain_links(key) ON DELETE CASCADE,
  starts_on DATE NOT NULL DEFAULT CURRENT_DATE,
  PRIMARY KEY (user_id, link_key)
);
CREATE TABLE public.chain_logs (
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  link_key TEXT NOT NULL REFERENCES public.chain_links(key) ON DELETE CASCADE,
  day_date DATE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, link_key, day_date)
);
ALTER TABLE public.chain_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chain_choices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chain_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members read the chain menu" ON public.chain_links FOR SELECT TO authenticated USING (public.has_access(auth.uid()));
CREATE POLICY "Admin manages the chain menu" ON public.chain_links FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Own chain choices" ON public.chain_choices FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Admin reads chain choices" ON public.chain_choices FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Own chain logs" ON public.chain_logs FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Admin reads chain logs" ON public.chain_logs FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));
GRANT SELECT, INSERT, UPDATE, DELETE ON public.chain_links, public.chain_choices, public.chain_logs TO authenticated;
GRANT ALL ON public.chain_links, public.chain_choices, public.chain_logs TO service_role;

INSERT INTO public.chain_links (key, pillar, title, done_when, due, sort_order) VALUES
  ('rest_day_walk', 'Move', 'Walk on rest days', '8,000 steps or a 30-minute walk on a non-training day', 'rest_day', 1),
  ('move_every_hour', 'Move', 'Move every hour', 'Up and moving at least 5 times during your workday', 'weekday', 2),
  ('mobility_snack', 'Move', 'Mobility snack', '10 minutes of exercises from your C/D sessions', 'daily', 3),
  ('plan_session', 'Move', 'Plan tomorrow''s session', 'Time blocked and bag packed the evening before', 'before_training', 4),
  ('protein_every_meal', 'Fuel', 'Protein at every meal', 'A palm-sized portion at 3 meals', 'daily', 5),
  ('two_fists_plants', 'Fuel', 'Two fists of plants', 'Vegetables or fruit at lunch and dinner', 'daily', 6),
  ('water', 'Fuel', '2 litres of water', 'Done before dinner', 'daily', 7),
  ('meal_prep', 'Fuel', 'Meal prep', 'At least 2 portions cooked ahead, on a rest day', 'rest_day', 8),
  ('no_alcohol', 'Fuel', 'No alcohol today', 'Nothing all day', 'daily', 9),
  ('fuel_focus', 'Fuel', 'Your Fuel focus', 'The one habit from your weekly Fuel review', 'daily', 10),
  ('same_bedtime', 'Recover', 'Same bedtime', 'Lights out within 30 minutes of your usual time', 'daily', 11),
  ('screens_off', 'Recover', 'Screens off before bed', 'No phone or screen in the last 30 minutes', 'daily', 12),
  ('morning_daylight', 'Recover', 'Morning daylight', '10 minutes outside before noon', 'daily', 13),
  ('downshift', 'Recover', 'Downshift', '5 minutes of slow breathing, for example box breathing', 'daily', 14);
