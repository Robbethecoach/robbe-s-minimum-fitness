-- Founding member number: the first 50 members who start a paid subscription get #1–#50, in order.
-- Same rule as founding_spots_left() (a spot is taken when stripe_subscription_id is set).
ALTER TABLE public.memberships
  ADD COLUMN IF NOT EXISTS founding_number INT UNIQUE CHECK (founding_number BETWEEN 1 AND 50),
  ADD COLUMN IF NOT EXISTS plan_started_at TIMESTAMPTZ;

CREATE OR REPLACE FUNCTION public.assign_founding_number()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n INT;
BEGIN
  IF NEW.stripe_subscription_id IS NOT NULL AND NEW.plan_started_at IS NULL THEN
    NEW.plan_started_at := now();
  END IF;
  IF NEW.stripe_subscription_id IS NOT NULL AND NEW.founding_number IS NULL THEN
    PERFORM pg_advisory_xact_lock(hashtext('founding_number'));
    SELECT coalesce(max(founding_number), 0) INTO n FROM public.memberships;
    IF n < 50 THEN
      NEW.founding_number := n + 1;
    END IF;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS memberships_founding_number ON public.memberships;
CREATE TRIGGER memberships_founding_number
  BEFORE INSERT OR UPDATE OF stripe_subscription_id ON public.memberships
  FOR EACH ROW EXECUTE FUNCTION public.assign_founding_number();

-- Launch numbers for Feed › Launch. Admin only; members are counted without admin accounts.
CREATE OR REPLACE FUNCTION public.launch_stats()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE result jsonb;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'not allowed';
  END IF;

  WITH m AS (
    SELECT ms.* FROM public.memberships ms WHERE NOT public.has_role(ms.user_id, 'admin')
  ),
  done AS (
    SELECT c.user_id, c.completed_at FROM public.user_workout_completions c JOIN m USING (user_id)
  ),
  week1 AS (
    SELECT m.user_id FROM m JOIN done d ON d.user_id = m.user_id
    WHERE d.completed_at < m.created_at + interval '7 days'
    GROUP BY m.user_id HAVING count(*) >= 2
  ),
  active7 AS (
    SELECT user_id FROM done WHERE completed_at > now() - interval '7 days' GROUP BY user_id HAVING count(*) >= 2
  ),
  days AS (
    SELECT generate_series((now() AT TIME ZONE 'Europe/Brussels')::date - 13, (now() AT TIME ZONE 'Europe/Brussels')::date, interval '1 day')::date AS day
  )
  SELECT jsonb_build_object(
    'waitlist_confirmed', (SELECT count(*) FROM public.waitlist WHERE confirmed_at IS NOT NULL AND unsubscribed_at IS NULL),
    'waitlist_pending', (SELECT count(*) FROM public.waitlist WHERE confirmed_at IS NULL AND unsubscribed_at IS NULL),
    'waitlist_last_24h', (SELECT count(*) FROM public.waitlist WHERE confirmed_at > now() - interval '24 hours'),
    'members', (SELECT count(*) FROM m),
    'in_free_days', (SELECT count(*) FROM m WHERE status = 'trial' AND stripe_subscription_id IS NULL AND trial_ends_at > now()),
    'free_days_ended', (SELECT count(*) FROM m WHERE status = 'trial' AND stripe_subscription_id IS NULL AND trial_ends_at <= now()),
    'plan_chosen', (SELECT count(*) FROM m WHERE stripe_subscription_id IS NOT NULL),
    'paying', (SELECT count(*) FROM m WHERE status IN ('active', 'past_due')),
    'canceled', (SELECT count(*) FROM m WHERE status = 'canceled'),
    'founding_taken', (SELECT count(*) FROM public.memberships WHERE founding_number IS NOT NULL),
    'founding_left', public.founding_spots_left(),
    'onboarded', (SELECT count(*) FROM m JOIN public.user_profiles p USING (user_id) WHERE p.onboarding_completed),
    'trained_twice_week1', (SELECT count(*) FROM week1),
    'with_access', (SELECT count(*) FROM m WHERE public.has_access(m.user_id)),
    'weekly_active', (SELECT count(*) FROM active7 JOIN m USING (user_id) WHERE public.has_access(m.user_id)),
    'by_day', (
      SELECT jsonb_agg(jsonb_build_object(
        'day', d.day,
        'waitlist', (SELECT count(*) FROM public.waitlist w WHERE (w.created_at AT TIME ZONE 'Europe/Brussels')::date = d.day),
        'members', (SELECT count(*) FROM m WHERE (m.created_at AT TIME ZONE 'Europe/Brussels')::date = d.day),
        'plans', (SELECT count(*) FROM m WHERE (m.plan_started_at AT TIME ZONE 'Europe/Brussels')::date = d.day)
      ) ORDER BY d.day) FROM days d
    ),
    'founders', (
      SELECT coalesce(jsonb_agg(jsonb_build_object('number', ms.founding_number, 'email', u.email, 'plan', ms.plan, 'status', ms.status) ORDER BY ms.founding_number), '[]'::jsonb)
      FROM public.memberships ms JOIN auth.users u ON u.id = ms.user_id WHERE ms.founding_number IS NOT NULL
    )
  ) INTO result;
  RETURN result;
END $$;

REVOKE ALL ON FUNCTION public.launch_stats() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.launch_stats() TO authenticated;
REVOKE ALL ON FUNCTION public.assign_founding_number() FROM public, anon, authenticated;
