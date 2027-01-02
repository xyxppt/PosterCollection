import { useCallback, useState } from 'react';

const INTRO_STORAGE_KEY = 'poster-archive-intro-enabled';

// Module-level guard guarantees the intro plays at most once per app launch,
// regardless of tab switches or component remounts.
let hasPlayedIntroThisLaunch = false;

export function getIntroEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const saved = window.localStorage.getItem(INTRO_STORAGE_KEY);
    if (saved === null) return true;
    return saved === 'true';
  } catch {
    return true;
  }
}

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function shouldPlayIntroOnLaunch(isPublicShareRoute: boolean): boolean {
  if (hasPlayedIntroThisLaunch || isPublicShareRoute) return false;
  if (prefersReducedMotion()) return false;
  return getIntroEnabled();
}

export function markIntroPlayed(): void {
  hasPlayedIntroThisLaunch = true;
}

export function useIntroPreference() {
  const [introEnabled, setIntroEnabledState] = useState<boolean>(() => getIntroEnabled());

  const toggleIntro = useCallback(() => {
    setIntroEnabledState((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(INTRO_STORAGE_KEY, String(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  return { introEnabled, toggleIntro };
}
