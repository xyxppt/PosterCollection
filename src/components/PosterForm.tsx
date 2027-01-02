import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  ImagePlus,
  Loader2,
  Minus,
  Plus,
  Ticket,
  Trash2,
  X,
} from 'lucide-react';
import {
  compressPosterFile,
  compressTicketFile,
  formatByteSize,
} from '../lib/imageCompression';
import {
  ACQUIRE_METHODS,
  type AcquireMethod,
  COMMON_FORMATS,
  COMMON_SIZES,
  type CompressedImage,
  FIELD_LIMITS,
  getTodayLocalDate,
  normalizeMovieTitle,
  POSTER_CONDITIONS,
  type PosterCondition,
  type PosterFormInput,
  type PosterRecord,
  type WishlistItem,
} from '../types/poster';
import { useBackHandler } from '../hooks/useBackHandler';
import { DiscardConfirmModal } from './DiscardConfirmModal';
import { MediaImage } from './MediaImage';

interface PosterFormProps {
  uid: string;
  mode: 'create' | 'edit';
  initialPoster?: PosterRecord | null;
  prefillFromWish?: WishlistItem | null;
  existingPosters: PosterRecord[];
  onCancel: () => void;
  onSaveCreate: (
    input: PosterFormInput,
    posterImage: CompressedImage,
    thumbImage: CompressedImage,
    ticketImage: CompressedImage | null,
    convertFromWishId?: string | null,
  ) => Promise<void>;
  onSaveEdit: (
    existing: PosterRecord,
    input: PosterFormInput,
    newPosterImages: { poster: CompressedImage; thumb: CompressedImage } | null,
    newTicketImage: CompressedImage | null,
    removeTicket: boolean,
  ) => Promise<void>;
}

const WEEK_PRESETS = ['第1週', '第2週', '第3週', '第4週'];

