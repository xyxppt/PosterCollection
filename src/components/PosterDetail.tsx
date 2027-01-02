import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowLeftRight,
  CloudUpload,
  Loader2,
  Pencil,
  Trash2,
  X,
  ZoomIn,
} from 'lucide-react';
import { useBackHandler } from '../hooks/useBackHandler';
import { FIELD_LIMITS, formatCurrency, type PosterRecord } from '../types/poster';
import { MediaImage } from './MediaImage';

interface PosterDetailProps {
  uid: string;
  poster: PosterRecord;
  onBack: () => void;
  onEdit: (poster: PosterRecord) => void;
  onDelete: (poster: PosterRecord) => Promise<void>;
  onToggleTrade: (poster: PosterRecord, forTrade: boolean, tradeNote: string) => Promise<void>;
}

interface DetailRow {
  label: string;
  value: string;
  tabular?: boolean;
}

export const PosterDetail: React.FC<PosterDetailProps> = ({
  uid,
  poster,
  onBack,
  onEdit,
  onDelete,
  onToggleTrade,
}) => {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [lightboxMediaId, setLightboxMediaId] = useState<string | null>(null);
  const [lightboxTitle, setLightboxTitle] = useState('');
  const [tradeSaving, setTradeSaving] = useState(false);
  const [tradeNoteDraft, setTradeNoteDraft] = useState(poster.tradeNote ?? '');

  useEffect(() => {
    setTradeNoteDraft(poster.tradeNote ?? '');
  }, [poster.id, poster.tradeNote]);

  useBackHandler(confirmOpen, () => {
    if (!deleting) setConfirmOpen(false);
  });
  useBackHandler(Boolean(lightboxMediaId), () => {
    setLightboxMediaId(null);
  });

  const detailRows: DetailRow[] = [
    { label: '取得日期', value: poster.acquiredDate, tabular: true },
    poster.acquireMethod ? { label: '取得方式', value: poster.acquireMethod } : null,
    poster.cinema ? { label: '影城', value: poster.cinema } : null,
    poster.format ? { label: '場次版本', value: poster.format } : null,
    poster.weekLabel ? { label: '特典週次', value: poster.weekLabel } : null,
    poster.size ? { label: '海報尺寸', value: poster.size } : null,
    poster.version ? { label: '海報版本', value: poster.version } : null,
    { label: '張數', value: `${poster.quantity} 張`, tabular: true },
    poster.cost > 0
      ? { label: '花費', value: formatCurrency(poster.cost), tabular: true }
      : null,
    poster.condition ? { label: '品相', value: poster.condition } : null,
    poster.storageLocation ? { label: '收納位置', value: poster.storageLocation } : null,
    poster.watchedDate ? { label: '觀影日期', value: poster.watchedDate, tabular: true } : null,
    poster.companions ? { label: '同行的人', value: poster.companions } : null,
  ].filter((row): row is DetailRow => Boolean(row));

  const subtitleParts = [
    poster.acquiredDate,
    poster.acquireMethod || null,
    poster.quantity > 1 ? `${poster.quantity} 張` : null,
    poster.forTrade ? '可交換' : null,
  ].filter(Boolean);

  const handleConfirmDelete = async () => {
    setDeleting(true);
    setDeleteError(null);
    try {
      await onDelete(poster);
      setConfirmOpen(false);
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : '刪除失敗，請稍後再試。');
      setDeleting(false);
    }
  };

  const handleToggleTradeClick = async () => {
    setTradeSaving(true);
    try {
      await onToggleTrade(poster, !poster.forTrade, tradeNoteDraft);
    } finally {
      setTradeSaving(false);
    }
  };

  const handleSaveTradeNote = async () => {
    setTradeSaving(true);
    try {
      await onToggleTrade(poster, true, tradeNoteDraft);
    } finally {
      setTradeSaving(false);
    }
  };

  return (
    <div className="min-h-dvh bg-[#f6f5f0] dark:bg-[#0c0d10] text-[#18181b] dark:text-[#f4f3ef] pb-24 md:pb-12 animate-fade-in">
      <header className="sticky top-0 z-30 min-h-12 sm:min-h-14 pt-safe px-2 sm:px-6 flex items-center justify-between gap-2 bg-[#f6f5f0]/90 dark:bg-[#0c0d10]/90 backdrop-blur-md border-b border-black/10 dark:border-white/10">
        <button
          type="button"
          onClick={onBack}
          aria-label="返回"
          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/5 shrink-0"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>

        <h2 className="text-sm sm:text-base font-semibold truncate flex-1 text-center">
          {poster.title}
        </h2>

        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={() => onEdit(poster)}
            aria-label="編輯海報紀錄"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/5"
          >
            <Pencil className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              setDeleteError(null);
              setConfirmOpen(true);
            }}
            aria-label="刪除海報紀錄"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full text-red-700 dark:text-red-400 hover:bg-red-500/10"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 pt-4 sm:pt-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-start">
          {/* Large Poster Stage */}
          <div className="lg:col-span-6">
            <button
              type="button"
              onClick={() => {
                setLightboxMediaId(poster.posterMediaId);
                setLightboxTitle(poster.title);
              }}
              aria-label="點擊放大查看海報"
              className="group relative w-full rounded-2xl overflow-hidden bg-[#eae7de] dark:bg-[#15171c] border border-black/10 dark:border-white/10 flex items-center justify-center min-h-[320px] max-h-[68dvh]"
            >
              <MediaImage
                uid={uid}
                mediaId={poster.posterMediaId}
                alt={poster.title}
                fallbackLabel={poster.title}
                className="w-full h-full max-h-[68dvh] object-contain"
              />
              <span className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-lg bg-black/65 backdrop-blur-xs px-2.5 py-1.5 text-xs font-medium text-white opacity-90 group-hover:opacity-100 transition-opacity">
                <ZoomIn className="w-3.5 h-3.5" />
                <span>放大</span>
              </span>
            </button>

            {poster.hasPendingWrites && (
              <p className="mt-2.5 flex items-center gap-1.5 text-xs text-[#9a6d14] dark:text-[#d9a441]">
                <CloudUpload className="w-3.5 h-3.5 shrink-0" />
                <span>已儲存在本機，等待連線後自動同步到雲端</span>
              </p>
            )}
          </div>

          {/* All Details Column */}
          <div className="lg:col-span-6">
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-balance">
                {poster.title}
              </h1>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-xs sm:text-sm text-[#5b5b63] dark:text-[#a1a3ad] tabular-nums">
                {subtitleParts.map((part, idx) => (
                  <React.Fragment key={`${part}-${idx}`}>
                    {idx > 0 && <span aria-hidden="true">·</span>}
                    <span className={part === '可交換' ? 'text-[#9a6d14] dark:text-[#d9a441] font-semibold' : ''}>
                      {part}
                    </span>
                  </React.Fragment>
                ))}
              </div>
            </div>

            {/* Quick Trade Toggle */}
            <div className="mt-5 rounded-2xl bg-white dark:bg-[#15171c] border border-black/10 dark:border-white/10 p-4 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-sm font-medium">
                  <ArrowLeftRight className="w-4 h-4 text-[#9a6d14] dark:text-[#d9a441]" />
                  <span>交換清單</span>
                </div>
                <button
                  type="button"
                  disabled={tradeSaving}
                  onClick={handleToggleTradeClick}
                  className={`min-h-[38px] px-3.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    poster.forTrade
                      ? 'bg-[#9a6d14] dark:bg-[#d9a441] text-white dark:text-[#0c0d10]'
                      : 'bg-black/6 dark:bg-white/10 text-[#18181b] dark:text-[#f4f3ef]'
                  }`}
                >
                  {poster.forTrade ? '已標記可交換' : '標記為可交換'}
                </button>
              </div>
              {poster.forTrade && (
                <div className="flex gap-2">
                  <input
                    type="text"
                    maxLength={FIELD_LIMITS.tradeNote}
                    value={tradeNoteDraft}
                    onChange={(e) => setTradeNoteDraft(e.target.value)}
                    placeholder="交換備註（例如：想換第2週 IMAX）"
                    className="flex-1 min-h-[40px] rounded-lg bg-[#f6f5f0] dark:bg-[#0c0d10] border border-black/12 dark:border-white/12 px-3 text-xs"
                  />
                  <button
                    type="button"
                    disabled={tradeSaving || tradeNoteDraft.trim() === (poster.tradeNote ?? '').trim()}
                    onClick={handleSaveTradeNote}
                    className="min-h-[40px] px-3 rounded-lg bg-black/8 dark:bg-white/12 text-xs font-semibold disabled:opacity-40 whitespace-nowrap shrink-0"
                  >
                    儲存
                  </button>
                </div>
              )}
            </div>

            {/* Structured metadata table with quiet hairlines */}
            <dl className="mt-5 border-t border-black/10 dark:border-white/10 divide-y divide-black/10 dark:divide-white/10">
              {detailRows.map((row) => (
                <div
                  key={row.label}
                  className="py-3 flex items-baseline justify-between gap-4 text-sm"
                >
                  <dt className="text-[#5b5b63] dark:text-[#a1a3ad] shrink-0">
                    {row.label}
                  </dt>
                  <dd
                    className={`text-right font-medium break-words ${
                      row.tabular ? 'tabular-nums' : ''
                    }`}
                  >
                    {row.value}
                  </dd>
                </div>
              ))}
            </dl>

            {/* Notes */}
            {poster.notes && (
              <section className="mt-6 pt-5 border-t border-black/10 dark:border-white/10">
                <h3 className="text-xs font-semibold text-[#5b5b63] dark:text-[#a1a3ad]">
                  心得與備註
                </h3>
                <p className="mt-2 text-sm leading-relaxed whitespace-pre-wrap break-words">
                  {poster.notes}
                </p>
              </section>
            )}

            {/* Ticket Photo */}
            {poster.ticketMediaId && (
              <section className="mt-6 pt-5 border-t border-black/10 dark:border-white/10">
                <h3 className="text-xs font-semibold text-[#5b5b63] dark:text-[#a1a3ad] mb-3">
                  票根照片
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    setLightboxMediaId(poster.ticketMediaId);
                    setLightboxTitle(`${poster.title} — 票根`);
                  }}
                  className="relative w-full max-w-sm rounded-xl overflow-hidden bg-[#eae7de] dark:bg-[#15171c] border border-black/10 dark:border-white/10 aspect-[16/10]"
                >
                  <MediaImage
                    uid={uid}
                    mediaId={poster.ticketMediaId}
                    alt={`${poster.title} 票根照片`}
                    className="w-full h-full object-contain"
                  />
                </button>
              </section>
            )}

            {/* Primary Edit Action */}
            <div className="mt-8 flex items-center gap-3">
              <button
                type="button"
                onClick={() => onEdit(poster)}
                className="flex-1 min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#9a6d14] dark:bg-[#d9a441] text-white dark:text-[#0c0d10] text-sm font-semibold active:scale-[0.98] transition-transform"
              >
                <Pencil className="w-4 h-4" />
                <span>編輯紀錄</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setDeleteError(null);
                  setConfirmOpen(true);
                }}
                className="min-h-[46px] px-5 inline-flex items-center justify-center gap-2 rounded-xl border border-red-600/30 dark:border-red-400/30 text-red-700 dark:text-red-400 text-sm font-medium hover:bg-red-500/10 transition-colors shrink-0"
              >
                <Trash2 className="w-4 h-4" />
                <span>刪除</span>
              </button>
            </div>
          </div>
        </div>
      </main>

      {/* Delete Confirmation Modal */}
      {confirmOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-xs p-0 sm:p-4 animate-fade-in"
          onClick={() => !deleting && setConfirmOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-dialog-title"
            className="w-full sm:max-w-sm rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#15171c] p-6 pb-safe border-t sm:border border-black/10 dark:border-white/10 animate-slide-up"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 id="delete-dialog-title" className="text-lg font-semibold">
              確定要刪除這筆收藏嗎？
            </h3>
            <p className="mt-2 text-sm text-[#5b5b63] dark:text-[#a1a3ad] leading-relaxed">
              「{poster.title}」的紀錄與已儲存的海報、票根照片將會一併移除，無法復原。
            </p>

            {deleteError && (
              <p role="alert" className="mt-3 text-xs text-red-700 dark:text-red-400">
                {deleteError}
              </p>
            )}

            <div className="mt-6 flex items-center gap-3">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setConfirmOpen(false)}
                className="flex-1 min-h-[44px] rounded-xl bg-black/5 dark:bg-white/10 text-sm font-medium disabled:opacity-50"
              >
                取消
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-red-600 text-white text-sm font-semibold disabled:opacity-60 active:scale-[0.98] transition-transform"
              >
                {deleting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>刪除中…</span>
                  </>
                ) : (
                  <span>確認刪除</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Fullscreen Image Lightbox */}
      {lightboxMediaId && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex flex-col bg-black/95 text-white animate-fade-in"
          onClick={() => setLightboxMediaId(null)}
        >
          <div className="flex items-center justify-between px-4 min-h-14 pt-safe shrink-0">
            <span className="text-sm font-medium truncate pr-4">{lightboxTitle}</span>
            <button
              type="button"
              onClick={() => setLightboxMediaId(null)}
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
            <MediaImage
              uid={uid}
              mediaId={lightboxMediaId}
              alt={lightboxTitle}
              className="max-w-full max-h-full object-contain rounded"
            />
          </div>
        </div>
      )}
    </div>
  );
};
