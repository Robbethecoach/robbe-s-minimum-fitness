-- Daily trial reminders: pg_cron calls the trial-reminders edge function with a token kept in Vault.
-- The token is generated here and never leaves the database; the function verifies it via check_cron_token().
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

SELECT vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'trial_reminders_token', 'Token for the daily trial-reminders job')
WHERE NOT EXISTS (SELECT 1 FROM vault.secrets WHERE name = 'trial_reminders_token');

CREATE OR REPLACE FUNCTION public.check_cron_token(_token TEXT)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM vault.decrypted_secrets WHERE name = 'trial_reminders_token' AND decrypted_secret = _token);
$$;
REVOKE EXECUTE ON FUNCTION public.check_cron_token(TEXT) FROM anon, authenticated, public;
GRANT EXECUTE ON FUNCTION public.check_cron_token(TEXT) TO service_role;

-- Every day at 09:07 UTC (10:07 in Gent in winter).
SELECT cron.schedule(
  'trial-reminders-daily',
  '7 9 * * *',
  $$
  SELECT net.http_post(
    url := 'https://tmthanzdkvqutkajsyji.supabase.co/functions/v1/trial-reminders',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-token', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'trial_reminders_token')
    ),
    body := '{}'::jsonb
  );
  $$
);