export const PosterForm: React.FC<PosterFormProps> = ({
  uid,
  mode,
  initialPoster,
  prefillFromWish,
  existingPosters,
  onCancel,
  onSaveCreate,
  onSaveEdit,
}) => {
  const [title, setTitle] = useState(
    initialPoster?.title ?? prefillFromWish?.title ?? '',
  );
  const [acquiredDate, setAcquiredDate] = useState(
    initialPoster?.acquiredDate || prefillFromWish?.bonusStartDate || getTodayLocalDate(),
  );
  const [acquireMethod, setAcquireMethod] = useState<AcquireMethod>(
    initialPoster?.acquireMethod ?? '特典',
  );
  const [cinema, setCinema] = useState(
    initialPoster?.cinema ?? prefillFromWish?.cinema ?? '',
  );
  const [format, setFormat] = useState(initialPoster?.format ?? '');
  const [weekLabel, setWeekLabel] = useState(initialPoster?.weekLabel ?? '');
  const [size, setSize] = useState(initialPoster?.size ?? '');
  const [version, setVersion] = useState(initialPoster?.version ?? '');
  const [quantity, setQuantity] = useState<number>(initialPoster?.quantity ?? 1);
  const [cost, setCost] = useState<string>(
    initialPoster && initialPoster.cost > 0 ? String(initialPoster.cost) : '',
  );
  const [condition, setCondition] = useState<PosterCondition>(
    initialPoster?.condition ?? '',
  );
  const [storageLocation, setStorageLocation] = useState(
    initialPoster?.storageLocation ?? '',
  );
  const [watchedDate, setWatchedDate] = useState(initialPoster?.watchedDate ?? '');
  const [companions, setCompanions] = useState(initialPoster?.companions ?? '');
  const [notes, setNotes] = useState(
    initialPoster?.notes ?? prefillFromWish?.notes ?? '',
  );
  const [forTrade, setForTrade] = useState<boolean>(Boolean(initialPoster?.forTrade));
  const [tradeNote, setTradeNote] = useState<string>(initialPoster?.tradeNote ?? '');

  // Image states
  const [newPosterImages, setNewPosterImages] = useState<{
    poster: CompressedImage;
    thumb: CompressedImage;
  } | null>(null);
  const [newTicketImage, setNewTicketImage] = useState<CompressedImage | null>(null);
  const [removeExistingTicket, setRemoveExistingTicket] = useState(false);

  const [compressingPoster, setCompressingPoster] = useState(false);
  const [compressingTicket, setCompressingTicket] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [discardConfirmOpen, setDiscardConfirmOpen] = useState(false);

  const initialSnapshotRef = useRef({
    title: initialPoster?.title ?? prefillFromWish?.title ?? '',
    acquiredDate:
      initialPoster?.acquiredDate || prefillFromWish?.bonusStartDate || getTodayLocalDate(),
    acquireMethod: initialPoster?.acquireMethod ?? '特典',
    cinema: initialPoster?.cinema ?? prefillFromWish?.cinema ?? '',
    format: initialPoster?.format ?? '',
    weekLabel: initialPoster?.weekLabel ?? '',
    size: initialPoster?.size ?? '',
    version: initialPoster?.version ?? '',
    quantity: initialPoster?.quantity ?? 1,
    cost: initialPoster && initialPoster.cost > 0 ? String(initialPoster.cost) : '',
    condition: initialPoster?.condition ?? '',
    storageLocation: initialPoster?.storageLocation ?? '',
    watchedDate: initialPoster?.watchedDate ?? '',
    companions: initialPoster?.companions ?? '',
    notes: initialPoster?.notes ?? prefillFromWish?.notes ?? '',
    forTrade: Boolean(initialPoster?.forTrade),
    tradeNote: initialPoster?.tradeNote ?? '',
  });

  const isDirty = useMemo(() => {
    const s = initialSnapshotRef.current;
    return (
      Boolean(newPosterImages) ||
      Boolean(newTicketImage) ||
      removeExistingTicket ||
      title !== s.title ||
      acquiredDate !== s.acquiredDate ||
      acquireMethod !== s.acquireMethod ||
      cinema !== s.cinema ||
      format !== s.format ||
      weekLabel !== s.weekLabel ||
      size !== s.size ||
      version !== s.version ||
      quantity !== s.quantity ||
      cost !== s.cost ||
      condition !== s.condition ||
      storageLocation !== s.storageLocation ||
      watchedDate !== s.watchedDate ||
      companions !== s.companions ||
      notes !== s.notes ||
      forTrade !== s.forTrade ||
      tradeNote !== s.tradeNote
    );
  }, [
    newPosterImages,
    newTicketImage,
    removeExistingTicket,
    title,
    acquiredDate,
    acquireMethod,
    cinema,
    format,
    weekLabel,
    size,
    version,
    quantity,
    cost,
    condition,
    storageLocation,
    watchedDate,
    companions,
    notes,
    forTrade,
    tradeNote,
  ]);

  const requestClose = () => {
    if (submitting) return;
    if (isDirty) {
      setDiscardConfirmOpen(true);
    } else {
      onCancel();
    }
  };

  useBackHandler(isDirty && !submitting, () => {
    setDiscardConfirmOpen(true);
  });

  const posterCameraRef = useRef<HTMLInputElement>(null);
  const posterGalleryRef = useRef<HTMLInputElement>(null);
  const ticketCameraRef = useRef<HTMLInputElement>(null);
  const ticketGalleryRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, []);

  // Duplicate movie title reminder showing already owned versions
  const sameMovieMatches = useMemo(() => {
    const norm = normalizeMovieTitle(title);
    if (!norm) return [];
    return existingPosters.filter(
      (p) => p.titleNormalized === norm && p.id !== initialPoster?.id,
    );
  }, [title, existingPosters, initialPoster?.id]);

  // Autocomplete suggestions from existing records
  const cinemaSuggestions = useMemo(
    () =>
      Array.from(
        new Set(existingPosters.map((p) => p.cinema.trim()).filter(Boolean)),
      ).sort(),
    [existingPosters],
  );
  const locationSuggestions = useMemo(
    () =>
      Array.from(
        new Set(existingPosters.map((p) => p.storageLocation.trim()).filter(Boolean)),
      ).sort(),
    [existingPosters],
  );

  const handlePosterFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    setCompressingPoster(true);
    try {
      const compressed = await compressPosterFile(file);
      setNewPosterImages(compressed);
    } catch (err) {
      setError(err instanceof Error ? err.message : '海報照片處理失敗，請再試一次。');
    } finally {
      setCompressingPoster(false);
    }
  };

  const handleTicketFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    setCompressingTicket(true);
    try {
      const compressed = await compressTicketFile(file);
      setNewTicketImage(compressed);
      setRemoveExistingTicket(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : '票根照片處理失敗，請再試一次。');
    } finally {
      setCompressingTicket(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setError('請填寫片名。');
      return;
    }
    if (!acquiredDate) {
      setError('請選擇取得日期。');
      return;
    }
    if (mode === 'create' && !newPosterImages) {
      setError('請先拍攝或選擇一張海報照片。');
      return;
    }

    const input: PosterFormInput = {
      title: trimmedTitle,
      acquiredDate,
      acquireMethod,
      cinema,
      format,
      weekLabel,
      size,
      version,
      quantity,
      cost: cost.trim() === '' ? 0 : Number(cost),
      condition,
      storageLocation,
      watchedDate,
      companions,
      notes,
      forTrade,
      tradeNote,
    };

    setSubmitting(true);
    try {
      if (mode === 'create' && newPosterImages) {
        await onSaveCreate(
          input,
          newPosterImages.poster,
          newPosterImages.thumb,
          newTicketImage,
          prefillFromWish?.id ?? null,
        );
      } else if (mode === 'edit' && initialPoster) {
        await onSaveEdit(
          initialPoster,
          input,
          newPosterImages,
          newTicketImage,
          removeExistingTicket,
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '儲存失敗，請稍後再試。');
      setSubmitting(false);
    }
  };

  const hasExistingPoster = mode === 'edit' && Boolean(initialPoster?.posterMediaId);
  const showTicketPreview =
    Boolean(newTicketImage) || (Boolean(initialPoster?.ticketMediaId) && !removeExistingTicket);

  const inputClass =
    'w-full min-h-[44px] rounded-xl bg-white dark:bg-[#15171c] border border-black/12 dark:border-white/12 px-3.5 text-sm text-[#18181b] dark:text-[#f4f3ef] placeholder:text-[#86868f] dark:placeholder:text-[#6f727d] focus:outline-none focus:ring-2 focus:ring-[#9a6d14]/45 dark:focus:ring-[#d9a441]/45 focus:border-[#9a6d14] dark:focus:border-[#d9a441]';

  const labelClass = 'block text-xs font-medium text-[#5b5b63] dark:text-[#a1a3ad] mb-1.5';

  return (
    <div className="min-h-dvh bg-[#f6f5f0] dark:bg-[#0c0d10] text-[#18181b] dark:text-[#f4f3ef] animate-fade-in">
      {/* Hidden file inputs */}
      <input
        ref={posterCameraRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={handlePosterFile}
      />
      <input
        ref={posterGalleryRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handlePosterFile}
      />
      <input
        ref={ticketCameraRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={handleTicketFile}
      />
      <input
        ref={ticketGalleryRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleTicketFile}
      />

      {/* Sticky Header */}
      <header className="sticky top-0 z-30 min-h-12 sm:min-h-14 pt-safe px-2 sm:px-6 flex items-center justify-between gap-2 bg-[#f6f5f0]/90 dark:bg-[#0c0d10]/90 backdrop-blur-md border-b border-black/10 dark:border-white/10">
        <button
          type="button"
          onClick={requestClose}
          disabled={submitting}
          className="min-h-[44px] px-3 text-sm text-[#5b5b63] dark:text-[#a1a3ad] hover:text-[#18181b] dark:hover:text-[#f4f3ef] whitespace-nowrap shrink-0"
        >
          取消
        </button>

        <h1 className="text-sm sm:text-base font-semibold whitespace-nowrap">
          {mode === 'create' ? '新增海報' : '編輯海報'}
        </h1>

        <button
          type="submit"
          form="poster-form"
          disabled={submitting || compressingPoster || compressingTicket}
          className="min-h-[40px] px-3.5 rounded-lg bg-[#9a6d14] dark:bg-[#d9a441] text-white dark:text-[#0c0d10] text-sm font-semibold disabled:opacity-50 whitespace-nowrap shrink-0"
        >
          {submitting ? '儲存中…' : '儲存'}
        </button>
      </header>

      <form
        id="poster-form"
        onSubmit={handleSubmit}
        className="max-w-3xl mx-auto px-4 sm:px-6 pt-5 pb-28 space-y-7"
      >
        {error && (
          <div
            role="alert"
            className="rounded-xl bg-red-500/10 border border-red-600/25 dark:border-red-400/25 px-4 py-3 text-sm text-red-700 dark:text-red-300"
          >
            {error}
          </div>
        )}

        {/* Section 1: Required fields */}
        <section className="space-y-5">
          <div className="flex items-baseline justify-between">
            <h2 className="text-sm font-semibold">基本資料</h2>
            <span className="text-xs text-[#5b5b63] dark:text-[#a1a3ad]">必填</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-5 items-start">
            {/* Poster Photo Picker */}
            <div className="sm:col-span-5 space-y-2.5">
              <div className="relative w-full max-w-[260px] mx-auto sm:mx-0 aspect-[2/3] rounded-2xl overflow-hidden bg-[#eae7de] dark:bg-[#15171c] border border-dashed border-black/20 dark:border-white/20 flex items-center justify-center">
                {compressingPoster ? (
                  <div className="flex flex-col items-center gap-2 text-xs text-[#5b5b63] dark:text-[#a1a3ad]">
                    <Loader2 className="w-6 h-6 animate-spin text-[#9a6d14] dark:text-[#d9a441]" />
                    <span>壓縮處理中…</span>
                  </div>
                ) : newPosterImages ? (
                  <img
                    src={newPosterImages.poster.dataUrl}
                    alt="海報預覽"
                    className="w-full h-full object-cover"
                  />
                ) : hasExistingPoster && initialPoster ? (
                  <MediaImage
                    uid={uid}
                    mediaId={initialPoster.posterMediaId}
                    alt={initialPoster.title}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="flex flex-col items-center gap-2 px-4 text-center text-[#5b5b63] dark:text-[#a1a3ad]">
                    <ImagePlus className="w-8 h-8 opacity-60" strokeWidth={1.5} />
                    <span className="text-xs">請拍攝或選擇海報照片</span>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2 max-w-[260px] mx-auto sm:mx-0">
                <button
                  type="button"
                  disabled={compressingPoster}
                  onClick={() => posterCameraRef.current?.click()}
                  className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-white dark:bg-[#15171c] border border-black/12 dark:border-white/12 text-xs font-medium active:scale-[0.98] transition-transform"
                >
                  <Camera className="w-4 h-4" />
                  <span>拍照</span>
                </button>
                <button
                  type="button"
                  disabled={compressingPoster}
                  onClick={() => posterGalleryRef.current?.click()}
                  className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-white dark:bg-[#15171c] border border-black/12 dark:border-white/12 text-xs font-medium active:scale-[0.98] transition-transform"
                >
                  <ImagePlus className="w-4 h-4" />
                  <span>相簿</span>
                </button>
              </div>

              {newPosterImages && (
                <p className="text-[11px] text-[#5b5b63] dark:text-[#a1a3ad] text-center sm:text-left tabular-nums">
                  已自動壓縮：{formatByteSize(newPosterImages.poster.sizeBytes)} ·{' '}
                  {newPosterImages.poster.width}×{newPosterImages.poster.height}
                </p>
              )}
            </div>

            {/* Required Text Inputs */}
            <div className="sm:col-span-7 space-y-4">
              <div>
                <label htmlFor="poster-title" className={labelClass}>
                  片名 *
                </label>
                <input
                  id="poster-title"
                  type="text"
                  required
                  maxLength={FIELD_LIMITS.title}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="例如：沙丘：第二部"
                  className={inputClass}
                />

                {sameMovieMatches.length > 0 && (
                  <div className="mt-2.5 rounded-xl bg-[#9a6d14]/10 dark:bg-[#d9a441]/12 border border-[#9a6d14]/25 dark:border-[#d9a441]/25 px-3.5 py-2.5 text-xs leading-relaxed">
                    <p className="font-semibold text-[#7d560c] dark:text-[#e8ba5f]">
                      你已收藏這部電影的 {sameMovieMatches.length} 個版本：
                    </p>
                    <ul className="mt-1 space-y-0.5 text-[#5b5b63] dark:text-[#d4d2c9]">
                      {sameMovieMatches.slice(0, 5).map((m) => (
                        <li key={m.id} className="truncate">
                          {[m.weekLabel, m.format, m.version, m.size, m.acquiredDate]
                            .filter(Boolean)
                            .join(' · ')}
                        </li>
                      ))}
                      {sameMovieMatches.length > 5 && (
                        <li>…以及其他 {sameMovieMatches.length - 5} 筆</li>
                      )}
                    </ul>
                  </div>
                )}
              </div>

              <div>
                <label htmlFor="poster-acquired-date" className={labelClass}>
                  取得日期 *
                </label>
                <input
                  id="poster-acquired-date"
                  type="date"
                  required
                  value={acquiredDate}
                  onChange={(e) => setAcquiredDate(e.target.value)}
                  className={`${inputClass} tabular-nums`}
                />
              </div>

              <div>
                <span className={labelClass}>取得方式</span>
                <div className="flex flex-wrap gap-1.5">
                  {ACQUIRE_METHODS.map((method) => {
                    const active = acquireMethod === method;
                    return (
                      <button
                        key={method}
                        type="button"
                        onClick={() => setAcquireMethod(active ? '' : method)}
                        className={`min-h-[40px] px-3.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                          active
                            ? 'bg-[#9a6d14] dark:bg-[#d9a441] text-white dark:text-[#0c0d10]'
                            : 'bg-white dark:bg-[#15171c] border border-black/12 dark:border-white/12 text-[#18181b] dark:text-[#f4f3ef]'
                        }`}
                      >
                        {method}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Section 2: Optional Details */}
        <section className="pt-6 border-t border-black/10 dark:border-white/10 space-y-5">
          <div className="flex items-baseline justify-between">
            <h2 className="text-sm font-semibold">詳細紀錄</h2>
            <span className="text-xs text-[#5b5b63] dark:text-[#a1a3ad]">選填</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Cinema */}
            <div>
              <label htmlFor="poster-cinema" className={labelClass}>
                影城
              </label>
              <input
                id="poster-cinema"
                type="text"
                list="cinema-suggestions"
                maxLength={FIELD_LIMITS.cinema}
                value={cinema}
                onChange={(e) => setCinema(e.target.value)}
                placeholder="例如：信義威秀、美麗華"
                className={inputClass}
              />
              {cinemaSuggestions.length > 0 && (
                <datalist id="cinema-suggestions">
                  {cinemaSuggestions.map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              )}
            </div>

            {/* Week label */}
            <div>
              <label htmlFor="poster-week" className={labelClass}>
                第幾週特典
              </label>
              <input
                id="poster-week"
                type="text"
                maxLength={FIELD_LIMITS.weekLabel}
                value={weekLabel}
                onChange={(e) => setWeekLabel(e.target.value)}
                placeholder="例如：第1週、首週、加碼場"
                className={inputClass}
              />
              <div className="mt-1.5 flex gap-1.5 overflow-x-auto no-scrollbar">
                {WEEK_PRESETS.map((w) => (
                  <button
                    key={w}
                    type="button"
                    onClick={() => setWeekLabel(weekLabel === w ? '' : w)}
                    className="min-h-[32px] px-2.5 rounded-md text-[11px] bg-black/5 dark:bg-white/8 text-[#5b5b63] dark:text-[#a1a3ad] whitespace-nowrap shrink-0"
                  >
                    {w}
                  </button>
                ))}
              </div>
            </div>

            {/* Screening format */}
            <div className="sm:col-span-2">
              <label htmlFor="poster-format" className={labelClass}>
                場次版本
              </label>
              <input
                id="poster-format"
                type="text"
                maxLength={FIELD_LIMITS.format}
                value={format}
                onChange={(e) => setFormat(e.target.value)}
                placeholder="例如：IMAX、Dolby Cinema、4DX"
                className={inputClass}
              />
              <div className="mt-1.5 flex gap-1.5 overflow-x-auto no-scrollbar">
                {COMMON_FORMATS.map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setFormat(format === f ? '' : f)}
                    className={`min-h-[32px] px-2.5 rounded-md text-[11px] whitespace-nowrap shrink-0 transition-colors ${
                      format === f
                        ? 'bg-[#9a6d14]/20 dark:bg-[#d9a441]/25 text-[#7d560c] dark:text-[#f0c774]'
                        : 'bg-black/5 dark:bg-white/8 text-[#5b5b63] dark:text-[#a1a3ad]'
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>

            {/* Poster size */}
            <div>
              <label htmlFor="poster-size" className={labelClass}>
                海報尺寸
              </label>
              <input
                id="poster-size"
                type="text"
                maxLength={FIELD_LIMITS.size}
                value={size}
                onChange={(e) => setSize(e.target.value)}
                placeholder="例如：A3、B2"
                className={inputClass}
              />
              <div className="mt-1.5 flex gap-1.5 overflow-x-auto no-scrollbar">
                {COMMON_SIZES.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setSize(size === s ? '' : s)}
                    className={`min-h-[32px] px-2.5 rounded-md text-[11px] whitespace-nowrap shrink-0 transition-colors ${
                      size === s
                        ? 'bg-[#9a6d14]/20 dark:bg-[#d9a441]/25 text-[#7d560c] dark:text-[#f0c774]'
                        : 'bg-black/5 dark:bg-white/8 text-[#5b5b63] dark:text-[#a1a3ad]'
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>

            {/* Poster version */}
            <div>
              <label htmlFor="poster-version" className={labelClass}>
                海報版本 / 工藝
              </label>
              <input
                id="poster-version"
                type="text"
                maxLength={FIELD_LIMITS.version}
                value={version}
                onChange={(e) => setVersion(e.target.value)}
                placeholder="例如：燙金、局部上光、閃亮版"
                className={inputClass}
              />
            </div>

            {/* Quantity */}
            <div>
              <label htmlFor="poster-qty" className={labelClass}>
                張數
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  aria-label="減少張數"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-white dark:bg-[#15171c] border border-black/12 dark:border-white/12 shrink-0"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <input
                  id="poster-qty"
                  type="number"
                  min={FIELD_LIMITS.quantityMin}
                  max={FIELD_LIMITS.quantityMax}
                  inputMode="numeric"
                  value={quantity}
                  onChange={(e) =>
                    setQuantity(Math.max(1, Math.min(999, Number(e.target.value) || 1)))
                  }
                  className={`${inputClass} text-center tabular-nums`}
                />
                <button
                  type="button"
                  aria-label="增加張數"
                  onClick={() => setQuantity((q) => Math.min(999, q + 1))}
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-white dark:bg-[#15171c] border border-black/12 dark:border-white/12 shrink-0"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Cost */}
            <div>
              <label htmlFor="poster-cost" className={labelClass}>
                花費（NT$）
              </label>
              <input
                id="poster-cost"
                type="number"
                min={0}
                max={FIELD_LIMITS.costMax}
                step="1"
                inputMode="decimal"
                value={cost}
                onChange={(e) => setCost(e.target.value)}
                placeholder="0"
                className={`${inputClass} tabular-nums`}
              />
            </div>

            {/* Condition */}
            <div className="sm:col-span-2">
              <span className={labelClass}>品相</span>
              <div className="flex flex-wrap gap-1.5">
                {POSTER_CONDITIONS.map((cond) => {
                  const active = condition === cond;
                  return (
                    <button
                      key={cond}
                      type="button"
                      onClick={() => setCondition(active ? '' : cond)}
                      className={`min-h-[40px] px-3.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-[#9a6d14] dark:bg-[#d9a441] text-white dark:text-[#0c0d10]'
                          : 'bg-white dark:bg-[#15171c] border border-black/12 dark:border-white/12 text-[#18181b] dark:text-[#f4f3ef]'
                      }`}
                    >
                      {cond}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Storage location */}
            <div>
              <label htmlFor="poster-storage" className={labelClass}>
                收納位置
              </label>
              <input
                id="poster-storage"
                type="text"
                list="location-suggestions"
                maxLength={FIELD_LIMITS.storageLocation}
                value={storageLocation}
                onChange={(e) => setStorageLocation(e.target.value)}
                placeholder="例如：A3 資料夾 #1、B2 海報筒"
                className={inputClass}
              />
              {locationSuggestions.length > 0 && (
                <datalist id="location-suggestions">
                  {locationSuggestions.map((l) => (
                    <option key={l} value={l} />
                  ))}
                </datalist>
              )}
            </div>

            {/* Watched date */}
            <div>
              <label htmlFor="poster-watched" className={labelClass}>
                觀影日期
              </label>
              <input
                id="poster-watched"
                type="date"
                value={watchedDate}
                onChange={(e) => setWatchedDate(e.target.value)}
                className={`${inputClass} tabular-nums`}
              />
            </div>

            {/* Companions */}
            <div className="sm:col-span-2">
              <label htmlFor="poster-companions" className={labelClass}>
                同行的人
              </label>
              <input
                id="poster-companions"
                type="text"
                maxLength={FIELD_LIMITS.companions}
                value={companions}
                onChange={(e) => setCompanions(e.target.value)}
                placeholder="例如：自己、小明"
                className={inputClass}
              />
            </div>

            {/* Notes */}
            <div className="sm:col-span-2">
              <div className="flex items-baseline justify-between mb-1.5">
                <label htmlFor="poster-notes" className="text-xs font-medium text-[#5b5b63] dark:text-[#a1a3ad]">
                  心得
                </label>
                <span className="text-[11px] text-[#5b5b63] dark:text-[#a1a3ad] tabular-nums">
                  {notes.length} / {FIELD_LIMITS.notes}
                </span>
              </div>
              <textarea
                id="poster-notes"
                rows={4}
                maxLength={FIELD_LIMITS.notes}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="記錄觀影心情、海報實體質感或排隊趣事…"
                className={`${inputClass} py-3 resize-y min-h-[104px]`}
              />
            </div>

            {/* Exchange Toggle */}
            <div className="sm:col-span-2 pt-3 border-t border-black/10 dark:border-white/10 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-medium text-[#18181b] dark:text-[#f4f3ef]">
                    標記為可交換
                  </p>
                  <p className="text-[11px] text-[#5b5b63] dark:text-[#a1a3ad] mt-0.5">
                    會自動出現在交換清單中，方便產生分享圖片
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setForTrade((v) => !v)}
                  className={`min-h-[38px] px-3.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    forTrade
                      ? 'bg-[#9a6d14] dark:bg-[#d9a441] text-white dark:text-[#0c0d10]'
                      : 'bg-black/6 dark:bg-white/10 text-[#18181b] dark:text-[#f4f3ef]'
                  }`}
                >
                  {forTrade ? '可交換' : '未標記'}
                </button>
              </div>
              {forTrade && (
                <input
                  type="text"
                  maxLength={FIELD_LIMITS.tradeNote}
                  value={tradeNote}
                  onChange={(e) => setTradeNote(e.target.value)}
                  placeholder="交換備註（例如：想換第2週 IMAX／北捷面交）"
                  className={inputClass}
                />
              )}
            </div>

            {/* Ticket Photo */}
            <div className="sm:col-span-2">
              <span className={labelClass}>票根照片</span>
              {showTicketPreview ? (
                <div className="relative w-full max-w-sm rounded-xl overflow-hidden bg-[#eae7de] dark:bg-[#15171c] border border-black/12 dark:border-white/12 aspect-[16/10]">
                  {newTicketImage ? (
                    <img
                      src={newTicketImage.dataUrl}
                      alt="票根預覽"
                      className="w-full h-full object-contain"
                    />
                  ) : initialPoster?.ticketMediaId ? (
                    <MediaImage
                      uid={uid}
                      mediaId={initialPoster.ticketMediaId}
                      alt="已儲存票根"
                      className="w-full h-full object-contain"
                    />
                  ) : null}
                  <button
                    type="button"
                    aria-label="移除票根照片"
                    onClick={() => {
                      setNewTicketImage(null);
                      setRemoveExistingTicket(true);
                    }}
                    className="absolute top-2 right-2 min-h-[36px] min-w-[36px] flex items-center justify-center rounded-full bg-black/65 text-white hover:bg-black/80"
                  >
                    {newTicketImage ? <X className="w-4 h-4" /> : <Trash2 className="w-4 h-4" />}
                  </button>
                </div>
              ) : null}

              <div className="mt-2.5 flex items-center gap-2">
                <button
                  type="button"
                  disabled={compressingTicket}
                  onClick={() => ticketCameraRef.current?.click()}
                  className="min-h-[44px] px-4 inline-flex items-center gap-1.5 rounded-xl bg-white dark:bg-[#15171c] border border-black/12 dark:border-white/12 text-xs font-medium"
                >
                  {compressingTicket ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Camera className="w-4 h-4" />
                  )}
                  <span>拍票根</span>
                </button>
                <button
                  type="button"
                  disabled={compressingTicket}
                  onClick={() => ticketGalleryRef.current?.click()}
                  className="min-h-[44px] px-4 inline-flex items-center gap-1.5 rounded-xl bg-white dark:bg-[#15171c] border border-black/12 dark:border-white/12 text-xs font-medium"
                >
                  <Ticket className="w-4 h-4" />
                  <span>選取票根照片</span>
                </button>
              </div>
              {newTicketImage && (
                <p className="mt-1.5 text-[11px] text-[#5b5b63] dark:text-[#a1a3ad] tabular-nums">
                  票根已壓縮：{formatByteSize(newTicketImage.sizeBytes)}
                </p>
              )}
            </div>
          </div>
        </section>

        {/* Bottom submit button */}
        <div className="pt-2">
          <button
            type="submit"
            disabled={submitting || compressingPoster || compressingTicket}
            className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#9a6d14] dark:bg-[#d9a441] text-white dark:text-[#0c0d10] text-sm font-semibold disabled:opacity-60 active:scale-[0.99] transition-transform"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>儲存中…</span>
              </>
            ) : (
              <span>{mode === 'create' ? '儲存到海報牆' : '儲存變更'}</span>
            )}
          </button>
        </div>
      </form>

      <DiscardConfirmModal
        open={discardConfirmOpen}
        onContinueEditing={() => setDiscardConfirmOpen(false)}
        onDiscard={() => {
          setDiscardConfirmOpen(false);
          onCancel();
        }}
      />
    </div>
  );
};
