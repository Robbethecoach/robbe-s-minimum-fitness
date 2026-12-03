-- New invites give 14 free days (decided 3 Dec). Testers and friend referrals keep 28, set per invite.
ALTER TABLE public.invites ALTER COLUMN free_days SET DEFAULT 14;
