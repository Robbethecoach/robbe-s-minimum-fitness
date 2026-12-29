-- Beta (decided 29 Dec 2026): 4–31 January free. 25 testers, plus 50 founding spots that pay EUR 100 once for
-- 3 blocks (12 weeks, 1 Feb – 25 Apr) and train along in the beta right away. Testers can buy the same 3 blocks.
CREATE FUNCTION public.beta_ends_at() RETURNS TIMESTAMPTZ LANGUAGE sql IMMUTABLE SET search_path = public
AS $$ SELECT TIMESTAMPTZ '2027-01-31 23:00:00+00' $$;

ALTER TABLE public.memberships
  ADD COLUMN beta_tester BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN pass_paid_at TIMESTAMPTZ,
  ADD COLUMN pass_starts_at TIMESTAMPTZ,
  ADD COLUMN pass_ends_at TIMESTAMPTZ,
  ADD COLUMN pass_payment TEXT UNIQUE,
  DROP CONSTRAINT memberships_plan_check,
  ADD CONSTRAINT memberships_plan_check CHECK (plan IN ('founding-4w', 'founding-6m', 'regular-4w', 'regular-6m', 'beta-12w'));
ALTER TABLE public.invites ADD COLUMN kind TEXT NOT NULL DEFAULT 'standard' CHECK (kind IN ('standard', 'beta', 'founding'));
ALTER TABLE public.waitlist ADD COLUMN invite_kind TEXT CHECK (invite_kind IN ('standard', 'beta', 'founding'));

-- A pass gives access from the day it is paid until its last day.
CREATE OR REPLACE FUNCTION public.has_access(_user_id UUID) RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.has_role(_user_id, 'admin') OR EXISTS (
    SELECT 1 FROM public.memberships m
    WHERE m.user_id = _user_id
      AND (m.status IN ('active', 'past_due')
           OR (m.status = 'trial' AND m.trial_ends_at > now())
           OR (m.status = 'canceled' AND m.current_period_end > now())
           OR m.pass_ends_at > now())
  );
$$;

-- Testers have their own 25 places: they never take one of the 50.
CREATE OR REPLACE FUNCTION public.founding_spots_left() RETURNS INTEGER
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT greatest(50 - count(*)::int, 0) FROM public.memberships
  WHERE NOT beta_tester AND (stripe_subscription_id IS NOT NULL OR pass_paid_at IS NOT NULL);
$$;

-- Joined testers and beta invites that can still be used both hold a place.
CREATE FUNCTION public.beta_seats_left() RETURNS INTEGER
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT greatest(25
    - (SELECT count(*) FROM public.memberships WHERE beta_tester)::int
    - (SELECT coalesce(sum(greatest(max_uses - uses, 0)), 0) FROM public.invites WHERE kind = 'beta' AND NOT revoked AND expires_at > now())::int, 0);
$$;
REVOKE ALL ON FUNCTION public.beta_seats_left() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.beta_seats_left() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.assign_founding_number() RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE paid BOOLEAN := NEW.stripe_subscription_id IS NOT NULL OR NEW.pass_paid_at IS NOT NULL;
BEGIN
  IF paid AND NEW.plan_started_at IS NULL THEN NEW.plan_started_at := now(); END IF;
  IF paid AND NEW.founding_number IS NULL AND NOT NEW.beta_tester THEN
    PERFORM pg_advisory_xact_lock(hashtext('founding_number'));
    -- The lowest free number, so a refunded spot can be sold again.
    SELECT min(n) INTO NEW.founding_number FROM generate_series(1, 50) n
    WHERE NOT EXISTS (SELECT 1 FROM public.memberships m WHERE m.founding_number = n);
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER memberships_founding_number ON public.memberships;
CREATE TRIGGER memberships_founding_number BEFORE INSERT OR UPDATE OF stripe_subscription_id, pass_paid_at ON public.memberships
  FOR EACH ROW EXECUTE FUNCTION public.assign_founding_number();

