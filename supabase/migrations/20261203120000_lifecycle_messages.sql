-- One row per automated message a member received (welcome, onboarding nudge, first-session nudge, ...).
-- Written only by edge functions; the primary key makes every message go out at most once.
CREATE TABLE IF NOT EXISTS public.lifecycle_messages (
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  key TEXT NOT NULL CHECK (key ~ '^[a-z0-9_]{2,40}$'),
  sent_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, key)
);
ALTER TABLE public.lifecycle_messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admin reads lifecycle messages" ON public.lifecycle_messages FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));
