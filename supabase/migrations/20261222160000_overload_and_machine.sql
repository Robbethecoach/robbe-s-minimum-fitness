-- 1. Progressive overload per exercise: what to add first (in order) and Robbe's own remark.
-- 2. Machine version: another card in the library that members can switch to in a session.
ALTER TABLE public.exercise_library
  ADD COLUMN overload_by TEXT[] NOT NULL DEFAULT '{}'
    CHECK (cardinality(overload_by) <= 3 AND overload_by <@ ARRAY['weight', 'reps', 'range', 'time', 'tempo']),
  ADD COLUMN overload_note TEXT CHECK (char_length(overload_note) <= 160),
  ADD COLUMN machine_id UUID REFERENCES public.exercise_library(id) ON DELETE SET NULL,
  ADD CONSTRAINT exercise_library_machine_other CHECK (machine_id IS NULL OR machine_id <> id);

-- 3. Every set remembers which card was really done, so machine weights never mix with the free version.
ALTER TABLE public.exercise_sets
  ADD COLUMN library_id UUID REFERENCES public.exercise_library(id) ON DELETE RESTRICT;
UPDATE public.exercise_sets s SET library_id = e.library_id FROM public.exercises e WHERE e.id = s.exercise_id AND s.library_id IS NULL;
CREATE INDEX exercise_sets_user_library ON public.exercise_sets (user_id, library_id, logged_at DESC);

CREATE OR REPLACE FUNCTION public.exercise_sets_library() RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.library_id IS NULL THEN
    SELECT e.library_id INTO NEW.library_id FROM public.exercises e WHERE e.id = NEW.exercise_id;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER exercise_sets_library BEFORE INSERT OR UPDATE ON public.exercise_sets
  FOR EACH ROW EXECUTE FUNCTION public.exercise_sets_library();

CREATE OR REPLACE FUNCTION public.complete_session(_workout_block_id UUID, _week_number INT, _day_date DATE, _sets JSONB)
RETURNS UUID LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE cid UUID;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'not signed in'; END IF;
  INSERT INTO public.user_workout_completions (user_id, workout_block_id, week_number, day_date)
  VALUES (auth.uid(), _workout_block_id, _week_number, _day_date)
  ON CONFLICT (user_id, workout_block_id, day_date) DO UPDATE SET week_number = EXCLUDED.week_number
  RETURNING id INTO cid;
  INSERT INTO public.exercise_sets (user_id, completion_id, exercise_id, set_number, weight_kg, reps, rir, library_id)
  SELECT auth.uid(), cid, s.exercise_id, s.set_number, s.weight_kg, s.reps, s.rir, s.library_id
  FROM jsonb_to_recordset(coalesce(_sets, '[]'::jsonb))
    AS s(exercise_id UUID, set_number SMALLINT, weight_kg NUMERIC, reps SMALLINT, rir NUMERIC, library_id UUID)
  ON CONFLICT (completion_id, exercise_id, set_number)
  DO UPDATE SET weight_kg = EXCLUDED.weight_kg, reps = EXCLUDED.reps, rir = EXCLUDED.rir, library_id = EXCLUDED.library_id;
  RETURN cid;
END $$;