CREATE OR REPLACE FUNCTION public.claim_invite(_code TEXT, _email TEXT) RETURNS public.invites
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE inv public.invites;
BEGIN
  SELECT * INTO inv FROM public.invites WHERE code = _code FOR UPDATE;
  IF NOT FOUND OR inv.revoked THEN RAISE EXCEPTION 'invite_invalid'; END IF;
  IF inv.expires_at < now() THEN RAISE EXCEPTION 'invite_expired'; END IF;
  IF inv.uses >= inv.max_uses THEN RAISE EXCEPTION 'invite_used'; END IF;
  IF inv.email IS NOT NULL AND lower(inv.email) <> lower(_email) THEN RAISE EXCEPTION 'invite_email'; END IF;
  -- Friend links would give free days past the 25 testers, so they open after the beta.
  IF inv.referrer_id IS NOT NULL AND now() < public.beta_ends_at() THEN RAISE EXCEPTION 'referral_closed'; END IF;
  IF inv.kind = 'beta' THEN
    PERFORM pg_advisory_xact_lock(hashtext('beta_seats'));
    IF now() >= public.beta_ends_at() THEN RAISE EXCEPTION 'beta_over'; END IF;
    IF (SELECT count(*) FROM public.memberships WHERE beta_tester) >= 25 THEN RAISE EXCEPTION 'beta_full'; END IF;
  END IF;
  IF inv.kind = 'founding' AND public.founding_spots_left() = 0 THEN RAISE EXCEPTION 'founding_full'; END IF;
  UPDATE public.invites SET uses = uses + 1 WHERE id = inv.id RETURNING * INTO inv;
  RETURN inv;
END $$;

-- Who is next, longest on the list first. A tester invite that ran out unused can still get a founding invite.
CREATE FUNCTION public.waitlist_next(_kind TEXT, _limit INT)
RETURNS TABLE (id UUID, email TEXT, token TEXT, invited_at TIMESTAMPTZ)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT w.id, w.email, w.token, w.invited_at FROM public.waitlist w LEFT JOIN public.invites i ON i.id = w.invite_id
  WHERE w.confirmed_at IS NOT NULL AND w.unsubscribed_at IS NULL
    AND (w.invited_at IS NULL OR (_kind = 'founding' AND w.invite_kind = 'beta' AND i.uses = 0 AND i.expires_at < now()))
  ORDER BY w.created_at LIMIT _limit;
$$;
REVOKE ALL ON FUNCTION public.waitlist_next(TEXT, INT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.waitlist_next(TEXT, INT) TO service_role;

-- Launch numbers: a pass counts as a chosen plan and as paying.
DO $do$
DECLARE def TEXT := pg_get_functiondef('public.launch_stats'::regproc); r TEXT[];
BEGIN
  FOREACH r SLICE 1 IN ARRAY ARRAY[
    ['AND stripe_subscription_id IS NULL AND trial_ends_at > now()', 'AND stripe_subscription_id IS NULL AND pass_paid_at IS NULL AND trial_ends_at > now()'],
    ['AND stripe_subscription_id IS NULL AND trial_ends_at <= now()', 'AND stripe_subscription_id IS NULL AND pass_paid_at IS NULL AND trial_ends_at <= now()'],
    ['(SELECT count(*) FROM m WHERE stripe_subscription_id IS NOT NULL)', '(SELECT count(*) FROM m WHERE stripe_subscription_id IS NOT NULL OR pass_paid_at IS NOT NULL)'],
    ['(SELECT count(*) FROM m WHERE status IN (''active'', ''past_due''))', '(SELECT count(*) FROM m WHERE status IN (''active'', ''past_due'') OR pass_ends_at > now())'],
    ['(SELECT count(*) FROM m WHERE status = ''canceled'')', '(SELECT count(*) FROM m WHERE status = ''canceled'' AND stripe_subscription_id IS NOT NULL)'],
    ['''founding_left'', public.founding_spots_left(),', '''founding_left'', public.founding_spots_left(), ''beta_testers'', (SELECT count(*) FROM public.memberships WHERE beta_tester), ''beta_left'', public.beta_seats_left(), ''passes'', (SELECT count(*) FROM public.memberships WHERE pass_paid_at IS NOT NULL),']
  ] LOOP
    IF position(r[1] IN def) = 0 THEN RAISE EXCEPTION 'launch_stats changed: %', r[1]; END IF;
    def := replace(def, r[1], r[2]);
  END LOOP;
  EXECUTE def;
END $do$;
