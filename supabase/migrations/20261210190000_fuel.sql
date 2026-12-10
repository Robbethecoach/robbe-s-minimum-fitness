-- FUEL (project brief, section 3): Fuel profile, recipe book with AI veggie/vegan variants,
-- food diary with AI estimates (ranges), weekly AI Fuel review. AI text is labelled, never signed as Robbe.

-- ── 1. Fuel profile (intake for targets) ──────────────────────────────
CREATE TABLE public.fuel_profiles (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  sex TEXT NOT NULL CHECK (sex IN ('female', 'male')),
  birth_year INT NOT NULL CHECK (birth_year BETWEEN 1920 AND 2012),
  height_cm NUMERIC(5,1) NOT NULL CHECK (height_cm BETWEEN 120 AND 230),
  weight_kg NUMERIC(5,1) NOT NULL CHECK (weight_kg BETWEEN 30 AND 300),
  goal TEXT NOT NULL CHECK (goal IN ('fat_loss', 'maintain', 'build_muscle')),
  daytime SMALLINT NOT NULL DEFAULT 0 CHECK (daytime BETWEEN 0 AND 2),
  steps SMALLINT NOT NULL DEFAULT 1 CHECK (steps BETWEEN 0 AND 3),
  other_sport SMALLINT NOT NULL DEFAULT 0 CHECK (other_sport BETWEEN 0 AND 2),
  diet TEXT NOT NULL DEFAULT 'omnivore' CHECK (diet IN ('omnivore', 'vegetarian', 'vegan')),
  -- Members can switch the numbers off and keep habits only (also forced when a food_relationship flag is open).
  show_numbers BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.fuel_profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own fuel profile" ON public.fuel_profiles FOR ALL
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Admin reads fuel profiles" ON public.fuel_profiles FOR SELECT
  USING (public.has_role(auth.uid(), 'admin'));

-- ── 2. Recipe book (replaces the empty Lovable table) ──────────────────
DROP TABLE IF EXISTS public.recipes CASCADE;
CREATE TABLE public.recipes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  intro TEXT,
  servings INT NOT NULL DEFAULT 2 CHECK (servings BETWEEN 1 AND 12),
  minutes INT CHECK (minutes BETWEEN 1 AND 600),
  meal TEXT CHECK (meal IN ('breakfast', 'lunch', 'dinner', 'snack')),
  -- [{ "amount": 200, "unit": "g", "name": "chicken thigh" }]; amount null = "to taste".
  ingredients JSONB NOT NULL DEFAULT '[]'::jsonb,
  steps TEXT[] NOT NULL DEFAULT '{}',
  tags TEXT[] NOT NULL DEFAULT '{}',
  kcal NUMERIC, protein_g NUMERIC, fibre_g NUMERIC, -- per serving
  image_path TEXT,
  published BOOLEAN NOT NULL DEFAULT false,
  variant_of UUID REFERENCES public.recipes(id) ON DELETE CASCADE,
  variant_kind TEXT CHECK (variant_kind IN ('vegetarian', 'vegan')),
  variant_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK ((variant_of IS NULL) = (variant_kind IS NULL)),
  UNIQUE (variant_of, variant_kind)
);
ALTER TABLE public.recipes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members read published recipes" ON public.recipes FOR SELECT TO authenticated
  USING (published OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admin manages recipes" ON public.recipes FOR ALL
  USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Paywall: access required" ON public.recipes AS RESTRICTIVE FOR SELECT TO authenticated, anon
  USING (public.has_access(auth.uid()));

-- ── 3. Food diary ──────────────────────────────────────────────────────
CREATE TABLE public.food_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  eaten_on DATE NOT NULL DEFAULT CURRENT_DATE,
  meal TEXT NOT NULL CHECK (meal IN ('breakfast', 'lunch', 'dinner', 'snack')),
  note TEXT CHECK (char_length(note) <= 1000),
  photo_path TEXT,
  recipe_id UUID REFERENCES public.recipes(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'estimated', 'failed')),
  kcal_low INT, kcal_high INT,
  protein_low INT, protein_high INT,
  fibre_low INT, fibre_high INT,
  estimate_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (note IS NOT NULL OR photo_path IS NOT NULL OR recipe_id IS NOT NULL)
);
CREATE INDEX food_logs_user_day ON public.food_logs (user_id, eaten_on);
ALTER TABLE public.food_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own food logs read" ON public.food_logs FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Own food logs insert" ON public.food_logs FOR INSERT
  WITH CHECK (auth.uid() = user_id AND status = 'pending' AND kcal_low IS NULL);
CREATE POLICY "Own food logs delete" ON public.food_logs FOR DELETE USING (auth.uid() = user_id);
-- Members may move a log (day/meal/note); estimates are written by the server only.
CREATE POLICY "Own food logs update" ON public.food_logs FOR UPDATE
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE OR REPLACE FUNCTION public.food_logs_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF auth.role() = 'authenticated' THEN
    NEW.status := OLD.status; NEW.kcal_low := OLD.kcal_low; NEW.kcal_high := OLD.kcal_high;
    NEW.protein_low := OLD.protein_low; NEW.protein_high := OLD.protein_high;
    NEW.fibre_low := OLD.fibre_low; NEW.fibre_high := OLD.fibre_high; NEW.estimate_note := OLD.estimate_note;
    NEW.user_id := OLD.user_id;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER food_logs_guard BEFORE UPDATE ON public.food_logs FOR EACH ROW EXECUTE FUNCTION public.food_logs_guard();

-- ── 4. Weekly Fuel review (AI, labelled "Fuel coach") ──────────────────
CREATE TABLE public.fuel_reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  week_start DATE NOT NULL,
  verdict TEXT NOT NULL,
  numbers JSONB NOT NULL DEFAULT '{}'::jsonb,
  worked TEXT[] NOT NULL DEFAULT '{}',
  went_wrong TEXT[] NOT NULL DEFAULT '{}',
  focus TEXT NOT NULL,
  adjustment TEXT,
  habits_only BOOLEAN NOT NULL DEFAULT false,
  seen_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, week_start)
);
ALTER TABLE public.fuel_reviews ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own reviews read" ON public.fuel_reviews FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Own reviews mark seen" ON public.fuel_reviews FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Admin reads reviews" ON public.fuel_reviews FOR SELECT USING (public.has_role(auth.uid(), 'admin'));

-- ── 5. Storage: private food photos, public recipe images ──────────────
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('food-photos', 'food-photos', false, 8388608, ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/heic']),
       ('recipe-images', 'recipe-images', true, 8388608, ARRAY['image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Food photos: own folder read" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'food-photos' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "Food photos: own folder write" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'food-photos' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "Food photos: own folder delete" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'food-photos' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "Recipe images: admin write" ON storage.objects FOR ALL TO authenticated
  USING (bucket_id = 'recipe-images' AND public.has_role(auth.uid(), 'admin'))
  WITH CHECK (bucket_id = 'recipe-images' AND public.has_role(auth.uid(), 'admin'));

-- ── 6. Weekly review job: Mondays 05:17 UTC (06:17 in Gent in winter) ──
SELECT cron.schedule(
  'fuel-review-weekly',
  '17 5 * * 1',
  $$
  SELECT net.http_post(
    url := 'https://tmthanzdkvqutkajsyji.supabase.co/functions/v1/fuel-review',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-token', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'trial_reminders_token')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 120000
  );
  $$
);
