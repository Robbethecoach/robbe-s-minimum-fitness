-- Waitlist for the founding launch (4 Jan 2027). Written only by the `waitlist` edge function; Robbe (admin) reads it.
CREATE TABLE IF NOT EXISTS public.waitlist (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL UNIQUE CHECK (email = lower(email) AND char_length(email) <= 254),
  goal TEXT CHECK (goal IN ('strength', 'running', 'pain_free')),
  marketing_ok BOOLEAN NOT NULL DEFAULT false,
  token TEXT NOT NULL UNIQUE DEFAULT encode(gen_random_bytes(18), 'hex'),
  ref TEXT CHECK (char_length(ref) <= 40),
  source TEXT CHECK (char_length(source) <= 60),
  confirmed_at TIMESTAMPTZ,
  unsubscribed_at TIMESTAMPTZ,
  invited_at TIMESTAMPTZ,
  invite_id UUID REFERENCES public.invites(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.waitlist ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admin reads the waitlist" ON public.waitlist FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE INDEX IF NOT EXISTS waitlist_created_idx ON public.waitlist (created_at DESC);
