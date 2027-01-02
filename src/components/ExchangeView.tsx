import React, { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Check,
  Download,
  Image as ImageIcon,
  Loader2,
  Share2,
  X,
} from 'lucide-react';
import {
  generateExchangeShareImage,
  type GeneratedShareImage,
} from '../lib/shareImage';
import { useBackHandler } from '../hooks/useBackHandler';
import type { PosterRecord } from '../types/poster';
import { MediaImage } from './MediaImage';

interface ExchangeViewProps {
  uid: string;
  posters: PosterRecord[];
  isDark: boolean;
  onSelectPoster: (poster: PosterRecord) => void;
  onToggleTrade: (poster: PosterRecord, forTrade: boolean, tradeNote: string) => Promise<void>;
}

export const ExchangeView: React.FC<ExchangeViewProps> = ({
  uid,
  posters,
  isDark,
  onSelectPoster,
  onToggleTrade,
}) => {
  const tradePosters = useMemo(
    () =>
      posters
        .filter((p) => p.forTrade)
        .sort((a, b) => b.acquiredDate.localeCompare(a.acquiredDate)),
    [posters],
  );

  const [excludedIds, setExcludedIds] = useState<Set<string>>(new Set());
  const [shareOpen, setShareOpen] = useState(false);
  const [heading, setHeading] = useState('可交換電影海報');
  const [contactNote, setContactNote] = useState('有興趣請私訊詢問');
  const [cardTheme, setCardTheme] = useState<'dark' | 'light'>(isDark ? 'dark' : 'light');
  const [generating, setGenerating] = useState(false);
  const [generated, setGenerated] = useState<GeneratedShareImage | null>(null);
  const [shareError, setShareError] = useState<string | null>(null);

  useBackHandler(shareOpen, () => {
    if (generating) return;
    if (generated) {
      setGenerated(null);
      return;
    }
    setShareOpen(false);
  });

  const selectedPosters = useMemo(
    () => tradePosters.filter((p) => !excludedIds.has(p.id)),
    [tradePosters, excludedIds],
  );

  const toggleSelect = (id: string) => {
    setExcludedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleGenerate = async () => {
    if (selectedPosters.length === 0) return;
    setGenerating(true);
    setShareError(null);
    try {
      const result = await generateExchangeShareImage(uid, selectedPosters, {
        heading,
        contactNote,
        theme: cardTheme,
      });
      setGenerated(result);
    } catch (err) {
      setShareError(err instanceof Error ? err.message : '圖片產生失敗，請稍後再試。');
    } finally {
      setGenerating(false);
    }
  };

  const handleDownload = () => {
    if (!generated) return;
    const a = document.createElement('a');
    a.href = generated.dataUrl;
    a.download = generated.fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleNativeShare = async () => {
    if (!generated) return;
    const file = new File([generated.blob], generated.fileName, { type: 'image/png' });
    if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({
          files: [file],
          title: heading || '海報交換清單',
        });
      } catch {
        // user canceled share sheet
      }
    } else {
      handleDownload();
    }
  };

  const canNativeShareFiles =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs text-[#5b5b63] dark:text-[#a1a3ad] tabular-nums">
          已標記 {tradePosters.length} 款 · 已勾選 {selectedPosters.length} 款
        </p>
        {tradePosters.length > 0 && (
          <button
            type="button"
            disabled={selectedPosters.length === 0}
            onClick={() => {
              setGenerated(null);
              setShareError(null);
              setCardTheme(isDark ? 'dark' : 'light');
              setShareOpen(true);
            }}
            className="min-h-[40px] px-3.5 inline-flex items-center gap-1.5 rounded-xl bg-[#9a6d14] dark:bg-[#d9a441] text-white dark:text-[#0c0d10] text-xs font-semibold disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <ImageIcon className="w-4 h-4" />
            <span>產生分享圖</span>
          </button>
        )}
      </div>

      {tradePosters.length === 0 ? (
        <div className="py-16 px-4 text-center flex flex-col items-center">
          <ArrowLeftRight className="w-8 h-8 text-[#5b5b63] dark:text-[#a1a3ad] opacity-60" strokeWidth={1.5} />
          <h3 className="mt-4 text-base font-semibold">目前沒有標記可交換的海報</h3>
          <p className="mt-1.5 text-sm text-[#5b5b63] dark:text-[#a1a3ad] max-w-xs leading-relaxed">
            到海報牆打開任一張海報的詳情頁，開啟「標記為可交換」後就會出現在這裡，並可一鍵產生交換清單分享圖。
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {tradePosters.map((poster) => {
            const selected = !excludedIds.has(poster.id);
            const spec = [poster.weekLabel, poster.format, poster.size, poster.version]
              .filter(Boolean)
              .join(' · ');
            return (
              <div
                key={poster.id}
                className="rounded-2xl bg-white dark:bg-[#15171c] border border-black/10 dark:border-white/10 p-3 flex items-center gap-3"
              >
                <button
                  type="button"
                  aria-label={selected ? `取消勾選 ${poster.title}` : `勾選 ${poster.title}`}
                  onClick={() => toggleSelect(poster.id)}
                  className={`min-h-[44px] min-w-[36px] flex items-center justify-center shrink-0`}
                >
                  <span
                    className={`w-5 h-5 rounded-md flex items-center justify-center border transition-colors ${
                      selected
                        ? 'bg-[#9a6d14] dark:bg-[#d9a441] border-[#9a6d14] dark:border-[#d9a441] text-white dark:text-[#0c0d10]'
                        : 'border-black/25 dark:border-white/25'
                    }`}
                  >
                    {selected && <Check className="w-3.5 h-3.5" strokeWidth={2.8} />}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => onSelectPoster(poster)}
                  className="flex items-center gap-3 flex-1 min-w-0 text-left"
                >
                  <div className="w-12 aspect-[2/3] rounded-md overflow-hidden bg-[#e4e1d7] dark:bg-[#0c0d10] shrink-0">
                    <MediaImage
                      uid={uid}
                      mediaId={poster.posterThumbId || poster.posterMediaId}
                      alt={poster.title}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold truncate">{poster.title}</p>
                    {spec && (
                      <p className="mt-0.5 text-xs text-[#5b5b63] dark:text-[#a1a3ad] truncate">
                        {spec}
                      </p>
                    )}
                    {poster.tradeNote && (
                      <p className="mt-0.5 text-xs text-[#9a6d14] dark:text-[#d9a441] truncate">
                        {poster.tradeNote}
                      </p>
                    )}
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => onToggleTrade(poster, false, poster.tradeNote)}
                  className="min-h-[38px] px-2.5 text-[11px] font-medium text-[#5b5b63] dark:text-[#a1a3ad] hover:text-red-600 dark:hover:text-red-400 whitespace-nowrap shrink-0"
                >
                  移除
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Share Image Generator Modal */}
      {shareOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-xs p-0 sm:p-4 animate-fade-in"
          onClick={() => !generating && setShareOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-lg max-h-[90dvh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#15171c] border-t sm:border border-black/10 dark:border-white/10 overflow-hidden animate-slide-up"
          >
            <div className="px-5 py-3.5 border-b border-black/10 dark:border-white/10 flex items-center justify-between shrink-0">
              <h3 className="text-base font-semibold">產生交換清單分享圖</h3>
              <button
                type="button"
                aria-label="關閉"
                onClick={() => setShareOpen(false)}
                className="min-h-[40px] min-w-[40px] -mr-2 flex items-center justify-center rounded-full text-[#5b5b63] dark:text-[#a1a3ad]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              {!generated ? (
                <>
                  <div>
                    <label htmlFor="share-heading" className="block text-xs font-medium text-[#5b5b63] dark:text-[#a1a3ad] mb-1.5">
                      標題文字
                    </label>
                    <input
                      id="share-heading"
                      type="text"
                      maxLength={40}
                      value={heading}
                      onChange={(e) => setHeading(e.target.value)}
                      className="w-full min-h-[44px] rounded-xl bg-[#f6f5f0] dark:bg-[#0c0d10] border border-black/12 dark:border-white/12 px-3.5 text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="share-note" className="block text-xs font-medium text-[#5b5b63] dark:text-[#a1a3ad] mb-1.5">
                      聯絡 / 交換說明（選填）
                    </label>
                    <input
                      id="share-note"
                      type="text"
                      maxLength={80}
                      value={contactNote}
                      onChange={(e) => setContactNote(e.target.value)}
                      placeholder="例如：北捷面交／欲換第2週IMAX"
                      className="w-full min-h-[44px] rounded-xl bg-[#f6f5f0] dark:bg-[#0c0d10] border border-black/12 dark:border-white/12 px-3.5 text-sm"
                    />
                  </div>
                  <div>
                    <span className="block text-xs font-medium text-[#5b5b63] dark:text-[#a1a3ad] mb-1.5">
                      圖片風格
                    </span>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setCardTheme('dark')}
                        className={`min-h-[42px] rounded-xl text-xs font-semibold border transition-colors ${
                          cardTheme === 'dark'
                            ? 'bg-[#0c0d10] text-[#f4f3ef] border-[#d9a441]'
                            : 'bg-black/5 dark:bg-white/5 border-transparent'
                        }`}
                      >
                        深色影廳
                      </button>
                      <button
                        type="button"
                        onClick={() => setCardTheme('light')}
                        className={`min-h-[42px] rounded-xl text-xs font-semibold border transition-colors ${
                          cardTheme === 'light'
                            ? 'bg-[#f6f5f0] text-[#18181b] border-[#9a6d14]'
                            : 'bg-black/5 dark:bg-white/5 border-transparent'
                        }`}
                      >
                        淺色畫冊
                      </button>
                    </div>
                  </div>
                  {shareError && (
                    <p role="alert" className="text-xs text-red-700 dark:text-red-400">
                      {shareError}
                    </p>
                  )}
                  <button
                    type="button"
                    disabled={generating}
                    onClick={handleGenerate}
                    className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#9a6d14] dark:bg-[#d9a441] text-white dark:text-[#0c0d10] text-sm font-semibold"
                  >
                    {generating ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>正在繪製分享圖…</span>
                      </>
                    ) : (
                      <span>產生 {selectedPosters.length} 款海報分享圖</span>
                    )}
                  </button>
                </>
              ) : (
                <div className="space-y-4">
                  <div className="rounded-xl overflow-hidden border border-black/10 dark:border-white/10 bg-[#0c0d10]">
                    <img
                      src={generated.dataUrl}
                      alt="交換清單分享圖預覽"
                      className="w-full h-auto block"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={handleDownload}
                      className="min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-black/6 dark:bg-white/10 text-sm font-medium"
                    >
                      <Download className="w-4 h-4" />
                      <span>下載圖片</span>
                    </button>
                    <button
                      type="button"
                      onClick={canNativeShareFiles ? handleNativeShare : handleDownload}
                      className="min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#9a6d14] dark:bg-[#d9a441] text-white dark:text-[#0c0d10] text-sm font-semibold"
                    >
                      <Share2 className="w-4 h-4" />
                      <span>分享圖片</span>
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => setGenerated(null)}
                    className="w-full min-h-[40px] text-xs font-medium text-[#5b5b63] dark:text-[#a1a3ad] underline underline-offset-4"
                  >
                    返回調整標題或風格
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
