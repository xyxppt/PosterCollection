import type { AppTab, ListsSubTab } from '../types/poster';

export interface NavSnapshot {
  tab: AppTab;
  listsSubTab: ListsSubTab;
  selectedAlbumId: string | null;
  selectedPosterId: string | null;
  editingPosterId: string | null;
  convertingWishId: string | null;
  shareCode: string | null;
  shareInvalid: boolean;
}

export interface PaHistoryState {
  __pa: true;
  kind: 'base' | 'nav' | 'overlay';
  seq: number;
  nav: NavSnapshot;
}

interface BackEntry {
  id: number;
  onBack: () => void;
}

const EXIT_WINDOW_MS = 2000;

let nextHandlerId = 1;
let nextSeq = 1;
let overlayStack: BackEntry[] = [];
let guardInstalled = false;
let ignoreNextPopCount = 0;
let allowExitInProgress = false;
let handlingPop = false;
let lastExitPromptAt = 0;
let cleanupTimer: number | null = null;
let rePushTimer: number | null = null;
let currentNavGetter: (() => NavSnapshot) | null = null;
let canUseHistoryGuard = false;

export function isPaHistoryState(value: unknown): value is PaHistoryState {
  return Boolean(
    value &&
      typeof value === 'object' &&
      (value as { __pa?: unknown }).__pa === true &&
      typeof (value as { kind?: unknown }).kind === 'string',
  );
}

export function isSameNav(a: NavSnapshot, b: NavSnapshot): boolean {
  return (
    a.tab === b.tab &&
    a.listsSubTab === b.listsSubTab &&
    a.selectedAlbumId === b.selectedAlbumId &&
    a.selectedPosterId === b.selectedPosterId &&
    a.editingPosterId === b.editingPosterId &&
    a.convertingWishId === b.convertingWishId &&
    a.shareCode === b.shareCode &&
    a.shareInvalid === b.shareInvalid
  );
}

export function isHomeNav(nav: NavSnapshot): boolean {
  return (
    !nav.shareCode &&
    !nav.shareInvalid &&
    nav.tab === 'wall' &&
    !nav.selectedPosterId &&
    !nav.editingPosterId &&
    !nav.selectedAlbumId &&
    !nav.convertingWishId
  );
}

export function getUrlForNav(nav: NavSnapshot): string {
  const base = `${window.location.pathname}${window.location.search}`;
  if (nav.shareCode) {
    return `${base}#/s/${nav.shareCode}`;
  }
  if (nav.shareInvalid && window.location.hash.startsWith('#/s/')) {
    return `${base}${window.location.hash}`;
  }
  return base;
}

export function setCurrentNavGetter(getter: () => NavSnapshot): void {
  currentNavGetter = getter;
}

function cancelScheduledOverlayTimers(): void {
  if (cleanupTimer !== null) {
    window.clearTimeout(cleanupTimer);
    cleanupTimer = null;
  }
  if (rePushTimer !== null) {
    window.clearTimeout(rePushTimer);
    rePushTimer = null;
  }
}

function getSafeCurrentNav(): NavSnapshot | null {
  return currentNavGetter ? currentNavGetter() : null;
}

function pushOverlayEntryNow(): void {
  if (!canUseHistoryGuard || allowExitInProgress) return;
  const nav = getSafeCurrentNav();
  if (!nav) return;
  if (isPaHistoryState(window.history.state) && window.history.state.kind === 'overlay') {
    return;
  }
  const state: PaHistoryState = {
    __pa: true,
    kind: 'overlay',
    seq: nextSeq++,
    nav,
  };
  window.history.pushState(state, '', getUrlForNav(nav));
}

function scheduleOverlaySync(): void {
  cancelScheduledOverlayTimers();

  if (overlayStack.length > 0) {
    // Only push an overlay guard entry once user has interacted (Chrome requirement)
    if (canUseHistoryGuard && !allowExitInProgress) {
      rePushTimer = window.setTimeout(() => {
        rePushTimer = null;
        if (overlayStack.length > 0 && !allowExitInProgress) {
          pushOverlayEntryNow();
        }
      }, 0);
    }
    return;
  }

  // No overlays left: if top of history is still an 'overlay' entry (user closed via X),
  // pop it cleanly so the next hardware Back goes directly to the previous page.
  if (!handlingPop && isPaHistoryState(window.history.state) && window.history.state.kind === 'overlay') {
    cleanupTimer = window.setTimeout(() => {
      cleanupTimer = null;
      if (
        overlayStack.length === 0 &&
        !allowExitInProgress &&
        isPaHistoryState(window.history.state) &&
        window.history.state.kind === 'overlay'
      ) {
        ignoreNextPopCount += 1;
        window.history.back();
      }
    }, 0);
  }
}

/**
 * Ensures the [base -> nav] guard pair is pushed ONLY after a genuine user gesture,
 * because Chrome may skip history entries inserted without user activation.
 */
