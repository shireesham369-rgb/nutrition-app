// Installing the app (Milestone 7): what this browser offers, for the install help in Profile.
// The browser's install prompt event arrives early, often before the screens exist, so it is kept here.

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export type InstallKind =
  /** Already running as an installed app. */
  | 'installed'
  /** The browser offered its install prompt (Chrome, Edge, Android): show an Install button. */
  | 'prompt'
  /** iPhone or iPad: Share, then Add to Home Screen. The Home Screen app has its own storage. */
  | 'ios'
  /** Safari on a Mac: File, then Add to Dock. */
  | 'mac-safari'
  /** No install offered here (for example Firefox on a computer). */
  | 'none';

export interface Platform {
  userAgent: string;
  maxTouchPoints: number;
  standalone: boolean;
}

export function isApple(p: Platform): 'ios' | 'mac' | null {
  if (/iPhone|iPad|iPod/.test(p.userAgent) || (/Macintosh/.test(p.userAgent) && p.maxTouchPoints > 1)) return 'ios';
  if (/Macintosh/.test(p.userAgent)) return 'mac';
  return null;
}

/** Safari, or any iPhone or iPad browser (all use Safari's engine and storage rules). */
export function usesSafariStorageRules(p: Platform): boolean {
  if (isApple(p) === 'ios') return true;
  return /Safari\//.test(p.userAgent) && !/Chrome|Chromium|Edg\/|Firefox|OPR\//.test(p.userAgent);
}

export function installKind(p: Platform, hasPrompt: boolean): InstallKind {
  if (p.standalone) return 'installed';
  if (hasPrompt) return 'prompt';
  const apple = isApple(p);
  if (apple === 'ios') return 'ios';
  if (apple === 'mac' && usesSafariStorageRules(p)) return 'mac-safari';
  return 'none';
}

let deferred: InstallPromptEvent | null = null;
let installedNow = false;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

/** Starts listening for the install prompt. Called once, before the app renders. */
export function listenForInstall(target: Window = window) {
  target.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault(); // Offer it from Profile instead of the browser's own banner.
    deferred = e as InstallPromptEvent;
    notify();
  });
  target.addEventListener('appinstalled', () => {
    deferred = null;
    installedNow = true;
    notify();
  });
}

export function subscribeInstall(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function hasInstallPrompt(): boolean {
  return deferred !== null;
}

/** Shows the browser's install prompt. Returns whether the person accepted. */
export async function promptInstall(): Promise<boolean> {
  const e = deferred;
  if (!e) return false;
  deferred = null;
  await e.prompt();
  const { outcome } = await e.userChoice;
  notify();
  return outcome === 'accepted';
}

export function currentPlatform(): Platform {
  const nav = navigator as Navigator & { standalone?: boolean };
  return {
    userAgent: nav.userAgent,
    maxTouchPoints: nav.maxTouchPoints ?? 0,
    standalone: installedNow || nav.standalone === true || window.matchMedia?.('(display-mode: standalone)').matches === true,
  };
}
