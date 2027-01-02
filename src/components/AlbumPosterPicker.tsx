import React, { useMemo, useState } from 'react';
import { Check, CheckCheck, Search, SlidersHorizontal, X } from 'lucide-react';
import {
  ACQUIRE_METHODS,
  ALBUM_LIMITS,
  type PosterRecord,
} from '../types/poster';
import { MediaImage } from './MediaImage';

interface AlbumPosterPickerProps {
  uid: string;
  posters: PosterRecord[];
  selectedIds: string[];
  onChangeSelectedIds: (nextIds: string[]) => void;
  albumCountByPosterId?: Map<string, number>;
  maxSelect?: number;
  onNotify: (msg: string) => void;
}

export const AlbumPosterPicker: React.FC<AlbumPosterPickerProps> = ({
  uid,
  posters,
  selectedIds,
  onChangeSelectedIds,
  albumCountByPosterId,
  maxSelect = ALBUM_LIMITS.maxPosters,
  onNotify,
}) => {
  const [searchText, setSearchText] = useState('');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [yearFilter, setYearFilter] = useState('全部');
  const [methodFilter, setMethodFilter] = useState('全部');
  const [cinemaFilter, setCinemaFilter] = useState('全部');
  const [versionFilter, setVersionFilter] = useState('全部');
  const [sizeFilter, setSizeFilter] = useState('全部');

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const yearOptions = useMemo(
    () =>
      Array.from(
        new Set(
          posters
            .map((p) => p.acquiredDate.slice(0, 4))
            .filter((y) => /^\d{4}$/.test(y)),
        ),
      ).sort((a, b) => b.localeCompare(a)),
    [posters],
  );

  const cinemaOptions = useMemo(
    () => Array.from(new Set(posters.map((p) => p.cinema.trim()).filter(Boolean))).sort(),
    [posters],
  );

  const versionOptions = useMemo(
    () =>
      Array.from(new Set(posters.map((p) => p.version.trim()).filter(Boolean))).sort((a, b) =>
        a.localeCompare(b, 'zh-Hant-TW'),
      ),
    [posters],
  );

  const sizeOptions = useMemo(
    () =>
      Array.from(new Set(posters.map((p) => p.size.trim()).filter(Boolean))).sort((a, b) =>
        a.localeCompare(b, 'zh-Hant-TW'),
      ),
    [posters],
  );

  const hasActiveFilters =
    searchText.trim() !== '' ||
    yearFilter !== '全部' ||
    methodFilter !== '全部' ||
    cinemaFilter !== '全部' ||
    versionFilter !== '全部' ||
    sizeFilter !== '全部';

  const filteredPosters = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return posters.filter((p) => {
      if (yearFilter !== '全部' && !p.acquiredDate.startsWith(yearFilter)) return false;
      if (methodFilter !== '全部' && p.acquireMethod !== methodFilter) return false;
      if (cinemaFilter !== '全部' && p.cinema.trim() !== cinemaFilter) return false;
      if (versionFilter !== '全部' && p.version.trim() !== versionFilter) return false;
      if (sizeFilter !== '全部' && p.size.trim() !== sizeFilter) return false;
      if (q) {
        const hay = [
          p.title,
          p.version,
          p.size,
          p.cinema,
          p.format,
          p.weekLabel,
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
  }, [posters, searchText, yearFilter, methodFilter, cinemaFilter, versionFilter, sizeFilter]);

  const allFilteredSelected =
    filteredPosters.length > 0 && filteredPosters.every((p) => selectedSet.has(p.id));

  const resetFilters = () => {
    setSearchText('');
    setYearFilter('全部');
    setMethodFilter('全部');
    setCinemaFilter('全部');
    setVersionFilter('全部');
    setSizeFilter('全部');
  };

  const toggleId = (posterId: string) => {
    if (selectedSet.has(posterId)) {
      onChangeSelectedIds(selectedIds.filter((id) => id !== posterId));
      return;
    }
    if (selectedIds.length >= maxSelect) {
      onNotify(`每本海報冊最多可加入 ${maxSelect} 張海報`);
      return;
    }
    onChangeSelectedIds([...selectedIds, posterId]);
  };

  const handleToggleSelectAllFiltered = () => {
    if (filteredPosters.length === 0) return;
    if (allFilteredSelected) {
      const filteredIdSet = new Set(filteredPosters.map((p) => p.id));
      onChangeSelectedIds(selectedIds.filter((id) => !filteredIdSet.has(id)));
      return;
    }

    const next = [...selectedIds];
    let addedCount = 0;
    let capped = false;
    for (const p of filteredPosters) {
      if (selectedSet.has(p.id)) continue;
      if (next.length >= maxSelect) {
        capped = true;
        break;
      }
      next.push(p.id);
      addedCount++;
    }
    onChangeSelectedIds(next);
    if (capped) {
      onNotify(`已達上限 ${maxSelect} 張（本次加入 ${addedCount} 張）`);
    }
  };

  const activeFilterCount = [
    yearFilter !== '全部',
    methodFilter !== '全部',
    cinemaFilter !== '全部',
    versionFilter !== '全部',
    sizeFilter !== '全部',
  ].filter(Boolean).length;

  return (
    <div className="flex flex-col min-h-0 flex-1">
      {/* Search + Filter toggle */}
      <div className="px-4 pt-3 pb-2.5 border-b border-black/8 dark:border-white/8 space-y-2.5 shrink-0">
        <div className="flex items-center gap-2">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#5b5b63] dark:text-[#a1a3ad] pointer-events-none" />
            <input
              type="search"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="搜尋片名、版本、尺寸、影城…"
              className="w-full min-h-[40px] pl-9 pr-8 rounded-xl text-sm bg-[#f6f5f0] dark:bg-[#0c0d10] border border-black/10 dark:border-white/10 focus:outline-none focus:border-[#9a6d14] dark:focus:border-[#d9a441]"
            />
            {searchText && (
              <button
                type="button"
                aria-label="清除搜尋"
                onClick={() => setSearchText('')}
                className="absolute right-1 top-1/2 -translate-y-1/2 min-h-[32px] min-w-[32px] flex items-center justify-center text-[#5b5b63] dark:text-[#a1a3ad]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setFiltersOpen((v) => !v)}
            className={`min-h-[40px] px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors ${
              filtersOpen || activeFilterCount > 0
                ? 'border-[#9a6d14] dark:border-[#d9a441] bg-[#9a6d14]/10 dark:bg-[#d9a441]/15 text-[#9a6d14] dark:text-[#d9a441]'
                : 'border-black/10 dark:border-white/12 bg-[#f6f5f0] dark:bg-[#0c0d10] text-[#5b5b63] dark:text-[#a1a3ad]'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>篩選{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}</span>
          </button>
        </div>

        {/* Collapsible filter controls */}
        {filtersOpen && (
          <div className="p-3 rounded-xl bg-[#f6f5f0] dark:bg-[#0c0d10] border border-black/8 dark:border-white/8 space-y-2.5">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              <select
                aria-label="依年份篩選"
                value={yearFilter}
                onChange={(e) => setYearFilter(e.target.value)}
                className="min-h-[36px] rounded-lg bg-white dark:bg-[#15171c] border border-black/10 dark:border-white/12 px-2.5 text-xs font-medium"
              >
                <option value="全部">全部年份</option>
                {yearOptions.map((y) => (
                  <option key={y} value={y}>
                    {y} 年
                  </option>
                ))}
              </select>

              <select
                aria-label="依取得方式篩選"
                value={methodFilter}
                onChange={(e) => setMethodFilter(e.target.value)}
                className="min-h-[36px] rounded-lg bg-white dark:bg-[#15171c] border border-black/10 dark:border-white/12 px-2.5 text-xs font-medium"
              >
                <option value="全部">全部取得方式</option>
                {ACQUIRE_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>

              <select
                aria-label="依影城篩選"
                value={cinemaFilter}
                onChange={(e) => setCinemaFilter(e.target.value)}
                className="min-h-[36px] rounded-lg bg-white dark:bg-[#15171c] border border-black/10 dark:border-white/12 px-2.5 text-xs font-medium"
              >
                <option value="全部">全部影城</option>
                {cinemaOptions.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>

              <select
                aria-label="依版本篩選"
                value={versionFilter}
                onChange={(e) => setVersionFilter(e.target.value)}
                className="min-h-[36px] rounded-lg bg-white dark:bg-[#15171c] border border-black/10 dark:border-white/12 px-2.5 text-xs font-medium"
              >
                <option value="全部">全部版本</option>
                {versionOptions.map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </select>

              <select
                aria-label="依尺寸篩選"
                value={sizeFilter}
                onChange={(e) => setSizeFilter(e.target.value)}
                className="min-h-[36px] rounded-lg bg-white dark:bg-[#15171c] border border-black/10 dark:border-white/12 px-2.5 text-xs font-medium"
              >
                <option value="全部">全部尺寸</option>
                {sizeOptions.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="min-h-[36px] px-2.5 rounded-lg text-xs font-semibold text-[#9a6d14] dark:text-[#d9a441] hover:bg-black/5 dark:hover:bg-white/5"
                >
                  清除篩選
                </button>
              )}
            </div>
          </div>
        )}

        {/* Select-all row */}
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="text-[#5b5b63] dark:text-[#a1a3ad] tabular-nums">
            符合 {filteredPosters.length} 張 · 已選 {selectedIds.length} / {maxSelect}
          </span>
          <div className="flex items-center gap-3 shrink-0">
            {hasActiveFilters && !filtersOpen && (
              <button
                type="button"
                onClick={resetFilters}
                className="text-[#5b5b63] dark:text-[#a1a3ad] hover:underline font-medium"
              >
                清除篩選
              </button>
            )}
            <button
              type="button"
              disabled={filteredPosters.length === 0}
              onClick={handleToggleSelectAllFiltered}
              className="inline-flex items-center gap-1 font-semibold text-[#9a6d14] dark:text-[#d9a441] disabled:opacity-35"
            >
              <CheckCheck className="w-3.5 h-3.5" />
              <span>{allFilteredSelected ? '取消全選' : '全選篩選結果'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Scrollable Poster Grid */}
      <div className="flex-1 overflow-y-auto p-4">
        {filteredPosters.length === 0 ? (
          <div className="py-12 text-center space-y-2">
            <p className="text-sm text-[#5b5b63] dark:text-[#a1a3ad]">
              找不到符合條件的海報
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="min-h-[36px] px-3.5 rounded-lg bg-black/5 dark:bg-white/10 text-xs font-semibold"
              >
                清除所有篩選
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5">
            {filteredPosters.map((p) => {
              const checked = selectedSet.has(p.id);
              const inAlbumsCount = albumCountByPosterId?.get(p.id) ?? 0;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => toggleId(p.id)}
                  className="text-left relative focus:outline-none active:scale-[0.98] transition-transform"
                >
                  <div
                    className={`w-full aspect-[2/3] rounded-xl overflow-hidden bg-[#1e2129] border-2 transition-colors ${
                      checked
                        ? 'border-[#9a6d14] dark:border-[#d9a441]'
                        : 'border-transparent'
                    }`}
                  >
                    <MediaImage
                      uid={uid}
                      mediaId={p.posterThumbId || p.posterMediaId}
                      alt={p.title}
                      fallbackLabel={p.title}
                    />
                  </div>
                  <span
                    className={`absolute top-1.5 right-1.5 w-6 h-6 rounded-full flex items-center justify-center border ${
                      checked
                        ? 'bg-[#9a6d14] dark:bg-[#d9a441] border-transparent text-white dark:text-[#0c0d10]'
                        : 'bg-black/45 border-white/60 text-transparent'
                    }`}
                  >
                    <Check className="w-3.5 h-3.5" strokeWidth={3} />
                  </span>
                  {inAlbumsCount > 0 && (
                    <span className="absolute top-1.5 left-1.5 rounded bg-black/65 px-1.5 py-0.5 text-[10px] font-medium text-white tabular-nums">
                      已在 {inAlbumsCount} 本
                    </span>
                  )}
                  <p className="mt-1 text-[11px] font-medium truncate">{p.title}</p>
                  {(p.version || p.size) && (
                    <p className="text-[10px] text-[#5b5b63] dark:text-[#a1a3ad] truncate">
                      {[p.version, p.size].filter(Boolean).join(' · ')}
                    </p>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
