-- Referrals: every member gets one personal invite link. The friend gets free days;
-- when the friend's first real payment comes in, the inviter gets a credit on their next invoice.

ALTER TABLE public.invites ADD COLUMN IF NOT EXISTS referrer_id UUID REFERENCES auth.users(id) ON DELETE CASCADE;
CREATE UNIQUE INDEX IF NOT EXISTS invites_one_referral_link_per_member ON public.invites (referrer_id) WHERE referrer_id IS NOT NULL;

ALTER TABLE public.memberships ADD COLUMN IF NOT EXISTS referred_by UUID REFERENCES auth.users(id) ON DELETE SET NULL;

CREATE TABLE public.referral_rewards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  referrer_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  referred_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'joined' CHECK (status IN ('joined', 'credited')),
  amount_cents INTEGER CHECK (amount_cents >= 0),
  stripe_balance_txn TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  credited_at TIMESTAMPTZ
);
CREATE INDEX referral_rewards_referrer ON public.referral_rewards (referrer_id);
ALTER TABLE public.referral_rewards ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members read own referral rewards" ON public.referral_rewards FOR SELECT TO authenticated USING (auth.uid() = referrer_id);
CREATE POLICY "Admin reads referral rewards" ON public.referral_rewards FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));

-- Members may read their own referral link (created by the my-referral function).
CREATE POLICY "Members read own referral link" ON public.invites FOR SELECT TO authenticated USING (auth.uid() = referrer_id);
