import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  ChevronLeft,
  Edit3,
  Globe,
  ImagePlus,
  LayoutGrid,
  Loader2,
  Lock,
  Plus,
  Share2,
  Trash2,
  X,
} from 'lucide-react';
import { computeOwnerAlbumSummary, formatDateRangeLabel } from '../lib/albumSummary';
import { fetchMediaDataUrl } from '../lib/posterService';
import {
  ALBUM_LIMITS,
  formatCurrency,
  type AlbumFormInput,
  type AlbumRecord,
  type PosterRecord,
} from '../types/poster';
import { useBackHandler } from '../hooks/useBackHandler';
import { AlbumBookViewer, type AlbumBookPageItem } from './AlbumBookViewer';
import { AlbumPosterPicker } from './AlbumPosterPicker';
import { AlbumShareSheet } from './AlbumShareSheet';
import { DiscardConfirmModal } from './DiscardConfirmModal';
import { MediaImage } from './MediaImage';

interface AlbumDetailViewProps {
  uid: string;
  album: AlbumRecord;
  allAlbums: AlbumRecord[];
  posters: PosterRecord[];
  isOnline: boolean;
  onBack: () => void;
  onUpdateAlbum: (
    album: AlbumRecord,
    updates: {
      title?: string;
      description?: string;
      coverPosterId?: string;
      posterIds?: string[];
    },
  ) => Promise<void>;
  onDeleteAlbum: (album: AlbumRecord) => Promise<void>;
  onEnableShare: (album: AlbumRecord) => Promise<string>;
  onDisableShare: (album: AlbumRecord) => Promise<void>;
  onSyncShare: (album: AlbumRecord) => Promise<void>;
  onOpenPoster: (poster: PosterRecord) => void;
  onNotify: (msg: string) => void;
}

