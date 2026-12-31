import { useEffect, useMemo, useState } from 'react';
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
  CalendarDays,
  LayoutGrid,
  Loader2,
  Plus,
  Settings,
} from 'lucide-react';
import { ListsView } from './components/ListsView';
import { LoginView } from './components/LoginView';
import { PosterDetail } from './components/PosterDetail';
import { PosterForm } from './components/PosterForm';
import { PosterWall } from './components/PosterWall';
import { SettingsView } from './components/SettingsView';
import { StatsView } from './components/StatsView';
import { TimelineView } from './components/TimelineView';
import { useOnlineStatus } from './hooks/usePWAInstall';
import { useTheme } from './hooks/useTheme';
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
import type {
  AppTab,
  CompressedImage,
  ListsSubTab,
  PosterFormInput,
  PosterRecord,
  WishlistFormInput,
  WishlistItem,
} from './types/poster';

export default function App() {
  const { isDark, toggleTheme } = useTheme();
  const isOnline = useOnlineStatus();

  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [posters, setPosters] = useState<PosterRecord[]>([]);
  const [loadingPosters, setLoadingPosters] = useState(true);

  const [wishlist, setWishlist] = useState<WishlistItem[]>([]);
  const [loadingWishlist, setLoadingWishlist] = useState(true);

  const [activeTab, setActiveTab] = useState<AppTab>('wall');
  const [listsSubTab, setListsSubTab] = useState<ListsSubTab>('wishlist');
  const [selectedPosterId, setSelectedPosterId] = useState<string | null>(null);
  const [editingPosterId, setEditingPosterId] = useState<string | null>(null);
  const [convertingWish, setConvertingWish] = useState<WishlistItem | null>(null);

  const [toast, setToast] = useState<string | null>(null);

  const showToast = (message: string) => {
    setToast(message);
  };

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 2800);
    return () => window.clearTimeout(timer);
  }, [toast]);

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
        setLoadingPosters(false);
        setLoadingWishlist(false);
        setSelectedPosterId(null);
        setEditingPosterId(null);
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

  const pendingCount = useMemo(
    () =>
      posters.filter((p) => p.hasPendingWrites).length +
      wishlist.filter((w) => w.hasPendingWrites).length,
    [posters, wishlist],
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

  const navigateTo = (tab: AppTab, sub?: ListsSubTab) => {
    setSelectedPosterId(null);
    setEditingPosterId(null);
    setConvertingWish(null);
    if (sub) setListsSubTab(sub);
    setActiveTab(tab);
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
    await updatePosterRecord(
      uid,
      existing,
      input,
      newPosterImages,
      newTicketImage,
      removeTicket,
    );
    setEditingPosterId(null);
    setSelectedPosterId(existing.id);
    showToast(isOnline ? '已儲存變更' : '已暫存在本機，連線後自動同步');
  };

  const handleDeletePoster = async (poster: PosterRecord) => {
    if (!uid) return;
    await deletePosterRecord(uid, poster);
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

  if (!authReady) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-[#f6f5f0] dark:bg-[#0c0d10] text-[#5b5b63] dark:text-[#a1a3ad]">
        <Loader2 className="w-6 h-6 animate-spin text-[#9a6d14] dark:text-[#d9a441]" />
      </div>
    );
  }

  if (!user || !uid) {
    return (
      <LoginView
        onSignIn={handleSignIn}
        signingIn={signingIn}
        error={authError}
        isDark={isDark}
        onToggleTheme={toggleTheme}
      />
    );
  }

  const isEditing = Boolean(editingPoster);
  const isViewingDetail = Boolean(selectedPoster) && !isEditing;
  const isAdding = activeTab === 'add' && !isEditing && !isViewingDetail;
  const showNav = !isAdding && !isEditing && !isViewingDetail;

  return (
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
            onCancel={() => setEditingPosterId(null)}
            onSaveCreate={handleCreatePoster}
            onSaveEdit={handleUpdatePoster}
          />
        ) : isViewingDetail && selectedPoster ? (
          <PosterDetail
            uid={uid}
            poster={selectedPoster}
            onBack={() => setSelectedPosterId(null)}
            onEdit={(p) => setEditingPosterId(p.id)}
            onDelete={handleDeletePoster}
            onToggleTrade={handleToggleTrade}
          />
        ) : isAdding ? (
          <PosterForm
            key={convertingWish ? convertingWish.id : 'new-poster'}
            uid={uid}
            mode="create"
            prefillFromWish={convertingWish}
            existingPosters={posters}
            onCancel={() => {
              const cameFromWish = Boolean(convertingWish);
              setConvertingWish(null);
              if (cameFromWish) {
                setListsSubTab('wishlist');
                setActiveTab('lists');
              } else {
                setActiveTab('wall');
              }
            }}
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
            wishlist={wishlist}
            loadingWishlist={loadingWishlist}
            posters={posters}
            cinemaSuggestions={cinemaSuggestions}
            isDark={isDark}
            onCreateWish={handleCreateWish}
            onUpdateWish={handleUpdateWish}
            onDeleteWish={handleDeleteWish}
            onConvertWish={handleConvertWish}
            onSelectPoster={(p) => setSelectedPosterId(p.id)}
            onToggleTrade={handleToggleTrade}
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
            onToggleTheme={toggleTheme}
            onSignOut={handleSignOut}
            onOpenStats={() => navigateTo('stats')}
            onNotify={showToast}
          />
        ) : (
          <PosterWall
            uid={uid}
            posters={posters}
            loading={loadingPosters}
            isOnline={isOnline}
            pendingCount={pendingCount}
            onSelectPoster={(p) => setSelectedPosterId(p.id)}
            onAddNew={() => navigateTo('add')}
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

      {/* Non-intrusive Toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-50 rounded-xl bg-[#18181b] dark:bg-[#f4f3ef] text-[#f4f3ef] dark:text-[#0c0d10] px-4 py-2.5 text-xs font-medium shadow-lg whitespace-nowrap animate-fade-in"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
