import React, { useMemo } from 'react';
import { CalendarDays, Plus } from 'lucide-react';
import type { PosterRecord } from '../types/poster';
import { MediaImage } from './MediaImage';

interface TimelineViewProps {
  uid: string;
  posters: PosterRecord[];
  loading: boolean;
  onSelectPoster: (poster: PosterRecord) => void;
  onAddNew: () => void;
}

interface MonthGroup {
  key: string;
  label: string;
  items: PosterRecord[];
  copies: number;
}

export const TimelineView: React.FC<TimelineViewProps> = ({
  uid,
  posters,
  loading,
  onSelectPoster,
  onAddNew,
}) => {
  const groups = useMemo<MonthGroup[]>(() => {
    const map = new Map<string, PosterRecord[]>();
    for (const p of posters) {
      const monthKey = /^\d{4}-\d{2}/.test(p.acquiredDate)
        ? p.acquiredDate.slice(0, 7)
        : '未知日期';
      const arr = map.get(monthKey);
      if (arr) {
        arr.push(p);
      } else {
        map.set(monthKey, [p]);
      }
    }

    const keys = Array.from(map.keys()).sort((a, b) => b.localeCompare(a));
    return keys.map((key) => {
      const items = (map.get(key) ?? []).sort(
        (a, b) => b.acquiredDate.localeCompare(a.acquiredDate) || a.title.localeCompare(b.title),
      );
      const label =
        /^\d{4}-\d{2}$/.test(key)
          ? `${key.slice(0, 4)} 年 ${Number(key.slice(5, 7))} 月`
          : key;
      const copies = items.reduce((sum, p) => sum + (p.quantity || 1), 0);
      return { key, label, items, copies };
    });
  }, [posters]);

  return (
    <div className="min-h-dvh pb-24 md:pb-12">
      <header className="sticky top-0 z-30 min-h-12 sm:min-h-14 pt-safe px-4 sm:px-6 flex items-center justify-between bg-[#f6f5f0]/92 dark:bg-[#0c0d10]/92 backdrop-blur-md border-b border-black/10 dark:border-white/10">
        <h1 className="text-base sm:text-lg font-bold tracking-tight">時間軸</h1>
        {!loading && posters.length > 0 && (
          <span className="text-xs text-[#5b5b63] dark:text-[#a1a3ad] tabular-nums">
            {groups.length} 個月份
          </span>
        )}
      </header>

      <main className="max-w-6xl mx-auto px-3 sm:px-6 pt-3">
        {loading && (
          <div className="space-y-6 pt-3">
            {Array.from({ length: 2 }).map((_, i) => (
              <div key={i} className="space-y-3">
                <div className="h-5 w-28 rounded bg-[#e4e1d7] dark:bg-[#1e2129] animate-pulse" />
                <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 gap-2 sm:gap-3">
                  {Array.from({ length: 3 }).map((__, j) => (
                    <div
                      key={j}
                      className="aspect-[2/3] rounded-lg bg-[#e4e1d7] dark:bg-[#1a1d24] animate-pulse"
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}

        {!loading && groups.length === 0 && (
          <div className="py-20 px-4 text-center flex flex-col items-center">
            <CalendarDays className="w-8 h-8 text-[#5b5b63] dark:text-[#a1a3ad] opacity-60" strokeWidth={1.5} />
            <h2 className="mt-4 text-base font-semibold">尚無時間軸紀錄</h2>
            <p className="mt-1.5 text-sm text-[#5b5b63] dark:text-[#a1a3ad] max-w-xs">
              新增海報後，這裡會自動依照取得月份整理你的收藏足跡。
            </p>
            <button
              type="button"
              onClick={onAddNew}
              className="mt-6 min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-[#9a6d14] dark:bg-[#d9a441] px-5 text-sm font-semibold text-white dark:text-[#0c0d10]"
            >
              <Plus className="w-4 h-4" />
              <span>新增海報</span>
            </button>
          </div>
        )}

        {!loading && groups.length > 0 && (
          <div className="divide-y divide-black/10 dark:divide-white/10">
            {groups.map((group) => (
              <section key={group.key} className="py-5 first:pt-2">
                <div className="sticky top-12 sm:top-14 z-20 -mx-3 sm:-mx-6 px-4 sm:px-6 py-2 bg-[#f6f5f0]/95 dark:bg-[#0c0d10]/95 backdrop-blur-sm flex items-baseline justify-between gap-3">
                  <h2 className="text-sm sm:text-base font-semibold tabular-nums">
                    {group.label}
                  </h2>
                  <span className="text-xs text-[#5b5b63] dark:text-[#a1a3ad] tabular-nums">
                    {group.items.length} 筆 · {group.copies} 張
                  </span>
                </div>

                <div className="mt-2.5 grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-2 sm:gap-3">
                  {group.items.map((poster) => {
                    const dayText = /^\d{4}-\d{2}-\d{2}$/.test(poster.acquiredDate)
                      ? `${Number(poster.acquiredDate.slice(5, 7))}/${Number(poster.acquiredDate.slice(8, 10))}`
                      : '';
                    return (
                      <button
                        key={poster.id}
                        type="button"
                        onClick={() => onSelectPoster(poster)}
                        className="group relative aspect-[2/3] w-full overflow-hidden rounded-lg bg-[#e4e1d7] dark:bg-[#15171c] border border-black/8 dark:border-white/8 text-left active:scale-[0.97] transition-transform"
                      >
                        <MediaImage
                          uid={uid}
                          mediaId={poster.posterThumbId || poster.posterMediaId}
                          alt={poster.title}
                          fallbackLabel={poster.title}
                          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                        />
                        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent pt-7 pb-2 px-2">
                          <p className="text-[11px] sm:text-xs font-semibold text-white leading-tight truncate">
                            {poster.title}
                          </p>
                          <p className="mt-0.5 text-[10px] text-white/75 truncate tabular-nums">
                            {[dayText, poster.weekLabel || poster.format].filter(Boolean).join(' · ')}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        )}
      </main>
    </div>
  );
};
