import { useEffect, useRef } from 'react';
import { registerBackHandler } from '../lib/backStack';

/**
 * Registers a LIFO back-button handler while `active` is true.
 * Used for modals, sheets, image lightboxes, multi-select mode, and unsaved-form guards.
 */
export function useBackHandler(active: boolean, onBack: () => void): void {
  const onBackRef = useRef(onBack);
  onBackRef.current = onBack;

  useEffect(() => {
    if (!active) return;
    return registerBackHandler(() => {
      onBackRef.current();
    });
  }, [active]);
}
