import React, { useMemo, useState } from 'react';
import { ChevronLeft, ImagePlus, Loader2, X } from 'lucide-react';
import {
  ALBUM_LIMITS,
  type AlbumFormInput,
  type PosterRecord,
} from '../types/poster';
import { useBackHandler } from '../hooks/useBackHandler';
import { AlbumPosterPicker } from './AlbumPosterPicker';
import { DiscardConfirmModal } from './DiscardConfirmModal';
import { MediaImage } from './MediaImage';

interface AlbumCreateModalProps {
  uid: string;
  posters: PosterRecord[];
  initialPosterIds?: string[];
  albumCountByPosterId?: Map<string, number>;
  onClose: () => void;
  onCreate: (input: AlbumFormInput, posterIds: string[]) => Promise<void>;
  onNotify: (msg: string) => void;
}

export const AlbumCreateModal: React.FC<AlbumCreateModalProps> = ({
  uid,
  posters,
  initialPosterIds = [],
  albumCountByPosterId,
  onClose,
  onCreate,
  onNotify,
}) => {
  const [step, setStep] = useState<'info' | 'pick'>('info');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    initialPosterIds.slice(0, ALBUM_LIMITS.maxPosters),
  );
  const [coverPosterId, setCoverPosterId] = useState<string>(initialPosterIds[0] ?? '');
  const [saving, setSaving] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);

  const isDirty = title.trim() !== '' || description.trim() !== '';

  const requestClose = () => {
    if (saving) return;
    if (isDirty) {
      setDiscardOpen(true);
    } else {
      onClose();
    }
  };

  useBackHandler(true, () => {
    if (saving) return;
    if (step === 'pick') {
      setStep('info');
      return;
    }
    requestClose();
  });

  const postersById = useMemo(
    () => new Map(posters.map((p) => [p.id, p])),
    [posters],
  );

  const selectedPosters = useMemo(
    () =>
      selectedIds
        .map((id) => postersById.get(id))
        .filter((p): p is PosterRecord => Boolean(p)),
    [selectedIds, postersById],
  );

  const effectiveCoverId =
    coverPosterId && selectedIds.includes(coverPosterId) ? coverPosterId : '';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      onNotify('請輸入海報冊名稱');
      return;
    }
    setSaving(true);
    try {
      const resolvedCover = effectiveCoverId || selectedIds[0] || '';
      await onCreate(
        {
          title: title.trim(),
          description: description.trim(),
          coverPosterId: resolvedCover,
        },
        selectedIds,
      );
      onClose();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '建立失敗');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="建立海報冊"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs animate-fade-in"
      onClick={requestClose}
    >
      {step === 'pick' ? (
        <div
          className="w-full sm:max-w-lg h-[86dvh] sm:h-[78dvh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#15171c] border-t sm:border border-black/10 dark:border-white/10 overflow-hidden animate-slide-up"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between px-4 py-3 border-b border-black/10 dark:border-white/10 shrink-0">
            <button
              type="button"
              onClick={() => setStep('info')}
              className="min-h-[38px] px-2 -ml-1 rounded-lg inline-flex items-center gap-1 text-xs font-semibold hover:bg-black/6 dark:hover:bg-white/8"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>返回</span>
            </button>
            <h2 className="text-sm font-bold">挑選要加入的海報</h2>
            <button
              type="button"
              onClick={() => setStep('info')}
              className="min-h-[36px] px-3 rounded-lg bg-[#9a6d14] dark:bg-[#d9a441] text-white dark:text-[#0c0d10] text-xs font-semibold tabular-nums"
            >
              完成 ({selectedIds.length})
            </button>
          </div>

          <AlbumPosterPicker
            uid={uid}
            posters={posters}
            selectedIds={selectedIds}
            onChangeSelectedIds={(nextIds) => {
              setSelectedIds(nextIds);
              if (coverPosterId && !nextIds.includes(coverPosterId)) {
                setCoverPosterId(nextIds[0] ?? '');
              }
            }}
            albumCountByPosterId={albumCountByPosterId}
            onNotify={onNotify}
          />
        </div>
      ) : (
        <form
          onSubmit={handleSubmit}
          className="w-full sm:max-w-md max-h-[88dvh] overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#15171c] p-6 pb-safe border-t sm:border border-black/10 dark:border-white/10 space-y-4 animate-slide-up"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold">建立海報冊</h2>
            <button
              type="button"
              onClick={requestClose}
              aria-label="關閉"
              className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-full hover:bg-black/6 dark:hover:bg-white/8"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[#5b5b63] dark:text-[#a1a3ad]">
              海報冊名稱 *
            </label>
            <input
              type="text"
              required
              autoFocus
              maxLength={ALBUM_LIMITS.title}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="例如：吉卜力精選、2026 最愛特典"
              className="w-full min-h-[44px] px-3.5 rounded-xl text-sm bg-[#f6f5f0] dark:bg-[#0c0d10] border border-black/10 dark:border-white/12 focus:outline-none focus:border-[#9a6d14] dark:focus:border-[#d9a441]"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[#5b5b63] dark:text-[#a1a3ad]">
              說明（選填）
            </label>
            <textarea
              rows={2}
              maxLength={ALBUM_LIMITS.description}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="簡短介紹這本海報冊的主題…"
              className="w-full px-3.5 py-2.5 rounded-xl text-sm bg-[#f6f5f0] dark:bg-[#0c0d10] border border-black/10 dark:border-white/12 focus:outline-none focus:border-[#9a6d14] dark:focus:border-[#d9a441]"
            />
          </div>

          {/* Multi-select posters section */}
          {posters.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[#5b5b63] dark:text-[#a1a3ad] tabular-nums">
                  收錄海報（已選 {selectedPosters.length} 張）
                </span>
                <button
                  type="button"
                  onClick={() => setStep('pick')}
                  className="min-h-[32px] px-2.5 rounded-lg bg-[#9a6d14]/12 dark:bg-[#d9a441]/15 text-[#9a6d14] dark:text-[#d9a441] text-xs font-semibold inline-flex items-center gap-1"
                >
                  <ImagePlus className="w-3.5 h-3.5" />
                  <span>{selectedPosters.length > 0 ? '調整選擇' : '挑選海報'}</span>
                </button>
              </div>

              {selectedPosters.length > 0 ? (
                <div className="space-y-1.5">
                  <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
                    {selectedPosters.map((p) => {
                      const isCover =
                        effectiveCoverId === p.id ||
                        (!effectiveCoverId && selectedPosters[0]?.id === p.id);
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => setCoverPosterId(p.id)}
                          className={`relative w-14 aspect-[2/3] rounded-lg overflow-hidden shrink-0 border-2 ${
                            isCover
                              ? 'border-[#9a6d14] dark:border-[#d9a441]'
                              : 'border-transparent opacity-75'
                          }`}
                        >
                          <MediaImage
                            uid={uid}
                            mediaId={p.posterThumbId || p.posterMediaId}
                            alt={p.title}
                          />
                          {isCover && (
                            <span className="absolute inset-x-0 bottom-0 bg-[#9a6d14]/90 dark:bg-[#d9a441]/95 text-white dark:text-[#0c0d10] text-[9px] font-bold text-center py-0.5">
                              封面
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-[11px] text-[#5b5b63] dark:text-[#a1a3ad]">
                    點選縮圖可切換封面；僅做引用，不會複製或刪除原收藏。
                  </p>
                </div>
              ) : (
                <p className="text-[11px] text-[#5b5b63] dark:text-[#a1a3ad] leading-relaxed">
                  可先一次勾選多張收藏，或建立後再加入。
                </p>
              )}
            </div>
          )}

          <div className="grid grid-cols-2 gap-2.5 pt-2">
            <button
              type="button"
              onClick={requestClose}
              className="min-h-[44px] rounded-xl border border-black/15 dark:border-white/15 text-sm font-semibold"
            >
              取消
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[44px] rounded-xl bg-[#9a6d14] dark:bg-[#d9a441] text-white dark:text-[#0c0d10] text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>建立海報冊</span>
            </button>
          </div>
        </form>
      )}

      <DiscardConfirmModal
        open={discardOpen}
        onContinueEditing={() => setDiscardOpen(false)}
        onDiscard={() => {
          setDiscardOpen(false);
          onClose();
        }}
      />
    </div>
  );
};
