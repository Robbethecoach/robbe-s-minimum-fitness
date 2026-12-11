-- Which price a member pays, and the founding counter (first 50 paying members keep founding prices).
ALTER TABLE public.memberships ADD COLUMN IF NOT EXISTS plan TEXT
  CHECK (plan IN ('founding-4w', 'founding-6m', 'regular-4w', 'regular-6m'));

-- Founding spots left: 50 minus members who ever started a paid subscription. Readable by signed-in users.
CREATE OR REPLACE FUNCTION public.founding_spots_left()
RETURNS INTEGER LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT greatest(50 - count(*)::int, 0) FROM public.memberships WHERE stripe_subscription_id IS NOT NULL;
$$;
REVOKE EXECUTE ON FUNCTION public.founding_spots_left() FROM anon, public;
GRANT EXECUTE ON FUNCTION public.founding_spots_left() TO authenticated, service_role;
