import { useEffect, useState } from 'react';
import { Share, X } from 'lucide-react';
import { installHint, type InstallHint } from '@/lib/install';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

// The browser fires beforeinstallprompt once, often before Today mounts: catch it at load.
let deferred: BeforeInstallPromptEvent | null = null;
const listeners = new Set<() => void>();
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e as BeforeInstallPromptEvent;
    listeners.forEach((l) => l());
  });
  window.addEventListener('appinstalled', () => {
    deferred = null;
    listeners.forEach((l) => l());
  });
}

const KEY = 'mf_install_dismissed';
const readDismissed = () => {
  try { return localStorage.getItem(KEY) === '1'; } catch { return false; }
};
const isStandalone = () =>
  window.matchMedia?.('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

const currentHint = (dismissed: boolean): InstallHint =>
  installHint({ userAgent: navigator.userAgent, standalone: isStandalone(), canPrompt: !!deferred, dismissed, maxTouchPoints: navigator.maxTouchPoints });

/** Card on Today that gets the app onto the home screen: one tap on Android, the Share steps on iPhone. */
const InstallCard = () => {
  const [dismissed, setDismissed] = useState(readDismissed);
  const [hint, setHint] = useState<InstallHint>(() => currentHint(readDismissed()));

  useEffect(() => {
    const update = () => setHint(currentHint(dismissed));
    update();
    listeners.add(update);
    return () => { listeners.delete(update); };
  }, [dismissed]);

  if (hint === 'none') return null;

  const close = () => {
    try { localStorage.setItem(KEY, '1'); } catch { /* private mode: hide for this visit only */ }
    setDismissed(true);
  };

  const install = async () => {
    if (!deferred) return;
    await deferred.prompt();
    const { outcome } = await deferred.userChoice;
    deferred = null;
    if (outcome === 'accepted') close();
    else setHint(currentHint(dismissed));
  };

  return (
    <section className="relative mt-6 rounded-2xl border border-border bg-card p-5 pr-12">
      <button aria-label="Close" onClick={close} className="absolute right-3 top-3 p-1.5 text-muted-foreground">
        <X className="h-4 w-4" strokeWidth={1.5} />
      </button>
      <p className="font-serif italic text-xl">Put the app on your home screen</p>
      {hint === 'prompt' && (
        <>
          <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">Opens full screen like a normal app, one tap from your phone's home screen.</p>
          <button onClick={install} className="mt-4 rounded-lg bg-primary px-6 py-3 text-[13px] font-medium uppercase tracking-[0.08em] text-primary-foreground">
            Add to home screen
          </button>
        </>
      )}
      {hint === 'ios' && (
        <ol className="mt-2 space-y-1.5 text-[14px] leading-relaxed">
          <li>1. In Safari, tap <Share className="mx-0.5 inline h-4 w-4 -translate-y-0.5" strokeWidth={1.5} aria-label="Share" /> at the bottom of the screen.</li>
          <li>2. Scroll down and tap <span className="font-medium">Add to Home Screen</span>.</li>
        </ol>
      )}
      {hint === 'manual' && (
        <p className="mt-2 text-[14px] leading-relaxed">Open your browser menu (⋮) and tap <span className="font-medium">Add to home screen</span> or <span className="font-medium">Install app</span>.</p>
      )}
    </section>
  );
};

export default InstallCard;
