-- Running plans (decided 10 Dec 2026): per 4-week block, written by AI, checked in code against HOME TURF,
-- paces from the 30-minute test. Rules-only fallback when the AI is off or fails.

CREATE TABLE public.running_intake (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  race_date DATE,
  goal_time_sec INT CHECK (goal_time_sec BETWEEN 600 AND 36000),
  km_per_week NUMERIC(5,1) NOT NULL CHECK (km_per_week BETWEEN 0 AND 250),
  years_running NUMERIC(4,1) NOT NULL DEFAULT 0 CHECK (years_running BETWEEN 0 AND 80),
  other_sports TEXT CHECK (char_length(other_sports) <= 300),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.running_intake ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own running intake" ON public.running_intake FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Admin reads running intake" ON public.running_intake FOR SELECT USING (public.has_role(auth.uid(), 'admin'));

CREATE TABLE public.running_plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  block_start DATE NOT NULL,
  goal TEXT NOT NULL,
  plan JSONB NOT NULL,           -- { summary, weeks: [{ week, kind, focus, km, sessions: [...] }] }
  context JSONB NOT NULL,        -- the inputs the checks ran on
  source TEXT NOT NULL CHECK (source IN ('ai', 'rules')),
  attempts INT NOT NULL DEFAULT 1,
  notes TEXT[] NOT NULL DEFAULT '{}', -- why the AI version was rejected, for Robbe's audit
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, block_start)
);
ALTER TABLE public.running_plans ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own running plans read" ON public.running_plans FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Admin reads running plans" ON public.running_plans FOR SELECT USING (public.has_role(auth.uid(), 'admin'));

CREATE TABLE public.run_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  run_date DATE NOT NULL DEFAULT CURRENT_DATE,
  plan_id UUID REFERENCES public.running_plans(id) ON DELETE SET NULL,
  session_type TEXT,
  distance_km NUMERIC(5,2) CHECK (distance_km BETWEEN 0 AND 300),
  duration_sec INT CHECK (duration_sec BETWEEN 0 AND 172800),
  avg_hr INT CHECK (avg_hr BETWEEN 40 AND 230),
  feel SMALLINT CHECK (feel BETWEEN 1 AND 5),
  note TEXT CHECK (char_length(note) <= 500),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX run_logs_user_date ON public.run_logs (user_id, run_date);
ALTER TABLE public.run_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own run logs" ON public.run_logs FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Admin reads run logs" ON public.run_logs FOR SELECT USING (public.has_role(auth.uid(), 'admin'));
