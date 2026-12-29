/**
 * The beta (decided 29 Dec 2026): 4–31 January free for 25 testers. 50 founding spots, apart from those 25, pay €100
 * once for 3 blocks (12 weeks from block 2) and train along in the beta right away. Testers can buy the same 3 blocks.
 * Keep in step with BETA in supabase/functions/_shared/common.ts and public.beta_ends_at().
 */
export const BETA = {
  seats: 25,
  endsAt: new Date('2027-01-31T23:00:00Z'), // 1 February 00:00 in Gent
  startLabel: 'Monday 4 January',
  lastDayLabel: '31 January',
  passStartLabel: '1 February',
  passEndLabel: '25 April',
  passCents: 10000,
};

export const betaOn = (now = new Date()) => now < BETA.endsAt;