export function ensureGuardFromUserGesture(): void {
  canUseHistoryGuard = true;
  if (allowExitInProgress) return;

  const nav = getSafeCurrentNav();
  if (!nav) return;

  const currentUrl = getUrlForNav(nav);
  const currentState = window.history.state;

  if (!isPaHistoryState(currentState)) {
    guardInstalled = true;
    const baseState: PaHistoryState = {
      __pa: true,
      kind: 'base',
      seq: 0,
      nav,
    };
    const navState: PaHistoryState = {
      __pa: true,
      kind: 'nav',
      seq: nextSeq++,
      nav,
    };
    window.history.replaceState(baseState, '', currentUrl);
    window.history.pushState(navState, '', currentUrl);

    if (overlayStack.length > 0) {
      pushOverlayEntryNow();
    }
    return;
  }

  if (!guardInstalled && currentState.kind === 'base') {
    guardInstalled = true;
    const navState: PaHistoryState = {
      __pa: true,
      kind: 'nav',
      seq: nextSeq++,
      nav,
    };
    window.history.pushState(navState, '', currentUrl);
  }
}

export function pushNavHistory(nav: NavSnapshot): void {
  cancelScheduledOverlayTimers();
  if (allowExitInProgress) return;

  const url = getUrlForNav(nav);
  const currentState = window.history.state;

  // Before first user gesture, avoid pushState (Chrome ignores it for Back anyway).
  if (!canUseHistoryGuard) {
    if (isPaHistoryState(currentState) && currentState.kind === 'overlay') {
      window.history.replaceState({ __pa: true, kind: 'nav', seq: nextSeq++, nav }, '', url);
    }
    return;
  }

  // If closing an overlay directly via navigation (e.g., deleted poster or saved form),
  // replace the overlay entry rather than calling history.back() asynchronously.
  if (isPaHistoryState(currentState) && currentState.kind === 'overlay') {
    window.history.replaceState(
      { __pa: true, kind: 'nav', seq: nextSeq++, nav },
      '',
      url,
    );
    return;
  }

  // Avoid duplicate identical nav entries back-to-back.
  if (
    isPaHistoryState(currentState) &&
    currentState.kind === 'nav' &&
    isSameNav(currentState.nav, nav)
  ) {
    return;
  }

  const state: PaHistoryState = {
    __pa: true,
    kind: 'nav',
    seq: nextSeq++,
    nav,
  };
  window.history.pushState(state, '', url);
}

export function replaceNavHistory(nav: NavSnapshot): void {
  cancelScheduledOverlayTimers();
  const url = getUrlForNav(nav);
  const currentState = window.history.state;
  const seq =
    isPaHistoryState(currentState) && currentState.kind === 'nav'
      ? currentState.seq
      : nextSeq++;
  const state: PaHistoryState = {
    __pa: true,
    kind: 'nav',
    seq,
    nav,
  };
  window.history.replaceState(state, '', url);
}

export function pushGuardBack(nav: NavSnapshot): void {
  const url = getUrlForNav(nav);
  const state: PaHistoryState = {
    __pa: true,
    kind: 'nav',
    seq: nextSeq++,
    nav,
  };
  window.history.pushState(state, '', url);
}

export function registerBackHandler(onBack: () => void): () => void {
  const id = nextHandlerId++;
  overlayStack = [...overlayStack, { id, onBack }];

  // Push overlay guard immediately if user gesture already occurred and we aren't mid-pop
  if (canUseHistoryGuard && !handlingPop) {
    cancelScheduledOverlayTimers();
    pushOverlayEntryNow();
  }

  return () => {
    const prevLen = overlayStack.length;
    overlayStack = overlayStack.filter((entry) => entry.id !== id);
    if (prevLen > 0 && overlayStack.length === 0) {
      scheduleOverlaySync();
    }
  };
}

export function getActiveOverlayCount(): number {
  return overlayStack.length;
}

export function shouldIgnorePopEvent(): boolean {
  if (ignoreNextPopCount > 0) {
    ignoreNextPopCount -= 1;
    return true;
  }
  return allowExitInProgress;
}

/**
 * Invokes the topmost registered overlay/modal/lightbox/multi-select handler.
 * Returns true if an overlay intercepted the back action.
 */
export function consumeTopBackHandler(): boolean {
  if (overlayStack.length === 0) return false;
  const top = overlayStack[overlayStack.length - 1];
  handlingPop = true;
  try {
    top.onBack();
  } finally {
    // Allow React to flush state updates before deciding whether to re-push overlay guard
    window.setTimeout(() => {
      handlingPop = false;
      if (overlayStack.length > 0 && !allowExitInProgress) {
        pushOverlayEntryNow();
      }
    }, 0);
  }
  return true;
}

export function resetExitPrompt(): void {
  lastExitPromptAt = 0;
}

/**
 * Double-back-to-exit check.
 * Returns 'exit' if pressed twice within 2 seconds; otherwise 'prompt'.
 */
export function handleExitAttempt(nav: NavSnapshot): 'prompt' | 'exit' {
  const now = Date.now();
  if (now - lastExitPromptAt < EXIT_WINDOW_MS) {
    lastExitPromptAt = 0;
    allowExitInProgress = true;
    cancelScheduledOverlayTimers();
    window.history.back();
    // Safety reset in case the browser blocks leaving (e.g. iframe preview)
    window.setTimeout(() => {
      allowExitInProgress = false;
    }, 400);
    return 'exit';
  }
  lastExitPromptAt = now;
  pushGuardBack(nav);
  return 'prompt';
}

export function stepHistoryBack(): void {
  window.history.back();
}
