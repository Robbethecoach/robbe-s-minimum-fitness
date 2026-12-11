-- Consent record from onboarding: terms + privacy accepted, explicit consent for health data (GDPR art. 9.2.a).
ALTER TABLE public.user_profiles
  ADD COLUMN IF NOT EXISTS terms_accepted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS legal_version TEXT CHECK (char_length(legal_version) <= 20),
  ADD COLUMN IF NOT EXISTS health_consent_at TIMESTAMPTZ;
