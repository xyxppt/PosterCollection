import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Film,
  LayoutGrid,
  Link2Off,
  Loader2,
  Moon,
  Sun,
  X,
} from 'lucide-react';
import {
  fetchSharedAlbumView,
  fetchSharedItemFullMedia,
} from '../lib/albumService';
import { computePublicAlbumSummary } from '../lib/albumSummary';
import type {
  SharedAlbumItemRecord,
  SharedAlbumViewData,
} from '../types/poster';
import { useBackHandler } from '../hooks/useBackHandler';
import { AlbumBookViewer, type AlbumBookPageItem } from './AlbumBookViewer';

interface PublicAlbumViewProps {
  shareCode: string | null;
  invalidFormat?: boolean;
  isDark: boolean;
  onToggleTheme: () => void;
  onGoHome: () => void;
}

export const PublicAlbumView: React.FC<PublicAlbumViewProps> = ({
  shareCode,
  invalidFormat = false,
  isDark,
  onToggleTheme,
  onGoHome,
}) => {
  const [loading, setLoading] = useState(Boolean(shareCode && !invalidFormat));
  const [data, setData] = useState<SharedAlbumViewData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'book' | 'grid'>('book');
  const [lightboxItem, setLightboxItem] = useState<SharedAlbumItemRecord | null>(null);
  const [lightboxSrc, setLightboxSrc] = useState<string | null>(null);
  const [lightboxLoading, setLightboxLoading] = useState(false);

  useBackHandler(Boolean(lightboxItem), () => {
    setLightboxItem(null);
  });

  useEffect(() => {
    if (!shareCode || invalidFormat) {
      setLoading(false);
      setData(null);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);

    fetchSharedAlbumView(shareCode)
      .then((res) => {
        if (!cancelled) {
          setData(res);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setError('讀取海報冊失敗，請確認網路連線後重新整理。');
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [shareCode, invalidFormat]);

  useEffect(() => {
    if (!lightboxItem || !shareCode) {
      setLightboxSrc(null);
      setLightboxLoading(false);
      return;
    }
    let cancelled = false;
    setLightboxLoading(true);
    const loadPromise = lightboxItem.hasFullMedia
      ? fetchSharedItemFullMedia(shareCode, lightboxItem.id).then(
          (full) => full ?? (lightboxItem.thumbDataUrl || null),
        )
      : Promise.resolve(lightboxItem.thumbDataUrl || null);

    loadPromise
      .then((src) => {
        if (!cancelled) setLightboxSrc(src);
      })
      .catch(() => {
        if (!cancelled) setLightboxSrc(lightboxItem.thumbDataUrl || null);
      })
      .finally(() => {
        if (!cancelled) setLightboxLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [lightboxItem, shareCode]);

  const publicSummary = useMemo(
    () => (data ? computePublicAlbumSummary(data.items) : null),
    [data],
  );

  const bookItems = useMemo<AlbumBookPageItem[]>(() => {
    if (!data || !shareCode) return [];
    return data.items.map((item) => ({
      id: item.id,
      title: item.title,
      version: item.version,
      size: item.size,
      renderThumb: () =>
        item.thumbDataUrl ? (
          <img
            src={item.thumbDataUrl}
            alt={item.title}
            decoding="async"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center gap-2 p-4 text-center bg-[#1e2129] text-[#a1a3ad]">
            <Film className="w-8 h-8 opacity-50" />
            <span className="text-xs">{item.title}</span>
          </div>
        ),
      loadFullImage: async () => {
        if (item.hasFullMedia) {
          const full = await fetchSharedItemFullMedia(shareCode, item.id);
          if (full) return full;
        }
        return item.thumbDataUrl || null;
      },
    }));
  }, [data, shareCode]);

  return (
    <div className="min-h-dvh flex flex-col bg-[#f6f5f0] dark:bg-[#0c0d10] text-[#18181b] dark:text-[#f4f3ef]">
      {/* Minimal Read-Only Header */}
      <header className="sticky top-0 z-30 min-h-12 sm:min-h-14 pt-safe px-4 sm:px-6 flex items-center justify-between gap-2 bg-[#f6f5f0]/92 dark:bg-[#0c0d10]/92 backdrop-blur-md border-b border-black/10 dark:border-white/10">
        <button
          type="button"
          onClick={onGoHome}
          className="text-sm sm:text-base font-bold tracking-tight whitespace-nowrap shrink-0"
        >
          影藏海報
        </button>

        <div className="flex items-center gap-2 shrink-0">
          <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-black/6 dark:bg-white/10 text-[#5b5b63] dark:text-[#a1a3ad]">
            唯讀分享
          </span>
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={isDark ? '切換為淺色模式' : '切換為深色模式'}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full text-[#5b5b63] dark:text-[#a1a3ad] hover:bg-black/6 dark:hover:bg-white/8"
          >
            {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </header>

      <main className="flex-1 w-full max-w-3xl mx-auto px-4 sm:px-6 py-6 pb-safe">
        {loading ? (
          <div className="py-24 flex flex-col items-center justify-center gap-3 text-[#5b5b63] dark:text-[#a1a3ad]">
            <Loader2 className="w-6 h-6 animate-spin text-[#9a6d14] dark:text-[#d9a441]" />
            <p className="text-xs">正在載入海報冊…</p>
          </div>
        ) : error ? (
          <div className="py-20 text-center space-y-4">
            <p className="text-sm text-red-600 dark:text-red-400">{error}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="min-h-[42px] px-4 rounded-xl border border-black/15 dark:border-white/15 text-sm font-semibold"
            >
              重新整理
            </button>
          </div>
        ) : !data ? (
          <div className="py-20 flex flex-col items-center justify-center text-center gap-3">
            <div className="w-14 h-14 rounded-2xl bg-black/6 dark:bg-white/8 flex items-center justify-center text-[#5b5b63] dark:text-[#a1a3ad]">
              <Link2Off className="w-7 h-7" strokeWidth={1.6} />
            </div>
            <h1 className="text-lg font-bold tracking-tight">
              此分享連結不存在或已關閉
            </h1>
            <p className="text-xs sm:text-sm text-[#5b5b63] dark:text-[#a1a3ad] max-w-xs leading-relaxed">
              擁有者可能已停止分享或刪除此海報冊，請向對方索取新的連結。
            </p>
            <button
              type="button"
              onClick={onGoHome}
              className="mt-2 min-h-[42px] px-5 rounded-xl bg-[#9a6d14] dark:bg-[#d9a441] text-white dark:text-[#0c0d10] text-sm font-semibold"
            >
              前往影藏海報
            </button>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Album Title & Description (zero owner/account info) */}
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
              <div className="space-y-1.5 min-w-0">
                <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
                  {data.album.title}
                </h1>
                {data.album.description && (
                  <p className="text-sm text-[#5b5b63] dark:text-[#a1a3ad] leading-relaxed whitespace-pre-wrap">
                    {data.album.description}
                  </p>
                )}
                <p className="text-xs text-[#5b5b63] dark:text-[#a1a3ad] tabular-nums">
                  共 {data.items.length} 張海報
                </p>
              </div>

              {data.items.length > 0 && (
                <div className="flex items-center p-1 rounded-lg bg-black/6 dark:bg-white/8 self-start sm:self-auto shrink-0">
                  <button
                    type="button"
                    onClick={() => setViewMode('book')}
                    className={`min-h-[32px] px-3 rounded-md text-xs font-semibold inline-flex items-center gap-1 transition-colors ${
                      viewMode === 'book'
                        ? 'bg-white dark:bg-[#15171c] text-[#18181b] dark:text-[#f4f3ef] shadow-xs'
                        : 'text-[#5b5b63] dark:text-[#a1a3ad]'
                    }`}
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    <span>翻頁</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('grid')}
                    className={`min-h-[32px] px-3 rounded-md text-xs font-semibold inline-flex items-center gap-1 transition-colors ${
                      viewMode === 'grid'
                        ? 'bg-white dark:bg-[#15171c] text-[#18181b] dark:text-[#f4f3ef] shadow-xs'
                        : 'text-[#5b5b63] dark:text-[#a1a3ad]'
                    }`}
                  >
                    <LayoutGrid className="w-3.5 h-3.5" />
                    <span>格狀</span>
                  </button>
                </div>
              )}
            </div>

            {/* Public-safe summary (only count, version, size; zero private info) */}
            {publicSummary && publicSummary.totalCount > 0 && (
              <div className="rounded-2xl bg-white dark:bg-[#15171c] border border-black/10 dark:border-white/10 p-3.5 grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                <div>
                  <span className="text-[11px] font-medium text-[#5b5b63] dark:text-[#a1a3ad] mr-2">
                    版本
                  </span>
                  <span className="tabular-nums">
                    {publicSummary.versions.map((v) => `${v.label} ${v.count}`).join(' · ')}
                  </span>
                </div>
                <div>
                  <span className="text-[11px] font-medium text-[#5b5b63] dark:text-[#a1a3ad] mr-2">
                    尺寸
                  </span>
                  <span className="tabular-nums">
                    {publicSummary.sizes.map((s) => `${s.label} ${s.count}`).join(' · ')}
                  </span>
                </div>
              </div>
            )}

            {viewMode === 'book' ? (
              <AlbumBookViewer items={bookItems} />
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4">
                {data.items.map((item) => {
                  const subtitle = [item.version, item.size]
                    .filter(Boolean)
                    .join(' · ');
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setLightboxItem(item)}
                      className="text-left group focus:outline-none"
                    >
                      <div className="w-full aspect-[2/3] rounded-xl overflow-hidden bg-[#1e2129] border border-black/8 dark:border-white/10">
                        {item.thumbDataUrl ? (
                          <img
                            src={item.thumbDataUrl}
                            alt={item.title}
                            loading="lazy"
                            decoding="async"
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-[#a1a3ad]">
                            <Film className="w-6 h-6 opacity-50" />
                          </div>
                        )}
                      </div>
                      <p className="mt-2 text-xs sm:text-sm font-semibold truncate">
                        {item.title}
                      </p>
                      {subtitle && (
                        <p className="text-[11px] text-[#5b5b63] dark:text-[#a1a3ad] truncate">
                          {subtitle}
                        </p>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </main>

      {/* Grid Item Fullscreen Lightbox */}
      {lightboxItem && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex flex-col bg-black/95 text-white animate-fade-in"
          onClick={() => setLightboxItem(null)}
        >
          <div className="flex items-center justify-between px-4 min-h-14 pt-safe shrink-0">
            <div className="min-w-0 pr-4">
              <p className="text-sm font-medium truncate">{lightboxItem.title}</p>
              {(lightboxItem.version || lightboxItem.size) && (
                <p className="text-xs text-white/65 truncate">
                  {[lightboxItem.version, lightboxItem.size]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => setLightboxItem(null)}
              aria-label="關閉預覽"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full bg-white/10 hover:bg-white/20 shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <div
            className="flex-1 flex items-center justify-center p-4 overflow-auto"
            onClick={(e) => e.stopPropagation()}
          >
            {lightboxLoading ? (
              <div className="w-48 aspect-[2/3] rounded-xl bg-white/10 animate-pulse" />
            ) : lightboxSrc ? (
              <img
                src={lightboxSrc}
                alt={lightboxItem.title}
                referrerPolicy="no-referrer"
                className="max-w-full max-h-full object-contain rounded-lg"
              />
            ) : (
              <div className="text-sm text-white/65">無法載入海報圖片</div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
