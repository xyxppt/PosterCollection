import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookPlus,
  Check,
  CheckCheck,
  CheckSquare,
  CloudUpload,
  Download,
  Film,
  FolderPlus,
  LayoutGrid,
  List,
  Plus,
  Search,
  SlidersHorizontal,
  WifiOff,
  X,
} from 'lucide-react';
import { useBackHandler } from '../hooks/useBackHandler';
import { usePWAInstall } from '../hooks/usePWAInstall';
import {
  ACQUIRE_METHODS,
  ALBUM_LIMITS,
  formatCurrency,
  type AlbumFormInput,
  type AlbumRecord,
  type PosterRecord,
  type SortOption,
  type WallViewMode,
} from '../types/poster';
import { AddToAlbumModal } from './AddToAlbumModal';
import { AlbumCreateModal } from './AlbumCreateModal';
import { MediaImage } from './MediaImage';

interface PosterWallProps {
  uid: string;
  posters: PosterRecord[];
  albums: AlbumRecord[];
  loading: boolean;
  isOnline: boolean;
  pendingCount: number;
  onSelectPoster: (poster: PosterRecord) => void;
  onAddNew: () => void;
  onCreateAlbum: (input: AlbumFormInput, initialPosterIds: string[]) => Promise<void>;
  onUpdateAlbum: (
    album: AlbumRecord,
    updates: {
      title?: string;
      description?: string;
      coverPosterId?: string;
      posterIds?: string[];
    },
  ) => Promise<void>;
  onNotify: (msg: string) => void;
}

const SORT_LABELS: Record<SortOption, string> = {
  acquired_desc: '取得日期（新到舊）',
  acquired_asc: '取得日期（舊到新）',
  watched_desc: '觀影日期（新到舊）',
  title_asc: '片名（A → Z）',
  cost_desc: '花費（高到低）',
};

const LONG_PRESS_MS = 420;
const MOVE_CANCEL_PX = 10;

