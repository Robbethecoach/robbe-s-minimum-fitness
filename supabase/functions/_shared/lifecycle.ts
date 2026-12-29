// Automated member emails: the texts, and a helper that sends each one at most once per member.
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { APP_URL, mailLayout, sendMail } from './common.ts';

export interface Message {
  subject: string;
  html: string;
}

const sign = '<p>Robbe</p>';

/** Right after the account is made. */
export const welcome = (intro: string): Message => ({
    subject: 'Welcome to Generalist Fitness',
    html: mailLayout(
      'Welcome.',
      `<p>${intro} Three things to do first:</p>
       <p><b>1. Put the app on your home screen.</b> iPhone: open app.robbethecoach.com in Safari, tap Share, then "Add to Home Screen". Android: open it in Chrome, tap the menu, then "Install app".</p>
       <p><b>2. Finish your setup.</b> Your focus, your days and a few health questions. About 3 minutes; your plan is built from it.</p>
       <p><b>3. Do your first session.</b> Week 1 is your baseline: train at an easy-to-moderate effort and log every set. From week 2 the app gives you weights from your own numbers.</p>
       ${sign}`,
      { label: 'Open the app', url: `${APP_URL}/onboarding` },
    ),
});
/** After paying for the 3 blocks. */
export const passBought = (tester: boolean): Message => ({
    subject: 'Your 3 blocks are booked',
    html: mailLayout(
      "You're in.",
      `<p>Thanks for your payment. Your 12 weeks run from <b>1 February to 25 April</b>. They stop by themselves: nothing renews.</p>
       <p>${tester ? 'Until 31 January you train on for free in the beta, just like now.' : 'You can start today: until 31 January you train along in the beta for free.'}</p>
       <p>First time here? Put the app on your home screen, then finish your setup. That takes about 3 minutes.</p>
       ${sign}`,
      { label: 'Open the app', url: `${APP_URL}/today` },
    ),
});
/** Founding invite used, not paid after a day. */
export const foundingUnpaid = (): Message => ({
    subject: 'Your founding spot is not confirmed yet',
    html: mailLayout(
      'One step left.',
      `<p>Your account is ready, but your founding spot counts from your payment.</p>
       <p><b>€100, one time:</b> 3 blocks of 4 weeks, from 1 February to 25 April. Until then you train along in the beta for free.</p>
       ${sign}`,
      { label: 'Confirm my spot', url: `${APP_URL}/membership` },
    ),
});
/** Testers without the 3 blocks: two weeks, one week and on the last day of the beta. */
export const betaOffer = (left: 14 | 7 | 1): Message => ({
    subject: left === 14 ? 'Halfway through the beta' : left === 7 ? 'One more week of beta' : 'Today is the last day of the beta',
    html: mailLayout(
      left === 14 ? 'Halfway.' : left === 7 ? 'One more week.' : 'Last day.',
      `<p>The beta ${left === 1 ? 'ends tonight' : 'ends on 31 January'}. Want to keep training? Testers can book the next 3 blocks for <b>€100, one time</b>.</p>
       <p>That's 12 weeks, from 1 February to 25 April. It stops by itself, and your plan and your numbers carry on. This offer ends together with the beta.</p>
       ${sign}`,
      { label: 'Book 3 blocks', url: `${APP_URL}/membership` },
    ),
});
/** The 12 weeks are almost over, no plan chosen yet. */
export const passEnding = (left: 7 | 1): Message => ({
    subject: left === 7 ? 'One more week in your 3 blocks' : 'Your 3 blocks end today',
    html: mailLayout(
      left === 7 ? 'One more week.' : 'Last day.',
      `<p>Your 12 weeks ${left === 7 ? 'end on 25 April' : 'end tonight'}. Nothing renews by itself.</p>
       <p>Want to go on? You keep the founding price: €49 every 4 weeks or €250 for 6 months. The first payment is on 26 April.</p>
       ${sign}`,
      { label: 'Keep training', url: `${APP_URL}/membership` },
    ),
});
/** Day 1, setup not finished. */
export const onboarding = (): Message => ({
    subject: 'Your plan is 3 minutes away',
    html: mailLayout(
      'Three minutes.',
      `<p>You haven't finished your setup yet. Pick your focus and your training days, answer a few health questions, and your first week is ready.</p>
       ${sign}`,
      { label: 'Finish my setup', url: `${APP_URL}/onboarding` },
    ),
});
/** Day 3, set up but no session logged. */
export const firstSession = (): Message => ({
    subject: 'Your first session',
    html: mailLayout(
      'Session A.',
      `<p>Your plan is ready. Start with session A: about 50 minutes, a push and a squat pattern with a mobility block in the middle.</p>
       <p>Log every set with the weight, the reps and how many reps you had left. That's all the app needs to set your weights for next week.</p>
       ${sign}`,
      { label: 'Start session A', url: `${APP_URL}/move` },
    ),
});
/** 7 days and 1 day before the free days end, no plan chosen yet. */
export const trialEnding = (daysLeft: 7 | 1, foundingOpen: boolean): Message => ({
    subject: daysLeft === 7 ? 'One more week of free training' : 'Your free days end tomorrow',
    html: mailLayout(
      daysLeft === 7 ? 'One more week.' : 'Tomorrow.',
      `<p>${daysLeft === 7 ? 'Your free days end in a week.' : 'Your free days end tomorrow.'} Keep your plan, your numbers and your progress by choosing a plan.</p>
       ${foundingOpen ? '<p>Founding spots are still open: €49 every 4 weeks, for as long as you stay.</p>' : ''}
       <p>Choose now and you still keep the free days you have left.</p>
       ${sign}`,
      { label: 'Keep training', url: `${APP_URL}/membership` },
    ),
});

/** Send a message once: the log row is claimed first, and released again if the send fails. */
export const sendOnce = async (db: SupabaseClient, userId: string, email: string, key: string, msg: Message) => {
  const { data: claimed } = await db
    .from('lifecycle_messages')
    .upsert({ user_id: userId, key }, { onConflict: 'user_id,key', ignoreDuplicates: true })
    .select('key');
  if (!claimed?.length) return false; // already sent before
  try {
    const sent = await sendMail(email, msg.subject, msg.html);
    if (!sent) throw new Error('mail_not_configured');
    return true;
  } catch (e) {
    await db.from('lifecycle_messages').delete().eq('user_id', userId).eq('key', key);
    throw e;
  }
};