export const AlbumDetailView: React.FC<AlbumDetailViewProps> = ({
  uid,
  album,
  allAlbums,
  posters,
  isOnline,
  onBack,
  onUpdateAlbum,
  onDeleteAlbum,
  onEnableShare,
  onDisableShare,
  onSyncShare,
  onOpenPoster,
  onNotify,
}) => {
  const [viewMode, setViewMode] = useState<'grid' | 'book'>('grid');
  const [isReordering, setIsReordering] = useState(false);
  const [showPicker, setShowPicker] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [savingPicker, setSavingPicker] = useState(false);

  const [showEditModal, setShowEditModal] = useState(false);
  const [editForm, setEditForm] = useState<AlbumFormInput>({
    title: album.title,
    description: album.description,
    coverPosterId: album.coverPosterId,
  });
  const [savingEdit, setSavingEdit] = useState(false);

  const [showShareSheet, setShowShareSheet] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [busyOrder, setBusyOrder] = useState(false);
  const [discardEditOpen, setDiscardEditOpen] = useState(false);

  const isEditDirty =
    showEditModal &&
    (editForm.title !== album.title ||
      editForm.description !== album.description ||
      editForm.coverPosterId !== album.coverPosterId);

  const requestCloseEdit = () => {
    if (savingEdit) return;
    if (isEditDirty) {
      setDiscardEditOpen(true);
    } else {
      setShowEditModal(false);
    }
  };

  useBackHandler(isReordering, () => setIsReordering(false));
  useBackHandler(showPicker, () => {
    if (!savingPicker) setShowPicker(false);
  });
  useBackHandler(showEditModal, requestCloseEdit);
  useBackHandler(showDeleteConfirm, () => {
    if (!deleting) setShowDeleteConfirm(false);
  });

  const postersById = useMemo(
    () => new Map(posters.map((p) => [p.id, p])),
    [posters],
  );

  const includedPosters = useMemo(
    () =>
      album.posterIds
        .map((id) => postersById.get(id))
        .filter((p): p is PosterRecord => Boolean(p)),
    [album.posterIds, postersById],
  );

  const ownerSummary = useMemo(
    () => computeOwnerAlbumSummary(includedPosters),
    [includedPosters],
  );

  const albumCountByPosterId = useMemo(() => {
    const counts = new Map<string, number>();
    for (const a of allAlbums) {
      const seen = new Set(a.posterIds);
      for (const id of seen) {
        counts.set(id, (counts.get(id) ?? 0) + 1);
      }
    }
    return counts;
  }, [allAlbums]);

  const bookItems = useMemo<AlbumBookPageItem[]>(
    () =>
      includedPosters.map((p) => ({
        id: p.id,
        title: p.title,
        version: p.version,
        size: p.size,
        renderThumb: () => (
          <MediaImage
            uid={uid}
            mediaId={p.posterMediaId || p.posterThumbId}
            alt={p.title}
            fallbackLabel={p.title}
          />
        ),
        loadFullImage: () => fetchMediaDataUrl(uid, p.posterMediaId || p.posterThumbId),
      })),
    [includedPosters, uid],
  );

  const openPicker = () => {
    setSelectedIds(album.posterIds);
    setShowPicker(true);
  };

  const savePicker = async () => {
    setSavingPicker(true);
    try {
      const nextCover =
        album.coverPosterId && selectedIds.includes(album.coverPosterId)
          ? album.coverPosterId
          : selectedIds[0] ?? '';
      await onUpdateAlbum(album, {
        posterIds: selectedIds,
        coverPosterId: nextCover,
      });
      setShowPicker(false);
      onNotify('已更新海報冊內容');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '更新失敗');
    } finally {
      setSavingPicker(false);
    }
  };

  const movePoster = async (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= includedPosters.length || busyOrder) return;
    const next = [...includedPosters.map((p) => p.id)];
    const temp = next[index];
    next[index] = next[target];
    next[target] = temp;
    setBusyOrder(true);
    try {
      await onUpdateAlbum(album, { posterIds: next });
    } catch {
      onNotify('調整順序失敗');
    } finally {
      setBusyOrder(false);
    }
  };

  const removePosterFromAlbum = async (posterId: string) => {
    if (busyOrder) return;
    const next = includedPosters.map((p) => p.id).filter((id) => id !== posterId);
    const nextCover = album.coverPosterId === posterId ? next[0] ?? '' : album.coverPosterId;
    setBusyOrder(true);
    try {
      await onUpdateAlbum(album, { posterIds: next, coverPosterId: nextCover });
      onNotify('已移出海報冊（原收藏不會刪除）');
    } catch {
      onNotify('移出失敗');
    } finally {
      setBusyOrder(false);
    }
  };

  const setAsCover = async (posterId: string) => {
    if (busyOrder || album.coverPosterId === posterId) return;
    setBusyOrder(true);
    try {
      await onUpdateAlbum(album, { coverPosterId: posterId });
      onNotify('已設為海報冊封面');
    } catch {
      onNotify('設定封面失敗');
    } finally {
      setBusyOrder(false);
    }
  };

  const openEdit = () => {
    setEditForm({
      title: album.title,
      description: album.description,
      coverPosterId: album.coverPosterId,
    });
    setShowEditModal(true);
  };

  const saveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editForm.title.trim()) {
      onNotify('請輸入海報冊名稱');
      return;
    }
    setSavingEdit(true);
    try {
      await onUpdateAlbum(album, editForm);
      setShowEditModal(false);
      onNotify('已儲存海報冊設定');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '儲存失敗');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await onDeleteAlbum(album);
      onBack();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '刪除失敗');
      setDeleting(false);
    }
  };

  return (
    <div className="min-h-dvh pb-24 md:pb-12 bg-[#f6f5f0] dark:bg-[#0c0d10]">
      {/* Sticky Header */}
      <header className="sticky top-0 z-30 min-h-12 sm:min-h-14 pt-safe px-2 sm:px-6 flex items-center justify-between gap-2 bg-[#f6f5f0]/92 dark:bg-[#0c0d10]/92 backdrop-blur-md border-b border-black/10 dark:border-white/10">
        <button
          type="button"
          onClick={onBack}
          aria-label="返回海報冊列表"
          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full hover:bg-black/6 dark:hover:bg-white/8 shrink-0"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>

        <h1 className="text-sm sm:text-base font-bold tracking-tight truncate flex-1 text-center">
          {album.title}
        </h1>

        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={() => setShowShareSheet(true)}
            aria-label="分享海報冊"
            className={`min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full hover:bg-black/6 dark:hover:bg-white/8 ${
              album.shareEnabled ? 'text-[#9a6d14] dark:text-[#d9a441]' : ''
            }`}
          >
            <Share2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={openEdit}
            aria-label="編輯海報冊"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full hover:bg-black/6 dark:hover:bg-white/8"
          >
            <Edit3 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setShowDeleteConfirm(true)}
            aria-label="刪除海報冊"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full hover:bg-red-500/10 text-red-600 dark:text-red-400"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 sm:px-6 pt-4 space-y-5">
        {/* Album Summary */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2 text-xs text-[#5b5b63] dark:text-[#a1a3ad]">
              <span className="tabular-nums font-medium">
                共 {includedPosters.length} 張海報
              </span>
              <span>·</span>
              <button
                type="button"
                onClick={() => setShowShareSheet(true)}
                className={`inline-flex items-center gap-1 font-medium ${
                  album.shareEnabled
                    ? 'text-[#9a6d14] dark:text-[#d9a441]'
                    : 'text-[#5b5b63] dark:text-[#a1a3ad]'
                }`}
              >
                {album.shareEnabled ? (
                  <>
                    <Globe className="w-3.5 h-3.5" />
                    <span>公開分享中</span>
                  </>
                ) : (
                  <>
                    <Lock className="w-3.5 h-3.5" />
                    <span>未分享</span>
                  </>
                )}
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowShareSheet(true)}
              className="min-h-[34px] px-3 rounded-lg bg-[#9a6d14]/12 dark:bg-[#d9a441]/15 text-[#9a6d14] dark:text-[#d9a441] text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>{album.shareEnabled ? '分享與 NFC' : '開啟分享'}</span>
            </button>
          </div>

          {album.description && (
            <p className="text-sm text-[#5b5b63] dark:text-[#a1a3ad] leading-relaxed whitespace-pre-wrap">
              {album.description}
            </p>
          )}

          {/* Owner-only Auto Summary (total cost is strictly never shared publicly) */}
          {includedPosters.length > 0 && (
            <section
              aria-label="海報冊彙整"
              className="mt-2 rounded-2xl bg-white dark:bg-[#15171c] border border-black/10 dark:border-white/10 p-4 space-y-3"
            >
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-3">
                <div>
                  <p className="text-[11px] text-[#5b5b63] dark:text-[#a1a3ad]">總張數</p>
                  <p className="mt-0.5 text-base font-bold tabular-nums">
                    {ownerSummary.totalCopies} 張
                    {ownerSummary.recordCount !== ownerSummary.totalCopies && (
                      <span className="ml-1 text-xs font-medium text-[#5b5b63] dark:text-[#a1a3ad]">
                        （{ownerSummary.recordCount} 筆）
                      </span>
                    )}
                  </p>
                </div>

                <div>
                  <p className="text-[11px] text-[#5b5b63] dark:text-[#a1a3ad]">取得日期範圍</p>
                  <p className="mt-0.5 text-xs sm:text-sm font-semibold tabular-nums">
                    {formatDateRangeLabel(ownerSummary.dateRange)}
                  </p>
                </div>

                <div className="col-span-2 sm:col-span-1 pt-2 sm:pt-0 border-t sm:border-t-0 border-black/8 dark:border-white/8">
                  <p className="text-[11px] text-[#5b5b63] dark:text-[#a1a3ad] flex items-center gap-1">
                    <Lock className="w-3 h-3" />
                    <span>總花費（僅本人可見）</span>
                  </p>
                  <p className="mt-0.5 text-base font-bold tabular-nums text-[#9a6d14] dark:text-[#d9a441]">
                    {ownerSummary.totalCost > 0 ? formatCurrency(ownerSummary.totalCost) : 'NT$0'}
                  </p>
                </div>
              </div>

              {(ownerSummary.versions.length > 0 || ownerSummary.sizes.length > 0) && (
                <div className="pt-2.5 border-t border-black/8 dark:border-white/8 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <p className="text-[11px] font-medium text-[#5b5b63] dark:text-[#a1a3ad] mb-1">
                      版本分類
                    </p>
                    <p className="leading-relaxed text-[#18181b] dark:text-[#f4f3ef] tabular-nums">
                      {ownerSummary.versions
                        .map((item) => `${item.label} ${item.count}`)
                        .join(' · ')}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] font-medium text-[#5b5b63] dark:text-[#a1a3ad] mb-1">
                      尺寸分類
                    </p>
                    <p className="leading-relaxed text-[#18181b] dark:text-[#f4f3ef] tabular-nums">
                      {ownerSummary.sizes
                        .map((item) => `${item.label} ${item.count}`)
                        .join(' · ')}
                    </p>
                  </div>
                </div>
              )}
            </section>
          )}
        </div>

        {/* Action & View Mode Bar */}
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={openPicker}
              className="min-h-[38px] px-3 rounded-xl bg-[#9a6d14] dark:bg-[#d9a441] text-white dark:text-[#0c0d10] text-xs font-semibold inline-flex items-center gap-1.5 active:scale-[0.98] transition-transform"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>加入海報</span>
            </button>

            {includedPosters.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setViewMode('grid');
                  setIsReordering((v) => !v);
                }}
                className={`min-h-[38px] px-3 rounded-xl text-xs font-semibold border transition-colors ${
                  isReordering
                    ? 'border-[#9a6d14] dark:border-[#d9a441] bg-[#9a6d14]/10 dark:bg-[#d9a441]/15 text-[#9a6d14] dark:text-[#d9a441]'
                    : 'border-black/12 dark:border-white/15 bg-white dark:bg-[#15171c]'
                }`}
              >
                {isReordering ? '完成整理' : '調整順序'}
              </button>
            )}
          </div>

          {!isReordering && includedPosters.length > 0 && (
            <div className="flex items-center p-1 rounded-lg bg-black/6 dark:bg-white/8 shrink-0">
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                className={`min-h-[30px] px-2.5 rounded-md text-xs font-semibold inline-flex items-center gap-1 transition-colors ${
                  viewMode === 'grid'
                    ? 'bg-white dark:bg-[#15171c] text-[#18181b] dark:text-[#f4f3ef] shadow-xs'
                    : 'text-[#5b5b63] dark:text-[#a1a3ad]'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span>格狀</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('book')}
                className={`min-h-[30px] px-2.5 rounded-md text-xs font-semibold inline-flex items-center gap-1 transition-colors ${
                  viewMode === 'book'
                    ? 'bg-white dark:bg-[#15171c] text-[#18181b] dark:text-[#f4f3ef] shadow-xs'
                    : 'text-[#5b5b63] dark:text-[#a1a3ad]'
                }`}
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>翻頁</span>
              </button>
            </div>
          )}
        </div>

        {/* Content */}
        {includedPosters.length === 0 ? (
          <div className="py-16 px-6 rounded-2xl border border-dashed border-black/15 dark:border-white/15 text-center space-y-3">
            <ImagePlus className="w-8 h-8 mx-auto text-[#5b5b63] dark:text-[#a1a3ad] opacity-60" />
            <p className="text-sm font-medium">還沒有海報在這本海報冊裡</p>
            <p className="text-xs text-[#5b5b63] dark:text-[#a1a3ad]">
              從現有收藏挑選加入，只做引用不會複製或刪除原海報。
            </p>
            <button
              type="button"
              onClick={openPicker}
              className="mt-1 min-h-[42px] px-4 rounded-xl bg-[#9a6d14] dark:bg-[#d9a441] text-white dark:text-[#0c0d10] text-sm font-semibold inline-flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>挑選海報加入</span>
            </button>
          </div>
        ) : viewMode === 'book' && !isReordering ? (
          <div className="pt-2">
            <AlbumBookViewer
              items={bookItems}
              onTapItem={(item) => {
                const target = postersById.get(item.id);
                if (target) onOpenPoster(target);
              }}
            />
          </div>
        ) : isReordering ? (
          <div className="space-y-2.5">
            {includedPosters.map((poster, idx) => {
              const isCover = album.coverPosterId === poster.id || (!album.coverPosterId && idx === 0);
              return (
                <div
                  key={poster.id}
                  className="flex items-center gap-3 p-2.5 rounded-xl bg-white dark:bg-[#15171c] border border-black/10 dark:border-white/10"
                >
                  <button
                    type="button"
                    onClick={() => onOpenPoster(poster)}
                    className="w-12 aspect-[2/3] rounded-lg overflow-hidden bg-[#1e2129] shrink-0 focus:outline-none"
                  >
                    <MediaImage
                      uid={uid}
                      mediaId={poster.posterThumbId || poster.posterMediaId}
                      alt={poster.title}
                      fallbackLabel={poster.title}
                    />
                  </button>

                  <div className="flex-1 min-w-0">
                    <button
                      type="button"
                      onClick={() => onOpenPoster(poster)}
                      className="text-sm font-semibold truncate block max-w-full text-left hover:underline"
                    >
                      {poster.title}
                    </button>
                    <p className="text-xs text-[#5b5b63] dark:text-[#a1a3ad] truncate">
                      {[poster.version, poster.size].filter(Boolean).join(' · ') || '未填版本與尺寸'}
                    </p>
                    <div className="mt-1.5 flex items-center gap-3 text-xs">
                      <button
                        type="button"
                        disabled={busyOrder || isCover}
                        onClick={() => setAsCover(poster.id)}
                        className={`font-medium ${
                          isCover
                            ? 'text-[#9a6d14] dark:text-[#d9a441]'
                            : 'text-[#5b5b63] dark:text-[#a1a3ad] hover:underline'
                        }`}
                      >
                        {isCover ? '目前封面' : '設為封面'}
                      </button>
                      <button
                        type="button"
                        disabled={busyOrder}
                        onClick={() => removePosterFromAlbum(poster.id)}
                        className="font-medium text-red-600 dark:text-red-400 hover:underline"
                      >
                        移出
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-col gap-1 shrink-0">
                    <button
                      type="button"
                      disabled={busyOrder || idx === 0}
                      onClick={() => movePoster(idx, -1)}
                      aria-label="上移"
                      className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg border border-black/10 dark:border-white/12 disabled:opacity-25"
                    >
                      <ArrowUp className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      disabled={busyOrder || idx === includedPosters.length - 1}
                      onClick={() => movePoster(idx, 1)}
                      aria-label="下移"
                      className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg border border-black/10 dark:border-white/12 disabled:opacity-25"
                    >
                      <ArrowDown className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4">
            {includedPosters.map((poster) => {
              const subtitle = [poster.version, poster.size].filter(Boolean).join(' · ');
              return (
                <button
                  key={poster.id}
                  type="button"
                  onClick={() => onOpenPoster(poster)}
                  className="text-left group focus:outline-none"
                >
                  <div className="w-full aspect-[2/3] rounded-xl overflow-hidden bg-[#1e2129] border border-black/8 dark:border-white/10">
                    <MediaImage
                      uid={uid}
                      mediaId={poster.posterThumbId}
                      alt={poster.title}
                      fallbackLabel={poster.title}
                      className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                    />
                  </div>
                  <p className="mt-2 text-xs sm:text-sm font-semibold truncate">
                    {poster.title}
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
      </main>

      {/* Poster Picker Modal (with search, multi-facet filters & select-all) */}
      {showPicker && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="挑選海報加入海報冊"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs animate-fade-in"
          onClick={() => setShowPicker(false)}
        >
          <div
            className="w-full sm:max-w-lg h-[84dvh] sm:h-[78dvh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#15171c] border-t sm:border border-black/10 dark:border-white/10 overflow-hidden animate-slide-up"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-black/10 dark:border-white/10 shrink-0">
              <div>
                <h2 className="text-base font-bold">挑選海報</h2>
                <p className="text-xs text-[#5b5b63] dark:text-[#a1a3ad] tabular-nums">
                  已選 {selectedIds.length} / {ALBUM_LIMITS.maxPosters} 張（移出不會刪除原收藏）
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowPicker(false)}
                aria-label="關閉"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full hover:bg-black/6 dark:hover:bg-white/8"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <AlbumPosterPicker
              uid={uid}
              posters={posters}
              selectedIds={selectedIds}
              onChangeSelectedIds={setSelectedIds}
              albumCountByPosterId={albumCountByPosterId}
              onNotify={onNotify}
            />

            <div className="p-4 pb-safe border-t border-black/10 dark:border-white/10 shrink-0 flex gap-2.5">
              <button
                type="button"
                onClick={() => setShowPicker(false)}
                className="flex-1 min-h-[44px] rounded-xl border border-black/15 dark:border-white/15 text-sm font-semibold"
              >
                取消
              </button>
              <button
                type="button"
                disabled={savingPicker}
                onClick={savePicker}
                className="flex-1 min-h-[44px] rounded-xl bg-[#9a6d14] dark:bg-[#d9a441] text-white dark:text-[#0c0d10] text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {savingPicker && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>儲存選擇</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Album Modal */}
      {showEditModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="編輯海報冊"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs animate-fade-in"
          onClick={requestCloseEdit}
        >
          <form
            onSubmit={saveEdit}
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#15171c] p-6 pb-safe border-t sm:border border-black/10 dark:border-white/10 space-y-4 animate-slide-up"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-base font-bold">編輯海報冊</h2>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#5b5b63] dark:text-[#a1a3ad]">
                海報冊名稱 *
              </label>
              <input
                type="text"
                required
                maxLength={ALBUM_LIMITS.title}
                value={editForm.title}
                onChange={(e) => setEditForm((f) => ({ ...f, title: e.target.value }))}
                className="w-full min-h-[44px] px-3.5 rounded-xl text-sm bg-[#f6f5f0] dark:bg-[#0c0d10] border border-black/10 dark:border-white/12 focus:outline-none focus:border-[#9a6d14] dark:focus:border-[#d9a441]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#5b5b63] dark:text-[#a1a3ad]">
                說明（選填）
              </label>
              <textarea
                rows={3}
                maxLength={ALBUM_LIMITS.description}
                value={editForm.description}
                onChange={(e) =>
                  setEditForm((f) => ({ ...f, description: e.target.value }))
                }
                className="w-full px-3.5 py-2.5 rounded-xl text-sm bg-[#f6f5f0] dark:bg-[#0c0d10] border border-black/10 dark:border-white/12 focus:outline-none focus:border-[#9a6d14] dark:focus:border-[#d9a441]"
              />
            </div>

            {includedPosters.length > 0 && (
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[#5b5b63] dark:text-[#a1a3ad]">
                  封面海報
                </label>
                <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
                  {includedPosters.map((p) => {
                    const selected = editForm.coverPosterId === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setEditForm((f) => ({ ...f, coverPosterId: p.id }))}
                        className={`w-14 aspect-[2/3] rounded-lg overflow-hidden shrink-0 border-2 ${
                          selected
                            ? 'border-[#9a6d14] dark:border-[#d9a441]'
                            : 'border-transparent opacity-70'
                        }`}
                      >
                        <MediaImage
                          uid={uid}
                          mediaId={p.posterThumbId}
                          alt={p.title}
                        />
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5 pt-2">
              <button
                type="button"
                onClick={requestCloseEdit}
                className="min-h-[44px] rounded-xl border border-black/15 dark:border-white/15 text-sm font-semibold"
              >
                取消
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="min-h-[44px] rounded-xl bg-[#9a6d14] dark:bg-[#d9a441] text-white dark:text-[#0c0d10] text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {savingEdit && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>儲存</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Share Sheet */}
      {showShareSheet && (
        <AlbumShareSheet
          album={album}
          isOnline={isOnline}
          onClose={() => setShowShareSheet(false)}
          onEnableShare={() => onEnableShare(album)}
          onDisableShare={() => onDisableShare(album)}
          onSyncNow={() => onSyncShare(album)}
          onNotify={onNotify}
        />
      )}

      {/* Delete Album Confirm */}
      {showDeleteConfirm && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs animate-fade-in"
          onClick={() => setShowDeleteConfirm(false)}
        >
          <div
            className="w-full sm:max-w-sm rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#15171c] p-6 pb-safe border-t sm:border border-black/10 dark:border-white/10 space-y-4 animate-slide-up"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-base font-bold">確定要刪除「{album.title}」？</h2>
            <p className="text-xs leading-relaxed text-[#5b5b63] dark:text-[#a1a3ad]">
              只會刪除這本海報冊本身，原本收藏裡的海報與照片<strong>不會</strong>被刪除。
              {album.shareEnabled && ' 已開啟的公開分享連結也會一併失效。'}
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setShowDeleteConfirm(false)}
                className="min-h-[44px] rounded-xl border border-black/15 dark:border-white/15 text-sm font-semibold"
              >
                取消
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleDelete}
                className="min-h-[44px] rounded-xl bg-red-600 text-white text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {deleting && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>確定刪除</span>
              </button>
            </div>
          </div>
        </div>
      )}
      <DiscardConfirmModal
        open={discardEditOpen}
        onContinueEditing={() => setDiscardEditOpen(false)}
        onDiscard={() => {
          setDiscardEditOpen(false);
          setShowEditModal(false);
        }}
      />
    </div>
  );
};