export const PosterWall: React.FC<PosterWallProps> = ({
  uid,
  posters,
  albums,
  loading,
  isOnline,
  pendingCount,
  onSelectPoster,
  onAddNew,
  onCreateAlbum,
  onUpdateAlbum,
  onNotify,
}) => {
  const { isInstallable, install } = usePWAInstall();
  const [installBannerDismissed, setInstallBannerDismissed] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [queryText, setQueryText] = useState('');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [methodFilter, setMethodFilter] = useState<string>('全部');
  const [cinemaFilter, setCinemaFilter] = useState<string>('全部');
  const [yearFilter, setYearFilter] = useState<string>('全部');
  const [tradeOnly, setTradeOnly] = useState<boolean>(false);
  const [sortBy, setSortBy] = useState<SortOption>('acquired_desc');
  const [viewMode, setViewMode] = useState<WallViewMode>('grid');

  // Multi-select state (entered via long-press or header button)
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [showCreateAlbumModal, setShowCreateAlbumModal] = useState(false);
  const [showAddToAlbumModal, setShowAddToAlbumModal] = useState(false);

  const pressTimerRef = useRef<number | null>(null);
  const pressStartPosRef = useRef<{ x: number; y: number } | null>(null);
  const suppressNextClickRef = useRef(false);

  const clearPressTimer = () => {
    if (pressTimerRef.current !== null) {
      window.clearTimeout(pressTimerRef.current);
      pressTimerRef.current = null;
    }
    pressStartPosRef.current = null;
  };

  useEffect(() => clearPressTimer, []);

  const cinemaOptions = useMemo(
    () =>
      Array.from(new Set(posters.map((p) => p.cinema.trim()).filter(Boolean))).sort(),
    [posters],
  );

  const yearOptions = useMemo(
    () =>
      Array.from(
        new Set(posters.map((p) => p.acquiredDate.slice(0, 4)).filter((y) => /^\d{4}$/.test(y))),
      ).sort((a, b) => b.localeCompare(a)),
    [posters],
  );

  const hasActiveFilters =
    methodFilter !== '全部' ||
    cinemaFilter !== '全部' ||
    yearFilter !== '全部' ||
    tradeOnly ||
    queryText.trim() !== '';

  const filteredPosters = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    const list = posters.filter((p) => {
      if (methodFilter !== '全部' && p.acquireMethod !== methodFilter) return false;
      if (cinemaFilter !== '全部' && p.cinema !== cinemaFilter) return false;
      if (yearFilter !== '全部' && !p.acquiredDate.startsWith(yearFilter)) return false;
      if (tradeOnly && !p.forTrade) return false;
      if (q) {
        const hay = [
          p.title,
          p.cinema,
          p.format,
          p.weekLabel,
          p.version,
          p.size,
          p.storageLocation,
          p.companions,
          p.notes,
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const sorted = [...list];
    sorted.sort((a, b) => {
      switch (sortBy) {
        case 'acquired_asc':
          return a.acquiredDate.localeCompare(b.acquiredDate) || a.title.localeCompare(b.title);
        case 'watched_desc': {
          const wa = a.watchedDate || '0000-00-00';
          const wb = b.watchedDate || '0000-00-00';
          return wb.localeCompare(wa) || b.acquiredDate.localeCompare(a.acquiredDate);
        }
        case 'title_asc':
          return a.title.localeCompare(b.title, 'zh-Hant-TW');
        case 'cost_desc':
          return b.cost - a.cost || b.acquiredDate.localeCompare(a.acquiredDate);
        case 'acquired_desc':
        default:
          return b.acquiredDate.localeCompare(a.acquiredDate) || a.title.localeCompare(b.title);
      }
    });
    return sorted;
  }, [posters, queryText, methodFilter, cinemaFilter, yearFilter, tradeOnly, sortBy]);

  const totalCopies = useMemo(
    () => filteredPosters.reduce((sum, p) => sum + (p.quantity || 1), 0),
    [filteredPosters],
  );

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const albumCountByPosterId = useMemo(() => {
    const counts = new Map<string, number>();
    for (const album of albums) {
      const seen = new Set(album.posterIds);
      for (const id of seen) {
        counts.set(id, (counts.get(id) ?? 0) + 1);
      }
    }
    return counts;
  }, [albums]);

  const allFilteredSelected =
    filteredPosters.length > 0 && filteredPosters.every((p) => selectedSet.has(p.id));

  const exitSelectMode = () => {
    clearPressTimer();
    setSelectMode(false);
    setSelectedIds([]);
  };

  useBackHandler(searchOpen, () => setSearchOpen(false));
  useBackHandler(filtersOpen, () => setFiltersOpen(false));
  useBackHandler(selectMode, exitSelectMode);

  const toggleSelected = (posterId: string) => {
    setSelectedIds((prev) => {
      if (prev.includes(posterId)) {
        return prev.filter((id) => id !== posterId);
      }
      if (prev.length >= ALBUM_LIMITS.maxPosters) {
        onNotify(`一次最多可選 ${ALBUM_LIMITS.maxPosters} 張海報`);
        return prev;
      }
      return [...prev, posterId];
    });
  };

  const handleToggleSelectAllFiltered = () => {
    if (filteredPosters.length === 0) return;
    if (allFilteredSelected) {
      const filteredIdSet = new Set(filteredPosters.map((p) => p.id));
      setSelectedIds((prev) => prev.filter((id) => !filteredIdSet.has(id)));
      return;
    }
    setSelectedIds((prev) => {
      const prevSet = new Set(prev);
      const next = [...prev];
      let added = 0;
      let capped = false;
      for (const p of filteredPosters) {
        if (prevSet.has(p.id)) continue;
        if (next.length >= ALBUM_LIMITS.maxPosters) {
          capped = true;
          break;
        }
        next.push(p.id);
        added++;
      }
      if (capped) {
        onNotify(`已達上限 ${ALBUM_LIMITS.maxPosters} 張（本次加入 ${added} 張）`);
      }
      return next;
    });
  };

  const handleCardPointerDown = (posterId: string, e: React.PointerEvent) => {
    if (selectMode) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    clearPressTimer();
    suppressNextClickRef.current = false;
    pressStartPosRef.current = { x: e.clientX, y: e.clientY };
    pressTimerRef.current = window.setTimeout(() => {
      pressTimerRef.current = null;
      suppressNextClickRef.current = true;
      setSelectMode(true);
      setSelectedIds((prev) => (prev.includes(posterId) ? prev : [...prev, posterId]));
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(18);
      }
    }, LONG_PRESS_MS);
  };

  const handleCardPointerMove = (e: React.PointerEvent) => {
    if (!pressStartPosRef.current || pressTimerRef.current === null) return;
    const dx = e.clientX - pressStartPosRef.current.x;
    const dy = e.clientY - pressStartPosRef.current.y;
    if (Math.hypot(dx, dy) > MOVE_CANCEL_PX) {
      clearPressTimer();
    }
  };

  const handleCardClick = (poster: PosterRecord) => {
    if (suppressNextClickRef.current) {
      suppressNextClickRef.current = false;
      return;
    }
    if (selectMode) {
      toggleSelected(poster.id);
      return;
    }
    onSelectPoster(poster);
  };

  const resetFilters = () => {
    setQueryText('');
    setMethodFilter('全部');
    setCinemaFilter('全部');
    setYearFilter('全部');
    setTradeOnly(false);
  };

  return (
    <div className={`min-h-dvh ${selectMode ? 'pb-40 md:pb-24' : 'pb-20 md:pb-10'}`}>
      {/* Compact Sticky Top Header (48px mobile / 56px desktop) */}
      <header className="sticky top-0 z-30 min-h-12 sm:min-h-14 pt-safe px-4 sm:px-6 flex items-center justify-between gap-2 bg-[#f6f5f0]/92 dark:bg-[#0c0d10]/92 backdrop-blur-md border-b border-black/10 dark:border-white/10">
        {selectMode ? (
          <>
            <button
              type="button"
              onClick={exitSelectMode}
              className="min-h-[40px] px-2 -ml-2 rounded-lg text-sm font-semibold text-[#5b5b63] dark:text-[#a1a3ad] hover:bg-black/5 dark:hover:bg-white/8"
            >
              取消
            </button>

            <span className="text-sm font-bold tabular-nums">
              已選 {selectedIds.length} 張
            </span>

            <button
              type="button"
              disabled={filteredPosters.length === 0}
              onClick={handleToggleSelectAllFiltered}
              className="min-h-[40px] px-2 -mr-2 rounded-lg inline-flex items-center gap-1 text-xs font-semibold text-[#9a6d14] dark:text-[#d9a441] disabled:opacity-35"
            >
              <CheckCheck className="w-4 h-4" />
              <span>{allFilteredSelected ? '取消全選' : '全選'}</span>
            </button>
          </>
        ) : (
          <>
            <div className="flex items-center gap-2.5 min-w-0">
              <h1 className="text-base sm:text-lg font-bold tracking-tight whitespace-nowrap shrink-0">
                影藏海報
              </h1>
              {!isOnline && (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#9a6d14] dark:text-[#d9a441] whitespace-nowrap shrink-0">
                  <WifiOff className="w-3.5 h-3.5" />
                  <span>離線</span>
                </span>
              )}
              {isOnline && pendingCount > 0 && (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#9a6d14] dark:text-[#d9a441] whitespace-nowrap shrink-0 tabular-nums">
                  <CloudUpload className="w-3.5 h-3.5" />
                  <span>同步中 {pendingCount}</span>
                </span>
              )}
            </div>

            <div className="flex items-center shrink-0">
              {posters.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectMode(true);
                    setSelectedIds([]);
                  }}
                  aria-label="多選加入海報冊"
                  title="多選加入海報冊"
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full text-[#5b5b63] dark:text-[#a1a3ad] hover:bg-black/5 dark:hover:bg-white/5"
                >
                  <CheckSquare className="w-[18px] h-[18px]" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setSearchOpen((v) => !v)}
                aria-label="搜尋海報"
                className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full transition-colors ${
                  searchOpen || queryText
                    ? 'text-[#9a6d14] dark:text-[#d9a441] bg-black/5 dark:bg-white/8'
                    : 'text-[#5b5b63] dark:text-[#a1a3ad] hover:bg-black/5 dark:hover:bg-white/5'
                }`}
              >
                <Search className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={() => setFiltersOpen((v) => !v)}
                aria-label="篩選與排序"
                className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full transition-colors ${
                  filtersOpen || methodFilter !== '全部' || cinemaFilter !== '全部' || yearFilter !== '全部' || tradeOnly
                    ? 'text-[#9a6d14] dark:text-[#d9a441] bg-black/5 dark:bg-white/8'
                    : 'text-[#5b5b63] dark:text-[#a1a3ad] hover:bg-black/5 dark:hover:bg-white/5'
                }`}
              >
                <SlidersHorizontal className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode((m) => (m === 'grid' ? 'list' : 'grid'))}
                aria-label={viewMode === 'grid' ? '切換為清單檢視' : '切換為圖牆檢視'}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full text-[#5b5b63] dark:text-[#a1a3ad] hover:bg-black/5 dark:hover:bg-white/5"
              >
                {viewMode === 'grid' ? (
                  <List className="w-5 h-5" />
                ) : (
                  <LayoutGrid className="w-5 h-5" />
                )}
              </button>
            </div>
          </>
        )}
      </header>

      <div className="max-w-7xl mx-auto px-3 sm:px-6">
        {/* Scrollable one-tap PWA install banner (only shown when Chrome allows install) */}
        {isInstallable && !installBannerDismissed && (
          <div className="mt-3 rounded-xl bg-white dark:bg-[#15171c] border border-[#9a6d14]/30 dark:border-[#d9a441]/30 px-3.5 py-2.5 flex items-center justify-between gap-2.5">
            <button
              type="button"
              onClick={install}
              className="flex-1 min-h-[38px] flex items-center gap-2 text-left text-xs font-medium"
            >
              <Download className="w-4 h-4 text-[#9a6d14] dark:text-[#d9a441] shrink-0" />
              <span className="truncate">將「影藏海報」安裝到主畫面，支援離線開啟</span>
            </button>
            <button
              type="button"
              onClick={install}
              className="min-h-[36px] px-3 rounded-lg bg-[#9a6d14] dark:bg-[#d9a441] text-white dark:text-[#0c0d10] text-xs font-semibold whitespace-nowrap shrink-0"
            >
              安裝
            </button>
            <button
              type="button"
              aria-label="略過安裝提示"
              onClick={() => setInstallBannerDismissed(true)}
              className="min-h-[36px] min-w-[36px] -mr-1 flex items-center justify-center rounded-full text-[#5b5b63] dark:text-[#a1a3ad] shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Expandable Search Bar */}
        {searchOpen && (
          <div className="pt-3 animate-fade-in">
            <div className="relative flex items-center">
              <Search className="w-4 h-4 absolute left-3.5 text-[#5b5b63] dark:text-[#a1a3ad] pointer-events-none" />
              <input
                type="search"
                autoFocus
                value={queryText}
                onChange={(e) => setQueryText(e.target.value)}
                placeholder="搜尋片名、影城、版本、收納位置或心得…"
                className="w-full min-h-[44px] pl-10 pr-10 rounded-xl bg-white dark:bg-[#15171c] border border-black/12 dark:border-white/12 text-sm focus:outline-none focus:ring-2 focus:ring-[#9a6d14]/45 dark:focus:ring-[#d9a441]/45"
              />
              {queryText && (
                <button
                  type="button"
                  aria-label="清除搜尋"
                  onClick={() => setQueryText('')}
                  className="absolute right-1 min-h-[40px] min-w-[40px] flex items-center justify-center text-[#5b5b63] dark:text-[#a1a3ad]"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        )}

        {/* Expandable Filter & Sort Controls */}
        {filtersOpen && (
          <div className="mt-3 p-4 rounded-2xl bg-white dark:bg-[#15171c] border border-black/10 dark:border-white/10 space-y-4 animate-fade-in">
            <div>
              <span className="block text-xs font-medium text-[#5b5b63] dark:text-[#a1a3ad] mb-2">
                取得方式
              </span>
              <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                {['全部', ...ACQUIRE_METHODS].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMethodFilter(m)}
                    className={`min-h-[36px] px-3 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                      methodFilter === m
                        ? 'bg-[#9a6d14] dark:bg-[#d9a441] text-white dark:text-[#0c0d10]'
                        : 'bg-black/5 dark:bg-white/8 text-[#18181b] dark:text-[#f4f3ef]'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label
                  htmlFor="filter-year"
                  className="block text-xs font-medium text-[#5b5b63] dark:text-[#a1a3ad] mb-1.5"
                >
                  年份
                </label>
                <select
                  id="filter-year"
                  value={yearFilter}
                  onChange={(e) => setYearFilter(e.target.value)}
                  className="w-full min-h-[42px] rounded-lg bg-[#f6f5f0] dark:bg-[#0c0d10] border border-black/12 dark:border-white/12 px-3 text-xs font-medium tabular-nums"
                >
                  <option value="全部">全部年份</option>
                  {yearOptions.map((y) => (
                    <option key={y} value={y}>
                      {y} 年
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="filter-cinema"
                  className="block text-xs font-medium text-[#5b5b63] dark:text-[#a1a3ad] mb-1.5"
                >
                  影城
                </label>
                <select
                  id="filter-cinema"
                  value={cinemaFilter}
                  onChange={(e) => setCinemaFilter(e.target.value)}
                  className="w-full min-h-[42px] rounded-lg bg-[#f6f5f0] dark:bg-[#0c0d10] border border-black/12 dark:border-white/12 px-3 text-xs font-medium"
                >
                  <option value="全部">全部影城</option>
                  {cinemaOptions.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="filter-sort"
                  className="block text-xs font-medium text-[#5b5b63] dark:text-[#a1a3ad] mb-1.5"
                >
                  排序方式
                </label>
                <select
                  id="filter-sort"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortOption)}
                  className="w-full min-h-[42px] rounded-lg bg-[#f6f5f0] dark:bg-[#0c0d10] border border-black/12 dark:border-white/12 px-3 text-xs font-medium"
                >
                  {(Object.keys(SORT_LABELS) as SortOption[]).map((key) => (
                    <option key={key} value={key}>
                      {SORT_LABELS[key]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 pt-1">
              <button
                type="button"
                onClick={() => setTradeOnly((v) => !v)}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                  tradeOnly
                    ? 'bg-[#9a6d14] dark:bg-[#d9a441] text-white dark:text-[#0c0d10]'
                    : 'bg-black/5 dark:bg-white/8 text-[#18181b] dark:text-[#f4f3ef]'
                }`}
              >
                僅看可交換
              </button>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="text-xs font-medium text-[#9a6d14] dark:text-[#d9a441] underline underline-offset-4 whitespace-nowrap"
                >
                  清除所有篩選
                </button>
              )}
            </div>
          </div>
        )}

        {/* Quiet count bar */}
        {!loading && posters.length > 0 && (
          <div className="pt-3 pb-2.5 px-1 flex items-center justify-between gap-3 text-xs text-[#5b5b63] dark:text-[#a1a3ad] tabular-nums">
            <span>
              {hasActiveFilters ? '篩選結果 ' : ''}共 {filteredPosters.length} 筆 · {totalCopies} 張
              {!selectMode && <span className="hidden sm:inline opacity-70"> · 長按可多選</span>}
            </span>
            {hasActiveFilters && !filtersOpen && (
              <button
                type="button"
                onClick={resetFilters}
                className="text-[#9a6d14] dark:text-[#d9a441] font-medium whitespace-nowrap"
              >
                清除篩選
              </button>
            )}
          </div>
        )}

        {/* Loading Skeleton */}
        {loading && (
          <div className="pt-4 grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-2 sm:gap-3">
            {Array.from({ length: 9 }).map((_, idx) => (
              <div
                key={idx}
                className="aspect-[2/3] rounded-lg bg-[#e4e1d7] dark:bg-[#1a1d24] animate-pulse"
              />
            ))}
          </div>
        )}

        {/* Empty Collection State */}
        {!loading && posters.length === 0 && (
          <div className="py-20 px-4 flex flex-col items-center justify-center text-center">
            <div className="w-24 aspect-[2/3] rounded-xl border border-dashed border-black/20 dark:border-white/20 flex items-center justify-center text-[#5b5b63] dark:text-[#a1a3ad]">
              <Film className="w-7 h-7 opacity-60" strokeWidth={1.5} />
            </div>
            <h2 className="mt-5 text-base font-semibold">還沒有海報收藏</h2>
            <p className="mt-1.5 text-sm text-[#5b5b63] dark:text-[#a1a3ad] max-w-xs leading-relaxed">
              拍下你的第一張電影海報或特典，照片會自動壓縮保存並跨裝置同步。
            </p>
            <button
              type="button"
              onClick={onAddNew}
              className="mt-6 min-h-[46px] inline-flex items-center gap-2 rounded-xl bg-[#9a6d14] dark:bg-[#d9a441] px-5 text-sm font-semibold text-white dark:text-[#0c0d10] active:scale-[0.98] transition-transform"
            >
              <Plus className="w-4 h-4" />
              <span>新增第一張海報</span>
            </button>
          </div>
        )}

        {/* Empty Filter Match State */}
        {!loading && posters.length > 0 && filteredPosters.length === 0 && (
          <div className="py-16 px-4 text-center">
            <p className="text-sm font-medium">找不到符合條件的海報</p>
            <p className="mt-1 text-xs text-[#5b5b63] dark:text-[#a1a3ad]">
              試試其他關鍵字，或重設目前的篩選條件。
            </p>
            <button
              type="button"
              onClick={resetFilters}
              className="mt-4 min-h-[42px] px-4 rounded-xl bg-black/5 dark:bg-white/10 text-xs font-semibold"
            >
              清除篩選
            </button>
          </div>
        )}

        {/* Poster Wall Grid */}
        {!loading && filteredPosters.length > 0 && viewMode === 'grid' && (
          <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-2 sm:gap-3">
            {filteredPosters.map((poster) => {
              const checked = selectedSet.has(poster.id);
              const subLine = [poster.weekLabel, poster.format].filter(Boolean).join(' · ')
                || poster.acquiredDate;
              return (
                <button
                  key={poster.id}
                  type="button"
                  onPointerDown={(e) => handleCardPointerDown(poster.id, e)}
                  onPointerMove={handleCardPointerMove}
                  onPointerUp={clearPressTimer}
                  onPointerCancel={clearPressTimer}
                  onPointerLeave={clearPressTimer}
                  onContextMenu={(e) => {
                    if (selectMode || pressTimerRef.current !== null || suppressNextClickRef.current) {
                      e.preventDefault();
                    }
                  }}
                  onClick={() => handleCardClick(poster)}
                  className={`group relative aspect-[2/3] w-full overflow-hidden rounded-lg bg-[#e4e1d7] dark:bg-[#15171c] text-left select-none active:scale-[0.97] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d9a441] border-2 ${
                    selectMode && checked
                      ? 'border-[#9a6d14] dark:border-[#d9a441] scale-[0.98]'
                      : 'border-black/8 dark:border-white/8'
                  }`}
                >
                  <MediaImage
                    uid={uid}
                    mediaId={poster.posterThumbId || poster.posterMediaId}
                    alt={poster.title}
                    fallbackLabel={poster.title}
                    className={`w-full h-full object-cover transition-transform duration-300 ${
                      selectMode ? '' : 'group-hover:scale-[1.03]'
                    }`}
                  />

                  {selectMode && (
                    <span
                      className={`absolute top-1.5 left-1.5 w-6 h-6 rounded-full flex items-center justify-center border shadow-xs ${
                        checked
                          ? 'bg-[#9a6d14] dark:bg-[#d9a441] border-transparent text-white dark:text-[#0c0d10]'
                          : 'bg-black/45 border-white/75 text-transparent'
                      }`}
                    >
                      <Check className="w-3.5 h-3.5" strokeWidth={3} />
                    </span>
                  )}

                  {/* Subtle top-right quantity / trade / pending indicator */}
                  {(poster.quantity > 1 || poster.forTrade || poster.hasPendingWrites) && (
                    <div className="absolute top-1.5 right-1.5 flex items-center gap-1 rounded bg-black/65 px-1.5 py-0.5 text-[10px] font-medium text-white tabular-nums">
                      {poster.hasPendingWrites && (
                        <CloudUpload className="w-2.5 h-2.5 text-[#f0c774]" />
                      )}
                      {poster.forTrade && <span className="text-[#f0c774]">換</span>}
                      {poster.quantity > 1 && <span>×{poster.quantity}</span>}
                    </div>
                  )}

                  {/* Measured dark scrim for crisp readability */}
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent pt-7 pb-2 px-2">
                    <p className="text-[11px] sm:text-xs font-semibold text-white leading-tight truncate">
                      {poster.title}
                    </p>
                    <p className="mt-0.5 text-[10px] text-white/75 truncate tabular-nums">
                      {subLine}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {/* List View */}
        {!loading && filteredPosters.length > 0 && viewMode === 'list' && (
          <div className="divide-y divide-black/10 dark:divide-white/10 border-t border-black/10 dark:border-white/10">
            {filteredPosters.map((poster) => {
              const checked = selectedSet.has(poster.id);
              const metaParts = [
                poster.acquiredDate,
                poster.acquireMethod || null,
                poster.cinema || null,
                poster.weekLabel || null,
                poster.format || null,
              ].filter(Boolean);
              return (
                <button
                  key={poster.id}
                  type="button"
                  onPointerDown={(e) => handleCardPointerDown(poster.id, e)}
                  onPointerMove={handleCardPointerMove}
                  onPointerUp={clearPressTimer}
                  onPointerCancel={clearPressTimer}
                  onPointerLeave={clearPressTimer}
                  onContextMenu={(e) => {
                    if (selectMode || pressTimerRef.current !== null || suppressNextClickRef.current) {
                      e.preventDefault();
                    }
                  }}
                  onClick={() => handleCardClick(poster)}
                  className={`w-full py-3 px-1 flex items-center gap-3.5 text-left select-none transition-colors ${
                    selectMode && checked
                      ? 'bg-[#9a6d14]/10 dark:bg-[#d9a441]/12'
                      : 'hover:bg-black/[0.03] dark:hover:bg-white/[0.03]'
                  }`}
                >
                  {selectMode && (
                    <span
                      className={`w-6 h-6 rounded-full flex items-center justify-center border shrink-0 ${
                        checked
                          ? 'bg-[#9a6d14] dark:bg-[#d9a441] border-transparent text-white dark:text-[#0c0d10]'
                          : 'border-black/25 dark:border-white/35 text-transparent'
                      }`}
                    >
                      <Check className="w-3.5 h-3.5" strokeWidth={3} />
                    </span>
                  )}
                  <div className="w-12 aspect-[2/3] rounded-md overflow-hidden bg-[#e4e1d7] dark:bg-[#15171c] shrink-0 border border-black/8 dark:border-white/8">
                    <MediaImage
                      uid={uid}
                      mediaId={poster.posterThumbId || poster.posterMediaId}
                      alt={poster.title}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5">
                      <p className="text-sm font-semibold truncate">{poster.title}</p>
                      {poster.hasPendingWrites && (
                        <CloudUpload className="w-3.5 h-3.5 text-[#9a6d14] dark:text-[#d9a441] shrink-0" />
                      )}
                    </div>
                    <p className="mt-1 text-xs text-[#5b5b63] dark:text-[#a1a3ad] truncate tabular-nums">
                      {metaParts.join(' · ')}
                    </p>
                  </div>
                  <div className="text-right shrink-0 tabular-nums">
                    <p className="text-xs font-medium">
                      {poster.cost > 0 ? formatCurrency(poster.cost) : '—'}
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#5b5b63] dark:text-[#a1a3ad]">
                      {poster.quantity} 張
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Floating Multi-Select Action Bar */}
      {selectMode && (
        <div className="fixed inset-x-0 bottom-[calc(60px+env(safe-area-inset-bottom)+8px)] md:bottom-6 z-40 px-3 sm:px-6 pointer-events-none">
          <div className="max-w-md mx-auto pointer-events-auto rounded-2xl bg-[#18181b]/95 dark:bg-[#1d2027]/95 text-white backdrop-blur-md border border-white/15 shadow-xl p-2.5 grid grid-cols-2 gap-2 animate-slide-up">
            <button
              type="button"
              disabled={selectedIds.length === 0}
              onClick={() => setShowCreateAlbumModal(true)}
              className="min-h-[42px] px-3 rounded-xl bg-[#d9a441] text-[#0c0d10] text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-40 active:scale-[0.98] transition-transform"
            >
              <BookPlus className="w-4 h-4 shrink-0" />
              <span>建立海報冊</span>
            </button>
            <button
              type="button"
              disabled={selectedIds.length === 0}
              onClick={() => setShowAddToAlbumModal(true)}
              className="min-h-[42px] px-3 rounded-xl bg-white/12 hover:bg-white/18 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-40 active:scale-[0.98] transition-transform"
            >
              <FolderPlus className="w-4 h-4 shrink-0" />
              <span>加入現有海報冊</span>
            </button>
          </div>
        </div>
      )}

      {/* Create Album Modal (pre-filled with selected posters) */}
      {showCreateAlbumModal && (
        <AlbumCreateModal
          uid={uid}
          posters={posters}
          initialPosterIds={selectedIds}
          albumCountByPosterId={albumCountByPosterId}
          onClose={() => setShowCreateAlbumModal(false)}
          onCreate={async (input, ids) => {
            await onCreateAlbum(input, ids);
            exitSelectMode();
          }}
          onNotify={onNotify}
        />
      )}

      {/* Add to Existing Album Modal */}
      {showAddToAlbumModal && (
        <AddToAlbumModal
          uid={uid}
          albums={albums}
          posters={posters}
          selectedPosterIds={selectedIds}
          onClose={() => setShowAddToAlbumModal(false)}
          onAddToAlbum={async (album, mergedPosterIds) => {
            const nextCover = album.coverPosterId || mergedPosterIds[0] || '';
            await onUpdateAlbum(album, {
              posterIds: mergedPosterIds,
              coverPosterId: nextCover,
            });
            exitSelectMode();
            return mergedPosterIds.length - album.posterIds.length;
          }}
          onCreateNewFromSelection={() => {
            setShowAddToAlbumModal(false);
            setShowCreateAlbumModal(true);
          }}
          onNotify={onNotify}
        />
      )}
    </div>
  );
};
