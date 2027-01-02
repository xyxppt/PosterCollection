import { useEffect, useMemo, useRef, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  limit,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import {
  ArrowLeftRight,
  BarChart3,
  Bookmark,
  BookOpen,
  CalendarDays,
  LayoutGrid,
  Loader2,
  Plus,
  Settings,
} from 'lucide-react';
import { AlbumDetailView } from './components/AlbumDetailView';
import { IntroOverlay } from './components/IntroOverlay';
import { ListsView } from './components/ListsView';
import { LoginView } from './components/LoginView';
import { PosterDetail } from './components/PosterDetail';
import { PosterForm } from './components/PosterForm';
import { PosterWall } from './components/PosterWall';
import { PublicAlbumView } from './components/PublicAlbumView';
import { SettingsView } from './components/SettingsView';
import { StatsView } from './components/StatsView';
import { TimelineView } from './components/TimelineView';
import {
  markIntroPlayed,
  shouldPlayIntroOnLaunch,
  useIntroPreference,
} from './hooks/useIntroPreference';
import { useOnlineStatus } from './hooks/usePWAInstall';
import { useTheme } from './hooks/useTheme';
import {
  cleanupAlbumsAfterPosterDelete,
  createAlbumRecord,
  deleteAlbumRecord,
  disableAlbumShare,
  enableAlbumShare,
  syncAlbumsAfterPosterUpdate,
  syncSharedAlbumCopy,
  updateAlbumRecord,
} from './lib/albumService';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from './lib/firebase';
import {
  clearMediaCache,
  createPosterRecord,
  createWishlistItem,
  deletePosterRecord,
  deleteWishlistItem,
  ensureUserProfile,
  togglePosterTrade,
  updatePosterRecord,
  updateWishlistItem,
} from './lib/posterService';
import {
  consumeTopBackHandler,
  ensureGuardFromUserGesture,
  handleExitAttempt,
  isHomeNav,
  isPaHistoryState,
  isSameNav,
  type NavSnapshot,
  pushGuardBack,
  pushNavHistory,
  replaceNavHistory,
  resetExitPrompt,
  setCurrentNavGetter,
  shouldIgnorePopEvent,
} from './lib/backStack';
import {
  clearShareHash,
  getShareCodeFromHash,
  isInvalidShareHash,
} from './lib/shareUrl';
import {
  type AlbumFormInput,
  type AlbumRecord,
  type AppTab,
  type CompressedImage,
  type ListsSubTab,
  type PosterFormInput,
  type PosterRecord,
  sanitizePosterInput,
  type WishlistFormInput,
  type WishlistItem,
} from './types/poster';

export default function App() {
  const { isDark, toggleTheme } = useTheme();
  const { introEnabled, toggleIntro } = useIntroPreference();
  const isOnline = useOnlineStatus();

  const [shareRoute, setShareRoute] = useState<{
    active: boolean;
    code: string | null;
    invalid: boolean;
  }>(() => ({
    active: Boolean(getShareCodeFromHash() || isInvalidShareHash()),
    code: getShareCodeFromHash(),
    invalid: isInvalidShareHash(),
  }));

  const [showIntro, setShowIntro] = useState<boolean>(() => {
    const isShare = Boolean(getShareCodeFromHash() || isInvalidShareHash());
    const shouldPlay = shouldPlayIntroOnLaunch(isShare);
    if (shouldPlay) {
      markIntroPlayed();
    }
    return shouldPlay;
  });

  const handleFinishIntro = () => {
    markIntroPlayed();
    setShowIntro(false);
  };

  useEffect(() => {
    const syncHash = () => {
      const code = getShareCodeFromHash();
      const invalid = isInvalidShareHash();
      setShareRoute({
        active: Boolean(code || invalid),
        code,
        invalid,
      });
    };
    window.addEventListener('hashchange', syncHash);
    return () => window.removeEventListener('hashchange', syncHash);
  }, []);

  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [posters, setPosters] = useState<PosterRecord[]>([]);
  const [loadingPosters, setLoadingPosters] = useState(true);

  const [wishlist, setWishlist] = useState<WishlistItem[]>([]);
  const [loadingWishlist, setLoadingWishlist] = useState(true);

  const [albums, setAlbums] = useState<AlbumRecord[]>([]);
  const [loadingAlbums, setLoadingAlbums] = useState(true);

  const [activeTab, setActiveTab] = useState<AppTab>('wall');
  const [listsSubTab, setListsSubTab] = useState<ListsSubTab>('albums');
  const [selectedPosterId, setSelectedPosterId] = useState<string | null>(null);
  const [editingPosterId, setEditingPosterId] = useState<string | null>(null);
  const [selectedAlbumId, setSelectedAlbumId] = useState<string | null>(null);
  const [convertingWish, setConvertingWish] = useState<WishlistItem | null>(null);

  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = (message: string, durationMs = 2800) => {
    setToast(message);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, durationMs);
  };

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  // Auth readiness gate
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        ensureUserProfile(nextUser).catch((err) => {
          console.error('Profile sync warning:', err);
        });
      } else {
        setPosters([]);
        setWishlist([]);
        setAlbums([]);
        setLoadingPosters(false);
        setLoadingWishlist(false);
        setLoadingAlbums(false);
        setSelectedPosterId(null);
        setEditingPosterId(null);
        setSelectedAlbumId(null);
        setConvertingWish(null);
        setActiveTab('wall');
        clearMediaCache();
      }
    });
    return unsubscribe;
  }, []);

  // Real-time offline-capable subscription to posters
  const uid = user?.uid;
  useEffect(() => {
    if (!authReady || !uid) return;

    setLoadingPosters(true);
    const path = `users/${uid}/posters`;
    const liveQuery = query(
      collection(db, path),
      where('ownerId', '==', uid),
      limit(500),
    );

    const unsubscribe = onSnapshot(
      liveQuery,
      { includeMetadataChanges: true },
      (snapshot) => {
        const items: PosterRecord[] = snapshot.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            id: docSnap.id,
            ownerId: String(d.ownerId ?? uid),
            title: String(d.title ?? ''),
            titleNormalized: String(d.titleNormalized ?? ''),
            acquiredDate: String(d.acquiredDate ?? ''),
            posterMediaId: String(d.posterMediaId ?? ''),
            posterThumbId: String(d.posterThumbId ?? ''),
            ticketMediaId: String(d.ticketMediaId ?? ''),
            acquireMethod: d.acquireMethod ?? '',
            cinema: String(d.cinema ?? ''),
            format: String(d.format ?? ''),
            weekLabel: String(d.weekLabel ?? ''),
            size: String(d.size ?? ''),
            version: String(d.version ?? ''),
            quantity: Number(d.quantity ?? 1),
            cost: Number(d.cost ?? 0),
            condition: d.condition ?? '',
            storageLocation: String(d.storageLocation ?? ''),
            watchedDate: String(d.watchedDate ?? ''),
            companions: String(d.companions ?? ''),
            notes: String(d.notes ?? ''),
            forTrade: Boolean(d.forTrade),
            tradeNote: String(d.tradeNote ?? ''),
            createdAt: d.createdAt,
            updatedAt: d.updatedAt,
            hasPendingWrites: docSnap.metadata.hasPendingWrites,
          };
        });
        setPosters(items);
        setLoadingPosters(false);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      },
    );

    return unsubscribe;
  }, [authReady, uid]);

  // Real-time offline-capable subscription to wishlist
  useEffect(() => {
    if (!authReady || !uid) return;

    setLoadingWishlist(true);
    const path = `users/${uid}/wishlist`;
    const wishQuery = query(
      collection(db, path),
      where('ownerId', '==', uid),
      limit(300),
    );

    const unsubscribe = onSnapshot(
      wishQuery,
      { includeMetadataChanges: true },
      (snapshot) => {
        const items: WishlistItem[] = snapshot.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            id: docSnap.id,
            ownerId: String(d.ownerId ?? uid),
            title: String(d.title ?? ''),
            bonusStartDate: String(d.bonusStartDate ?? ''),
            cinema: String(d.cinema ?? ''),
            notes: String(d.notes ?? ''),
            createdAt: d.createdAt,
            updatedAt: d.updatedAt,
            hasPendingWrites: docSnap.metadata.hasPendingWrites,
          };
        });
        setWishlist(items);
        setLoadingWishlist(false);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      },
    );

    return unsubscribe;
  }, [authReady, uid]);

  // Real-time offline-capable subscription to private albums
  useEffect(() => {
    if (!authReady || !uid) return;

    setLoadingAlbums(true);
    const path = `users/${uid}/albums`;
    const albumQuery = query(
      collection(db, path),
      where('ownerId', '==', uid),
      limit(100),
    );

    const unsubscribe = onSnapshot(
      albumQuery,
      { includeMetadataChanges: true },
      (snapshot) => {
        const items: AlbumRecord[] = snapshot.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            id: docSnap.id,
            ownerId: String(d.ownerId ?? uid),
            title: String(d.title ?? ''),
            description: String(d.description ?? ''),
            coverPosterId: String(d.coverPosterId ?? ''),
            posterIds: Array.isArray(d.posterIds)
              ? d.posterIds.filter((id): id is string => typeof id === 'string')
              : [],
            shareEnabled: Boolean(d.shareEnabled),
            shareCode: String(d.shareCode ?? ''),
            createdAt: d.createdAt,
            updatedAt: d.updatedAt,
            hasPendingWrites: docSnap.metadata.hasPendingWrites,
          };
        });
        setAlbums(items);
        setLoadingAlbums(false);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      },
    );

    return unsubscribe;
  }, [authReady, uid]);

  const pendingCount = useMemo(
    () =>
      posters.filter((p) => p.hasPendingWrites).length +
      wishlist.filter((w) => w.hasPendingWrites).length +
      albums.filter((a) => a.hasPendingWrites).length,
    [posters, wishlist, albums],
  );

  const postersById = useMemo(
    () => new Map(posters.map((p) => [p.id, p])),
    [posters],
  );

  const cinemaSuggestions = useMemo(
    () =>
      Array.from(
        new Set(posters.map((p) => p.cinema.trim()).filter(Boolean)),
      ).sort(),
    [posters],
  );

  const selectedPoster = useMemo(
    () => posters.find((p) => p.id === selectedPosterId) ?? null,
    [posters, selectedPosterId],
  );

  const editingPoster = useMemo(
    () => posters.find((p) => p.id === editingPosterId) ?? null,
    [posters, editingPosterId],
  );

  const selectedAlbum = useMemo(
    () => albums.find((a) => a.id === selectedAlbumId) ?? null,
    [albums, selectedAlbumId],
  );

  const currentNav = useMemo<NavSnapshot>(
    () => ({
      tab: activeTab,
      listsSubTab,
      selectedAlbumId,
      selectedPosterId,
      editingPosterId,
      convertingWishId: convertingWish?.id ?? null,
      shareCode: shareRoute.active ? shareRoute.code : null,
      shareInvalid: shareRoute.active ? shareRoute.invalid : false,
    }),
    [
      activeTab,
      listsSubTab,
      selectedAlbumId,
      selectedPosterId,
      editingPosterId,
      convertingWish,
      shareRoute,
    ],
  );

  const currentNavRef = useRef(currentNav);
  currentNavRef.current = currentNav;
  const userRef = useRef(user);
  userRef.current = user;
  const wishlistRef = useRef(wishlist);
  wishlistRef.current = wishlist;
  const lastCommittedNavRef = useRef<NavSnapshot>(currentNav);
  const restoringFromPopRef = useRef(false);

  const applyNavSnapshot = (snap: NavSnapshot) => {
    restoringFromPopRef.current = true;
    setShareRoute({
      active: Boolean(snap.shareCode || snap.shareInvalid),
      code: snap.shareCode,
      invalid: snap.shareInvalid,
    });
    setActiveTab(snap.tab);
    setListsSubTab(snap.listsSubTab);
    setSelectedAlbumId(snap.selectedAlbumId);
    setSelectedPosterId(snap.selectedPosterId);
    setEditingPosterId(snap.editingPosterId);
    if (snap.convertingWishId) {
      const found = wishlistRef.current.find((w) => w.id === snap.convertingWishId) ?? null;
      setConvertingWish(found);
    } else {
      setConvertingWish(null);
    }
    lastCommittedNavRef.current = snap;
  };

  // Register getter & install History guard only after first real user gesture (Chrome rule)
  useEffect(() => {
    setCurrentNavGetter(() => currentNavRef.current);

    const onFirstGesture = (e: Event) => {
      if ('isTrusted' in e && !e.isTrusted) return;
      ensureGuardFromUserGesture();
    };

    window.addEventListener('pointerdown', onFirstGesture, { capture: true, passive: true });
    window.addEventListener('keydown', onFirstGesture, { capture: true, passive: true });
    return () => {
      window.removeEventListener('pointerdown', onFirstGesture, { capture: true });
      window.removeEventListener('keydown', onFirstGesture, { capture: true });
    };
  }, []);

  // Push History entry whenever logical navigation state changes (not during popstate/intro/auth)
  useEffect(() => {
    if (restoringFromPopRef.current) {
      restoringFromPopRef.current = false;
      return;
    }
    const prevNav = lastCommittedNavRef.current;
    if (isSameNav(prevNav, currentNav)) return;
    lastCommittedNavRef.current = currentNav;
    resetExitPrompt();

    const isMainTab = (nav: NavSnapshot) =>
      !nav.shareCode &&
      !nav.shareInvalid &&
      !nav.selectedPosterId &&
      !nav.editingPosterId &&
      !nav.selectedAlbumId &&
      !nav.convertingWishId &&
      (nav.tab === 'wall' ||
        nav.tab === 'timeline' ||
        nav.tab === 'lists' ||
        nav.tab === 'settings');

    // Non-wall main tab <-> non-wall main tab: replace so tab switching never accumulates history
    if (
      isMainTab(prevNav) &&
      prevNav.tab !== 'wall' &&
      isMainTab(currentNav) &&
      currentNav.tab !== 'wall'
    ) {
      replaceNavHistory(currentNav);
      return;
    }

    pushNavHistory(currentNav);
  }, [currentNav]);

  // Central Android Back / gesture handler
  useEffect(() => {
    const onPopState = (event: PopStateEvent) => {
      if (shouldIgnorePopEvent()) return;

      // 1. Overlays / modals / lightboxes / menus / multi-select / dirty-form confirm first
      if (consumeTopBackHandler()) {
        return;
      }

      const activeNav = currentNavRef.current;
      const isSignedIn = Boolean(userRef.current);
      const state = event.state;

      // 2. Reached the base guard entry (no prior in-app page)
      if (!isPaHistoryState(state) || state.kind === 'base') {
        if (activeNav.shareCode || activeNav.shareInvalid) {
          if (isSignedIn) {
            // Owner opening a share link directly returns cleanly to home wall
            const homeNav: NavSnapshot = {
              tab: 'wall',
              listsSubTab: 'albums',
              selectedAlbumId: null,
              selectedPosterId: null,
              editingPosterId: null,
              convertingWishId: null,
              shareCode: null,
              shareInvalid: false,
            };
            clearShareHash();
            resetExitPrompt();
            applyNavSnapshot(homeNav);
            window.history.replaceState(
              { __pa: true, kind: 'base', seq: 0, nav: homeNav },
              '',
              `${window.location.pathname}${window.location.search}`,
            );
            pushGuardBack(homeNav);
            return;
          }
          // Guest MUST NOT enter private views; double-back exits browser/site
          const result = handleExitAttempt(activeNav);
          if (result === 'prompt') {
            showToast('再按一次返回鍵退出', 2000);
          }
          return;
        }

        // If somehow on a sub-page with no prior history, return to home wall first
        if (isSignedIn && !isHomeNav(activeNav)) {
          const homeNav: NavSnapshot = {
            tab: 'wall',
            listsSubTab: 'albums',
            selectedAlbumId: null,
            selectedPosterId: null,
            editingPosterId: null,
            convertingWishId: null,
            shareCode: null,
            shareInvalid: false,
          };
          resetExitPrompt();
          applyNavSnapshot(homeNav);
          pushGuardBack(homeNav);
          return;
        }

        // On Home (or Login): double-back within 2s exits
        const result = handleExitAttempt(activeNav);
        if (result === 'prompt') {
          showToast('再按一次返回鍵退出', 2000);
        }
        return;
      }

      // 3. Normal in-app history navigation entry
      resetExitPrompt();
      const targetNav = state.nav;

      // Guest security isolation: never restore a private app view if signed out
      if (!isSignedIn && !targetNav.shareCode && !targetNav.shareInvalid) {
        const result = handleExitAttempt(activeNav);
        if (result === 'prompt') {
          showToast('再按一次返回鍵退出', 2000);
        }
        return;
      }

      applyNavSnapshot(targetNav);
    };

    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigateTo = (tab: AppTab, sub?: ListsSubTab) => {
    const activeNav = currentNavRef.current;
    const isCurrentlyNonWallMainTab =
      !activeNav.shareCode &&
      !activeNav.shareInvalid &&
      !activeNav.selectedPosterId &&
      !activeNav.editingPosterId &&
      !activeNav.selectedAlbumId &&
      !activeNav.convertingWishId &&
      (activeNav.tab === 'timeline' ||
        activeNav.tab === 'lists' ||
        activeNav.tab === 'settings');

    // Returning to 海報牆 from another main tab pops back to the existing wall entry
    if (tab === 'wall' && isCurrentlyNonWallMainTab) {
      const st = window.history.state;
      if (isPaHistoryState(st) && st.kind === 'nav' && st.seq > 1) {
        window.history.back();
        return;
      }
    }

    setSelectedPosterId(null);
    setEditingPosterId(null);
    setSelectedAlbumId(null);
    setConvertingWish(null);
    if (sub) setListsSubTab(sub);
    setActiveTab(tab);
  };

  const goBackInApp = (fallback: () => void) => {
    const st = window.history.state;
    if (isPaHistoryState(st) && st.kind === 'nav' && st.seq > 1) {
      window.history.back();
      return;
    }
    fallback();
  };

  const handleSignIn = async () => {
    setAuthError(null);
    setSigningIn(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const code = (err as { code?: string })?.code ?? '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setAuthError(null);
      } else if (code === 'auth/popup-blocked') {
        setAuthError('系統封鎖了登入視窗，請改用 Chrome 分頁開啟或允許彈出視窗後再試。');
      } else if (code === 'auth/unauthorized-domain') {
        setAuthError(`此網址尚未列入登入授權網域（${code}）。`);
      } else if (code) {
        setAuthError(`登入失敗（${code}），請確認網路連線後再試一次。`);
      } else {
        setAuthError('登入失敗，請確認網路連線後再試一次。');
      }
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
  };

  const handleCreatePoster = async (
    input: PosterFormInput,
    posterImage: CompressedImage,
    thumbImage: CompressedImage,
    ticketImage: CompressedImage | null,
    convertFromWishId?: string | null,
  ) => {
    if (!uid) return;
    await createPosterRecord(
      uid,
      input,
      posterImage,
      thumbImage,
      ticketImage,
      convertFromWishId,
    );
    setConvertingWish(null);
    setActiveTab('wall');
    showToast(
      convertFromWishId
        ? '已從願望清單轉成收藏'
        : isOnline
          ? '已新增海報紀錄'
          : '已儲存在本機，連線後自動同步',
    );
  };

  const handleUpdatePoster = async (
    existing: PosterRecord,
    input: PosterFormInput,
    newPosterImages: { poster: CompressedImage; thumb: CompressedImage } | null,
    newTicketImage: CompressedImage | null,
    removeTicket: boolean,
  ) => {
    if (!uid) return;
    const updatedMediaIds = await updatePosterRecord(
      uid,
      existing,
      input,
      newPosterImages,
      newTicketImage,
      removeTicket,
    );
    const sanitized = sanitizePosterInput(input);
    const mergedUpdated: PosterRecord = {
      ...existing,
      ...sanitized,
      posterMediaId: updatedMediaIds.posterMediaId,
      posterThumbId: updatedMediaIds.posterThumbId,
      ticketMediaId: updatedMediaIds.ticketMediaId,
    };
    if (isOnline && albums.some((a) => a.shareEnabled && a.posterIds.includes(existing.id))) {
      const imageChanged = Boolean(newPosterImages);
      syncAlbumsAfterPosterUpdate(
        uid,
        albums,
        mergedUpdated,
        postersById,
        imageChanged,
      ).catch(() => {});
    }
    setEditingPosterId(null);
    setSelectedPosterId(existing.id);
    showToast(isOnline ? '已儲存變更' : '已暫存在本機，連線後自動同步');
  };

  const handleDeletePoster = async (poster: PosterRecord) => {
    if (!uid) return;
    await deletePosterRecord(uid, poster);
    if (albums.some((a) => a.posterIds.includes(poster.id) || a.coverPosterId === poster.id)) {
      cleanupAlbumsAfterPosterDelete(uid, albums, poster.id, postersById).catch(() => {});
    }
    setSelectedPosterId(null);
    setEditingPosterId(null);
    showToast(isOnline ? '已刪除海報紀錄' : '已於本機刪除，連線後同步');
  };

  const handleToggleTrade = async (
    poster: PosterRecord,
    forTrade: boolean,
    tradeNote: string,
  ) => {
    if (!uid) return;
    await togglePosterTrade(uid, poster.id, forTrade, tradeNote);
    showToast(forTrade ? '已加入交換清單' : '已從交換清單移除');
  };

  const handleCreateWish = async (input: WishlistFormInput) => {
    if (!uid) return;
    await createWishlistItem(uid, input);
    showToast(isOnline ? '已加入願望清單' : '已儲存在本機，連線後同步');
  };

  const handleUpdateWish = async (item: WishlistItem, input: WishlistFormInput) => {
    if (!uid) return;
    await updateWishlistItem(uid, item, input);
    showToast('已更新願望項目');
  };

  const handleDeleteWish = async (wishId: string) => {
    if (!uid) return;
    await deleteWishlistItem(uid, wishId);
    showToast('已移除願望項目');
  };

  const handleConvertWish = (item: WishlistItem) => {
    setSelectedPosterId(null);
    setEditingPosterId(null);
    setConvertingWish(item);
    setActiveTab('add');
  };

  const handleCreateAlbum = async (
    input: AlbumFormInput,
    initialPosterIds: string[],
  ) => {
    if (!uid) return;
    const newId = await createAlbumRecord(uid, input, initialPosterIds);
    setListsSubTab('albums');
    setActiveTab('lists');
    setSelectedAlbumId(newId);
    showToast('已建立海報冊');
  };

  const handleUpdateAlbum = async (
    album: AlbumRecord,
    updates: {
      title?: string;
      description?: string;
      coverPosterId?: string;
      posterIds?: string[];
    },
  ) => {
    if (!uid) return;
    await updateAlbumRecord(uid, album, updates, postersById);
  };

  const handleDeleteAlbum = async (album: AlbumRecord) => {
    if (!uid) return;
    await deleteAlbumRecord(uid, album);
    setSelectedAlbumId(null);
    showToast('已刪除海報冊（原海報收藏未受影響）');
  };

  const handleEnableAlbumShare = async (album: AlbumRecord) => {
    if (!uid) throw new Error('尚未登入');
    return enableAlbumShare(uid, album, postersById);
  };

  const handleDisableAlbumShare = async (album: AlbumRecord) => {
    if (!uid) return;
    await disableAlbumShare(uid, album);
  };

  const handleSyncAlbumShare = async (album: AlbumRecord) => {
    if (!uid) return;
    await syncSharedAlbumCopy(uid, album, postersById);
  };

  const handleGoHomeFromShare = () => {
    clearShareHash();
    const homeNav: NavSnapshot = {
      tab: 'wall',
      listsSubTab: 'albums',
      selectedAlbumId: null,
      selectedPosterId: null,
      editingPosterId: null,
      convertingWishId: null,
      shareCode: null,
      shareInvalid: false,
    };
    resetExitPrompt();
    if (!user) {
      replaceNavHistory(homeNav);
      restoringFromPopRef.current = true;
      lastCommittedNavRef.current = homeNav;
      setShareRoute({ active: false, code: null, invalid: false });
      return;
    }
    setShareRoute({ active: false, code: null, invalid: false });
    navigateTo('wall');
  };

  let mainView: React.ReactNode;

  // Public shared album route renders BEFORE login gate so guests need no account
  if (shareRoute.active) {
    mainView = (
      <PublicAlbumView
        shareCode={shareRoute.code}
        invalidFormat={shareRoute.invalid}
        isDark={isDark}
        onToggleTheme={toggleTheme}
        onGoHome={handleGoHomeFromShare}
      />
    );
  } else if (!authReady) {
    mainView = (
      <div className="min-h-dvh flex items-center justify-center bg-[#f6f5f0] dark:bg-[#0c0d10] text-[#5b5b63] dark:text-[#a1a3ad]">
        <Loader2 className="w-6 h-6 animate-spin text-[#9a6d14] dark:text-[#d9a441]" />
      </div>
    );
  } else if (!user || !uid) {
    mainView = (
      <LoginView
        onSignIn={handleSignIn}
        signingIn={signingIn}
        error={authError}
        isDark={isDark}
        onToggleTheme={toggleTheme}
      />
    );
  } else {
  const isEditing = Boolean(editingPoster);
  const isViewingDetail = Boolean(selectedPoster) && !isEditing;
  const isViewingAlbum = Boolean(selectedAlbum) && !isEditing && !isViewingDetail;
  const isAdding = activeTab === 'add' && !isEditing && !isViewingDetail && !isViewingAlbum;
  const showNav = !isAdding && !isEditing && !isViewingDetail && !isViewingAlbum;

  mainView = (
    <div className="min-h-dvh bg-[#f6f5f0] dark:bg-[#0c0d10] text-[#18181b] dark:text-[#f4f3ef] md:flex">
      {/* Desktop Sidebar Navigation */}
      <aside className="hidden md:flex md:flex-col md:w-56 md:shrink-0 md:sticky md:top-0 md:h-dvh border-r border-black/10 dark:border-white/10 bg-[#f6f5f0] dark:bg-[#0c0d10] px-4 py-6">
        <button
          type="button"
          onClick={() => navigateTo('wall')}
          className="text-lg font-bold tracking-tight px-3 text-left whitespace-nowrap"
        >
          影藏海報
        </button>

        <nav className="mt-8 space-y-1 flex-1">
          <button
            type="button"
            onClick={() => navigateTo('wall')}
            className={`w-full min-h-[42px] flex items-center gap-3 px-3 rounded-xl text-sm font-medium transition-colors ${
              activeTab === 'wall' && showNav
                ? 'bg-black/8 dark:bg-white/10 text-[#9a6d14] dark:text-[#d9a441]'
                : 'text-[#5b5b63] dark:text-[#a1a3ad] hover:bg-black/5 dark:hover:bg-white/5'
            }`}
          >
            <LayoutGrid className="w-4 h-4" />
            <span>海報牆</span>
          </button>

          <button
            type="button"
            onClick={() => navigateTo('timeline')}
            className={`w-full min-h-[42px] flex items-center gap-3 px-3 rounded-xl text-sm font-medium transition-colors ${
              activeTab === 'timeline' && showNav
                ? 'bg-black/8 dark:bg-white/10 text-[#9a6d14] dark:text-[#d9a441]'
                : 'text-[#5b5b63] dark:text-[#a1a3ad] hover:bg-black/5 dark:hover:bg-white/5'
            }`}
          >
            <CalendarDays className="w-4 h-4" />
            <span>時間軸</span>
          </button>

          <button
            type="button"
            onClick={() => navigateTo('add')}
            className={`w-full min-h-[42px] flex items-center gap-3 px-3 rounded-xl text-sm font-medium transition-colors ${
              isAdding
                ? 'bg-[#9a6d14] dark:bg-[#d9a441] text-white dark:text-[#0c0d10]'
                : 'text-[#5b5b63] dark:text-[#a1a3ad] hover:bg-black/5 dark:hover:bg-white/5'
            }`}
          >
            <Plus className="w-4 h-4" />
            <span>新增海報</span>
          </button>

          <div className="my-3 border-t border-black/8 dark:border-white/8" />

          <button
            type="button"
            onClick={() => navigateTo('lists', 'albums')}
            className={`w-full min-h-[42px] flex items-center gap-3 px-3 rounded-xl text-sm font-medium transition-colors ${
              ((activeTab === 'lists' && listsSubTab === 'albums' && showNav) || isViewingAlbum)
                ? 'bg-black/8 dark:bg-white/10 text-[#9a6d14] dark:text-[#d9a441]'
                : 'text-[#5b5b63] dark:text-[#a1a3ad] hover:bg-black/5 dark:hover:bg-white/5'
            }`}
          >
            <BookOpen className="w-4 h-4" />
            <span>海報冊</span>
          </button>

          <button
            type="button"
            onClick={() => navigateTo('lists', 'wishlist')}
            className={`w-full min-h-[42px] flex items-center gap-3 px-3 rounded-xl text-sm font-medium transition-colors ${
              activeTab === 'lists' && listsSubTab === 'wishlist' && showNav
                ? 'bg-black/8 dark:bg-white/10 text-[#9a6d14] dark:text-[#d9a441]'
                : 'text-[#5b5b63] dark:text-[#a1a3ad] hover:bg-black/5 dark:hover:bg-white/5'
            }`}
          >
            <Bookmark className="w-4 h-4" />
            <span>願望清單</span>
          </button>

          <button
            type="button"
            onClick={() => navigateTo('lists', 'exchange')}
            className={`w-full min-h-[42px] flex items-center gap-3 px-3 rounded-xl text-sm font-medium transition-colors ${
              activeTab === 'lists' && listsSubTab === 'exchange' && showNav
                ? 'bg-black/8 dark:bg-white/10 text-[#9a6d14] dark:text-[#d9a441]'
                : 'text-[#5b5b63] dark:text-[#a1a3ad] hover:bg-black/5 dark:hover:bg-white/5'
            }`}
          >
            <ArrowLeftRight className="w-4 h-4" />
            <span>交換清單</span>
          </button>

          <button
            type="button"
            onClick={() => navigateTo('stats')}
            className={`w-full min-h-[42px] flex items-center gap-3 px-3 rounded-xl text-sm font-medium transition-colors ${
              activeTab === 'stats' && showNav
                ? 'bg-black/8 dark:bg-white/10 text-[#9a6d14] dark:text-[#d9a441]'
                : 'text-[#5b5b63] dark:text-[#a1a3ad] hover:bg-black/5 dark:hover:bg-white/5'
            }`}
          >
            <BarChart3 className="w-4 h-4" />
            <span>收藏統計</span>
          </button>

          <button
            type="button"
            onClick={() => navigateTo('settings')}
            className={`w-full min-h-[42px] flex items-center gap-3 px-3 rounded-xl text-sm font-medium transition-colors ${
              activeTab === 'settings' && showNav
                ? 'bg-black/8 dark:bg-white/10 text-[#9a6d14] dark:text-[#d9a441]'
                : 'text-[#5b5b63] dark:text-[#a1a3ad] hover:bg-black/5 dark:hover:bg-white/5'
            }`}
          >
            <Settings className="w-4 h-4" />
            <span>設定與備份</span>
          </button>
        </nav>

        <div className="pt-4 border-t border-black/10 dark:border-white/10 px-3 text-xs text-[#5b5b63] dark:text-[#a1a3ad] truncate">
          {user.displayName || user.email}
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0">
        {isEditing && editingPoster ? (
          <PosterForm
            uid={uid}
            mode="edit"
            initialPoster={editingPoster}
            existingPosters={posters}
            onCancel={() => goBackInApp(() => setEditingPosterId(null))}
            onSaveCreate={handleCreatePoster}
            onSaveEdit={handleUpdatePoster}
          />
        ) : isViewingDetail && selectedPoster ? (
          <PosterDetail
            uid={uid}
            poster={selectedPoster}
            onBack={() => goBackInApp(() => setSelectedPosterId(null))}
            onEdit={(p) => setEditingPosterId(p.id)}
            onDelete={handleDeletePoster}
            onToggleTrade={handleToggleTrade}
          />
        ) : isViewingAlbum && selectedAlbum ? (
          <AlbumDetailView
            uid={uid}
            album={selectedAlbum}
            allAlbums={albums}
            posters={posters}
            isOnline={isOnline}
            onBack={() => goBackInApp(() => setSelectedAlbumId(null))}
            onUpdateAlbum={handleUpdateAlbum}
            onDeleteAlbum={handleDeleteAlbum}
            onEnableShare={handleEnableAlbumShare}
            onDisableShare={handleDisableAlbumShare}
            onSyncShare={handleSyncAlbumShare}
            onOpenPoster={(p) => setSelectedPosterId(p.id)}
            onNotify={showToast}
          />
        ) : isAdding ? (
          <PosterForm
            key={convertingWish ? convertingWish.id : 'new-poster'}
            uid={uid}
            mode="create"
            prefillFromWish={convertingWish}
            existingPosters={posters}
            onCancel={() =>
              goBackInApp(() => {
                const cameFromWish = Boolean(convertingWish);
                setConvertingWish(null);
                if (cameFromWish) {
                  setListsSubTab('wishlist');
                  setActiveTab('lists');
                } else {
                  setActiveTab('wall');
                }
              })
            }
            onSaveCreate={handleCreatePoster}
            onSaveEdit={handleUpdatePoster}
          />
        ) : activeTab === 'timeline' ? (
          <TimelineView
            uid={uid}
            posters={posters}
            loading={loadingPosters}
            onSelectPoster={(p) => setSelectedPosterId(p.id)}
            onAddNew={() => navigateTo('add')}
          />
        ) : activeTab === 'lists' ? (
          <ListsView
            uid={uid}
            subTab={listsSubTab}
            onChangeSubTab={setListsSubTab}
            albums={albums}
            loadingAlbums={loadingAlbums}
            wishlist={wishlist}
            loadingWishlist={loadingWishlist}
            posters={posters}
            cinemaSuggestions={cinemaSuggestions}
            isDark={isDark}
            onCreateAlbum={handleCreateAlbum}
            onSelectAlbum={(a) => setSelectedAlbumId(a.id)}
            onCreateWish={handleCreateWish}
            onUpdateWish={handleUpdateWish}
            onDeleteWish={handleDeleteWish}
            onConvertWish={handleConvertWish}
            onSelectPoster={(p) => setSelectedPosterId(p.id)}
            onToggleTrade={handleToggleTrade}
            onNotify={showToast}
          />
        ) : activeTab === 'stats' ? (
          <StatsView posters={posters} />
        ) : activeTab === 'settings' ? (
          <SettingsView
            user={user}
            posters={posters}
            wishlist={wishlist}
            isOnline={isOnline}
            pendingCount={pendingCount}
            isDark={isDark}
            introEnabled={introEnabled}
            onToggleTheme={toggleTheme}
            onToggleIntro={toggleIntro}
            onSignOut={handleSignOut}
            onOpenStats={() => navigateTo('stats')}
            onNotify={showToast}
          />
        ) : (
          <PosterWall
            uid={uid}
            posters={posters}
            albums={albums}
            loading={loadingPosters}
            isOnline={isOnline}
            pendingCount={pendingCount}
            onSelectPoster={(p) => setSelectedPosterId(p.id)}
            onAddNew={() => navigateTo('add')}
            onCreateAlbum={handleCreateAlbum}
            onUpdateAlbum={handleUpdateAlbum}
            onNotify={showToast}
          />
        )}
      </div>

      {/* Mobile Bottom Navigation (5 clean thumb-zone tabs, 60px + safe area) */}
      {showNav && (
        <nav
          aria-label="主導覽列"
          className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-[#f6f5f0]/95 dark:bg-[#0c0d10]/95 backdrop-blur-md border-t border-black/10 dark:border-white/10 pb-safe"
        >
          <div className="grid grid-cols-5 h-[60px] items-center">
            <button
              type="button"
              onClick={() => navigateTo('wall')}
              className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 transition-colors ${
                activeTab === 'wall'
                  ? 'text-[#9a6d14] dark:text-[#d9a441]'
                  : 'text-[#5b5b63] dark:text-[#a1a3ad]'
              }`}
            >
              <LayoutGrid className="w-[20px] h-[20px]" strokeWidth={activeTab === 'wall' ? 2.2 : 1.7} />
              <span className="text-[10px] font-medium">海報牆</span>
            </button>

            <button
              type="button"
              onClick={() => navigateTo('timeline')}
              className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 transition-colors ${
                activeTab === 'timeline'
                  ? 'text-[#9a6d14] dark:text-[#d9a441]'
                  : 'text-[#5b5b63] dark:text-[#a1a3ad]'
              }`}
            >
              <CalendarDays className="w-[20px] h-[20px]" strokeWidth={activeTab === 'timeline' ? 2.2 : 1.7} />
              <span className="text-[10px] font-medium">時間軸</span>
            </button>

            <button
              type="button"
              onClick={() => navigateTo('add')}
              aria-label="新增海報"
              className="min-h-[48px] flex items-center justify-center"
            >
              <span className="w-10 h-10 rounded-xl bg-[#9a6d14] dark:bg-[#d9a441] text-white dark:text-[#0c0d10] flex items-center justify-center active:scale-95 transition-transform">
                <Plus className="w-5 h-5" strokeWidth={2.5} />
              </span>
            </button>

            <button
              type="button"
              onClick={() => navigateTo('lists')}
              className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 transition-colors ${
                activeTab === 'lists'
                  ? 'text-[#9a6d14] dark:text-[#d9a441]'
                  : 'text-[#5b5b63] dark:text-[#a1a3ad]'
              }`}
            >
              <Bookmark className="w-[20px] h-[20px]" strokeWidth={activeTab === 'lists' ? 2.2 : 1.7} />
              <span className="text-[10px] font-medium">清單</span>
            </button>

            <button
              type="button"
              onClick={() => navigateTo('settings')}
              className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 transition-colors ${
                activeTab === 'settings' || activeTab === 'stats'
                  ? 'text-[#9a6d14] dark:text-[#d9a441]'
                  : 'text-[#5b5b63] dark:text-[#a1a3ad]'
              }`}
            >
              <Settings className="w-[20px] h-[20px]" strokeWidth={activeTab === 'settings' || activeTab === 'stats' ? 2.2 : 1.7} />
              <span className="text-[10px] font-medium">我的</span>
            </button>
          </div>
        </nav>
      )}

    </div>
  );
  }

  return (
    <>
      {mainView}
      {/* Shared non-intrusive Toast (visible on both owner views and public share route) */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-[80] rounded-xl bg-[#18181b] dark:bg-[#f4f3ef] text-[#f4f3ef] dark:text-[#0c0d10] px-4 py-2.5 text-xs font-medium shadow-lg whitespace-nowrap animate-fade-in"
        >
          {toast}
        </div>
      )}
      {/* Non-blocking launch intro overlay (stays mounted across auth/data transitions) */}
      {showIntro && <IntroOverlay title="影藏海報" onFinish={handleFinishIntro} />}
    </>
  );
}
