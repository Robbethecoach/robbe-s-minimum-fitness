-- Server-side paywall: coach content is only readable with an active trial/membership (or admin).
-- RESTRICTIVE policies are AND-ed with the existing permissive ones, so nothing else changes.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['exercise_library','exercises','training_blocks','workout_blocks',
                           'accessory_library','mobility_flows','chain_tasks','content_library',
                           'daily_thoughts','recipes']
  LOOP
    IF to_regclass('public.' || t) IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = t AND policyname = 'Paywall: access required'
    ) THEN
      EXECUTE format(
        'CREATE POLICY "Paywall: access required" ON public.%I AS RESTRICTIVE FOR SELECT TO authenticated, anon USING (public.has_access(auth.uid()))', t);
    END IF;
  END LOOP;
END $$;
