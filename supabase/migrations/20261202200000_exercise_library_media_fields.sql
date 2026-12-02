-- Media + import fields for the exercise library (shared LURE/RTC master list)
ALTER TABLE public.exercise_library
  ADD COLUMN IF NOT EXISTS slug TEXT UNIQUE CHECK (slug ~ '^[a-z0-9-]{1,80}$'),
  ADD COLUMN IF NOT EXISTS category TEXT CHECK (char_length(category) <= 60),
  ADD COLUMN IF NOT EXISTS equipment TEXT CHECK (char_length(equipment) <= 60),
  ADD COLUMN IF NOT EXISTS duration_s NUMERIC(6,1),
  ADD COLUMN IF NOT EXISTS source_file TEXT CHECK (char_length(source_file) <= 200),
  ADD COLUMN IF NOT EXISTS stream_uid TEXT CHECK (stream_uid IS NULL OR stream_uid ~ '^[a-f0-9]{32}$'),
  ADD COLUMN IF NOT EXISTS keep_audio BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS needs_review BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS review_note TEXT CHECK (char_length(review_note) <= 300);
