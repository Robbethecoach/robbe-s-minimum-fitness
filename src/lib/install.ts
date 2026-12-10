// "Add to home screen": which hint a visitor gets. Pure so it can be tested.

export type InstallHint = 'none' | 'prompt' | 'ios' | 'manual';

export interface InstallEnv {
  userAgent: string;
  /** Already opened from the home screen (display-mode standalone or iOS navigator.standalone). */
  standalone: boolean;
  /** The browser offered beforeinstallprompt (Chrome, Edge, Samsung on Android and desktop). */
  canPrompt: boolean;
  dismissed: boolean;
  /** iPadOS reports itself as a Mac; touch points tell them apart. */
  maxTouchPoints?: number;
}

export const isIos = (ua: string, touch = 0) => /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && touch > 1);

export const installHint = (env: InstallEnv): InstallHint => {
  if (env.standalone || env.dismissed) return 'none';
  if (env.canPrompt) return 'prompt';
  if (isIos(env.userAgent, env.maxTouchPoints)) return 'ios';
  if (/Android/i.test(env.userAgent)) return 'manual';
  return 'none'; // Desktop without a prompt: not worth a card.
};
