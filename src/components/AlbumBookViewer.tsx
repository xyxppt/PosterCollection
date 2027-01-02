import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Film, Maximize2, X } from 'lucide-react';
import { useBackHandler } from '../hooks/useBackHandler';

export interface AlbumBookPageItem {
  id: string;
  title: string;
  version: string;
  size: string;
  renderThumb: () => React.ReactNode;
  loadFullImage: () => Promise<string | null>;
}

interface AlbumBookViewerProps {
  items: AlbumBookPageItem[];
  onTapItem?: (item: AlbumBookPageItem) => void;
}

export const AlbumBookViewer: React.FC<AlbumBookViewerProps> = ({
  items,
  onTapItem,
}) => {
  const [index, setIndex] = useState(0);
  const [lightboxItem, setLightboxItem] = useState<AlbumBookPageItem | null>(null);
  const [lightboxSrc, setLightboxSrc] = useState<string | null>(null);
  const [lightboxLoading, setLightboxLoading] = useState(false);

  const touchStartX = useRef<number | null>(null);
  const touchDeltaX = useRef<number>(0);

  useBackHandler(Boolean(lightboxItem), () => {
    setLightboxItem(null);
  });

  // Clamp index if items shrink
  useEffect(() => {
    if (index >= items.length && items.length > 0) {
      setIndex(items.length - 1);
    } else if (items.length === 0 && index !== 0) {
      setIndex(0);
    }
  }, [items.length, index]);

  const goPrev = () => setIndex((prev) => Math.max(0, prev - 1));
  const goNext = () => setIndex((prev) => Math.min(items.length - 1, prev + 1));

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (lightboxItem) {
        if (e.key === 'Escape') setLightboxItem(null);
        return;
      }
      if (e.key === 'ArrowLeft') setIndex((prev) => Math.max(0, prev - 1));
      if (e.key === 'ArrowRight') setIndex((prev) => Math.min(items.length - 1, prev + 1));
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [items.length, lightboxItem]);

  useEffect(() => {
    if (!lightboxItem) {
      setLightboxSrc(null);
      setLightboxLoading(false);
      return;
    }
    let cancelled = false;
    setLightboxLoading(true);
    lightboxItem
      .loadFullImage()
      .then((src) => {
        if (!cancelled) setLightboxSrc(src);
      })
      .catch(() => {
        if (!cancelled) setLightboxSrc(null);
      })
      .finally(() => {
        if (!cancelled) setLightboxLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [lightboxItem]);

  if (items.length === 0) {
    return (
      <div className="py-16 flex flex-col items-center justify-center text-center text-[#5b5b63] dark:text-[#a1a3ad] gap-2">
        <Film className="w-8 h-8 opacity-40" strokeWidth={1.5} />
        <p className="text-sm">這本海報冊還沒有海報</p>
      </div>
    );
  }

  const current = items[Math.min(index, items.length - 1)];
  const hasPrev = index > 0;
  const hasNext = index < items.length - 1;

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0].clientX;
    touchDeltaX.current = 0;
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (touchStartX.current === null) return;
    touchDeltaX.current = e.touches[0].clientX - touchStartX.current;
  };

  const handleTouchEnd = () => {
    if (touchStartX.current === null) return;
    const delta = touchDeltaX.current;
    touchStartX.current = null;
    touchDeltaX.current = 0;
    if (delta > 50 && hasPrev) goPrev();
    else if (delta < -50 && hasNext) goNext();
  };

  const metaLine = [current.version, current.size].filter(Boolean).join(' · ');

  return (
    <div className="flex flex-col items-center">
      {/* Page Stage */}
      <div
        className="w-full max-w-sm mx-auto select-none touch-pan-y"
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
      >
        <div
          key={current.id}
          className="relative w-full aspect-[2/3] rounded-2xl overflow-hidden bg-[#15171c] border border-black/10 dark:border-white/10 shadow-xl shadow-black/15 dark:shadow-black/50 animate-fade-in"
        >
          <button
            type="button"
            onClick={() => {
              if (onTapItem) onTapItem(current);
              else setLightboxItem(current);
            }}
            aria-label={`放大查看 ${current.title}`}
            className="w-full h-full block focus:outline-none"
          >
            {current.renderThumb()}
          </button>

          <button
            type="button"
            onClick={() => setLightboxItem(current)}
            aria-label="全螢幕查看海報"
            className="absolute bottom-3 right-3 min-h-[38px] min-w-[38px] flex items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm hover:bg-black/75 transition-colors"
          >
            <Maximize2 className="w-4 h-4" />
          </button>
        </div>

        {/* Clean Caption (only public-safe fields: title, version, size) */}
        <div className="mt-4 text-center px-2 space-y-1">
          <h2 className="text-base sm:text-lg font-bold tracking-tight text-[#18181b] dark:text-[#f4f3ef] leading-snug">
            {current.title}
          </h2>
          {metaLine && (
            <p className="text-xs sm:text-sm text-[#5b5b63] dark:text-[#a1a3ad]">
              {metaLine}
            </p>
          )}
        </div>
      </div>

      {/* Flip Controls */}
      <div className="mt-5 flex items-center justify-center gap-4">
        <button
          type="button"
          onClick={goPrev}
          disabled={!hasPrev}
          aria-label="上一張"
          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full border border-black/12 dark:border-white/15 bg-white dark:bg-[#15171c] text-[#18181b] dark:text-[#f4f3ef] disabled:opacity-30 disabled:pointer-events-none active:scale-95 transition-transform"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>

        <span className="min-w-[72px] text-center text-sm font-semibold tabular-nums text-[#5b5b63] dark:text-[#a1a3ad]">
          {index + 1} / {items.length}
        </span>

        <button
          type="button"
          onClick={goNext}
          disabled={!hasNext}
          aria-label="下一張"
          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full border border-black/12 dark:border-white/15 bg-white dark:bg-[#15171c] text-[#18181b] dark:text-[#f4f3ef] disabled:opacity-30 disabled:pointer-events-none active:scale-95 transition-transform"
        >
          <ChevronRight className="w-5 h-5" />
        </button>
      </div>

      {/* Compact page indicator strip */}
      {items.length > 1 && items.length <= 24 && (
        <div className="mt-3 flex items-center justify-center gap-1.5 flex-wrap max-w-xs">
          {items.map((item, i) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setIndex(i)}
              aria-label={`跳至第 ${i + 1} 張：${item.title}`}
              className={`h-1.5 rounded-full transition-all ${
                i === index
                  ? 'w-5 bg-[#9a6d14] dark:bg-[#d9a441]'
                  : 'w-1.5 bg-black/20 dark:bg-white/25 hover:bg-black/35 dark:hover:bg-white/40'
              }`}
            />
          ))}
        </div>
      )}

      {/* Fullscreen Lightbox */}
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
                  {[lightboxItem.version, lightboxItem.size].filter(Boolean).join(' · ')}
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
              <div className="text-sm text-white/65">無法載入大圖</div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
