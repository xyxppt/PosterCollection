import React, { useMemo, useState } from 'react';
import {
  ArrowRightCircle,
  BookmarkPlus,
  Loader2,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { useBackHandler } from '../hooks/useBackHandler';
import {
  FIELD_LIMITS,
  getTodayLocalDate,
  type WishlistFormInput,
  type WishlistItem,
} from '../types/poster';
import { DiscardConfirmModal } from './DiscardConfirmModal';

interface WishlistViewProps {
  items: WishlistItem[];
  loading: boolean;
  cinemaSuggestions: string[];
  onCreate: (input: WishlistFormInput) => Promise<void>;
  onUpdate: (item: WishlistItem, input: WishlistFormInput) => Promise<void>;
  onDelete: (wishId: string) => Promise<void>;
  onConvertToPoster: (item: WishlistItem) => void;
}

function getDateHint(dateStr: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
  const todayStr = getTodayLocalDate();
  const today = new Date(`${todayStr}T00:00:00`).getTime();
  const target = new Date(`${dateStr}T00:00:00`).getTime();
  const diffDays = Math.round((target - today) / (1000 * 60 * 60 * 24));
  if (diffDays === 0) return '今天開始';
  if (diffDays === 1) return '明天開始';
  if (diffDays > 1 && diffDays <= 14) return `${diffDays} 天後`;
  if (diffDays < 0) return '已開領';
  return null;
}

export const WishlistView: React.FC<WishlistViewProps> = ({
  items,
  loading,
  cinemaSuggestions,
  onCreate,
  onUpdate,
  onDelete,
  onConvertToPoster,
}) => {
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<WishlistItem | null>(null);
  const [title, setTitle] = useState('');
  const [bonusStartDate, setBonusStartDate] = useState('');
  const [cinema, setCinema] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<WishlistItem | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);

  const isFormDirty = useMemo(() => {
    if (!formOpen) return false;
    if (editing) {
      return (
        title !== editing.title ||
        bonusStartDate !== editing.bonusStartDate ||
        cinema !== editing.cinema ||
        notes !== editing.notes
      );
    }
    return (
      title.trim() !== '' ||
      bonusStartDate !== '' ||
      cinema.trim() !== '' ||
      notes.trim() !== ''
    );
  }, [formOpen, editing, title, bonusStartDate, cinema, notes]);

  const requestCloseForm = () => {
    if (saving) return;
    if (isFormDirty) {
      setDiscardOpen(true);
    } else {
      setFormOpen(false);
    }
  };

  useBackHandler(formOpen, requestCloseForm);
  useBackHandler(Boolean(deleteTarget), () => {
    if (!deleting) setDeleteTarget(null);
  });

  const sortedItems = useMemo(() => {
    return [...items].sort((a, b) => {
      const da = a.bonusStartDate || '9999-99-99';
      const db = b.bonusStartDate || '9999-99-99';
      return da.localeCompare(db) || a.title.localeCompare(b.title);
    });
  }, [items]);

  const openCreate = () => {
    setEditing(null);
    setTitle('');
    setBonusStartDate('');
    setCinema('');
    setNotes('');
    setError(null);
    setFormOpen(true);
  };

  const openEdit = (item: WishlistItem) => {
    setEditing(item);
    setTitle(item.title);
    setBonusStartDate(item.bonusStartDate);
    setCinema(item.cinema);
    setNotes(item.notes);
    setError(null);
    setFormOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('請輸入片名。');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const input: WishlistFormInput = { title, bonusStartDate, cinema, notes };
      if (editing) {
        await onUpdate(editing, input);
      } else {
        await onCreate(input);
      }
      setFormOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : '儲存失敗，請稍後再試。');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await onDelete(deleteTarget.id);
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const inputClass =
    'w-full min-h-[44px] rounded-xl bg-[#f6f5f0] dark:bg-[#0c0d10] border border-black/12 dark:border-white/12 px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#9a6d14]/45 dark:focus:ring-[#d9a441]/45';

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs text-[#5b5b63] dark:text-[#a1a3ad] tabular-nums">
          共 {sortedItems.length} 項待收特典
        </p>
        <button
          type="button"
          onClick={openCreate}
          className="min-h-[40px] px-3.5 inline-flex items-center gap-1.5 rounded-xl bg-[#9a6d14] dark:bg-[#d9a441] text-white dark:text-[#0c0d10] text-xs font-semibold whitespace-nowrap shrink-0 active:scale-[0.98] transition-transform"
        >
          <Plus className="w-4 h-4" />
          <span>新增願望</span>
        </button>
      </div>

      {loading && (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div
              key={i}
              className="h-24 rounded-2xl bg-[#e4e1d7] dark:bg-[#1a1d24] animate-pulse"
            />
          ))}
        </div>
      )}

      {!loading && sortedItems.length === 0 && (
        <div className="py-16 px-4 text-center flex flex-col items-center">
          <BookmarkPlus className="w-8 h-8 text-[#5b5b63] dark:text-[#a1a3ad] opacity-60" strokeWidth={1.5} />
          <h3 className="mt-4 text-base font-semibold">願望清單還是空的</h3>
          <p className="mt-1.5 text-sm text-[#5b5b63] dark:text-[#a1a3ad] max-w-xs">
            記下即將發放的電影特典與影城，拿到後就能一鍵轉成收藏紀錄。
          </p>
          <button
            type="button"
            onClick={openCreate}
            className="mt-5 min-h-[44px] px-5 inline-flex items-center gap-2 rounded-xl bg-[#9a6d14] dark:bg-[#d9a441] text-white dark:text-[#0c0d10] text-sm font-semibold"
          >
            <Plus className="w-4 h-4" />
            <span>新增第一項</span>
          </button>
        </div>
      )}

      {!loading && sortedItems.length > 0 && (
        <div className="space-y-3">
          {sortedItems.map((item) => {
            const hint = getDateHint(item.bonusStartDate);
            const metaParts = [
              item.bonusStartDate ? `${item.bonusStartDate} 開領` : null,
              item.cinema || null,
            ].filter(Boolean);
            return (
              <div
                key={item.id}
                className="rounded-2xl bg-white dark:bg-[#15171c] border border-black/10 dark:border-white/10 p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline gap-2 flex-wrap">
                      <h3 className="text-base font-semibold break-words">{item.title}</h3>
                      {hint && (
                        <span className="text-[11px] font-semibold text-[#9a6d14] dark:text-[#d9a441] whitespace-nowrap">
                          {hint}
                        </span>
                      )}
                    </div>
                    {metaParts.length > 0 && (
                      <p className="mt-1 text-xs text-[#5b5b63] dark:text-[#a1a3ad] tabular-nums">
                        {metaParts.join(' · ')}
                      </p>
                    )}
                    {item.notes && (
                      <p className="mt-1.5 text-xs text-[#5b5b63] dark:text-[#a1a3ad] leading-relaxed whitespace-pre-wrap">
                        {item.notes}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center shrink-0 -mr-1.5 -mt-1">
                    <button
                      type="button"
                      onClick={() => openEdit(item)}
                      aria-label={`編輯 ${item.title}`}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full text-[#5b5b63] dark:text-[#a1a3ad] hover:bg-black/5 dark:hover:bg-white/5"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(item)}
                      aria-label={`刪除 ${item.title}`}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full text-red-700 dark:text-red-400 hover:bg-red-500/10"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onConvertToPoster(item)}
                  className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 rounded-xl bg-black/5 dark:bg-white/8 hover:bg-[#9a6d14]/15 dark:hover:bg-[#d9a441]/18 text-xs font-semibold text-[#18181b] dark:text-[#f4f3ef] transition-colors"
                >
                  <ArrowRightCircle className="w-4 h-4 text-[#9a6d14] dark:text-[#d9a441]" />
                  <span>拿到了，一鍵轉成收藏</span>
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit Modal */}
      {formOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs p-0 sm:p-4 animate-fade-in"
          onClick={requestCloseForm}
        >
          <form
            onSubmit={handleSubmit}
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#15171c] p-6 pb-safe border-t sm:border border-black/10 dark:border-white/10 space-y-4 animate-slide-up"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold">
                {editing ? '編輯願望項目' : '新增願望清單'}
              </h3>
              <button
                type="button"
                aria-label="關閉"
                onClick={requestCloseForm}
                className="min-h-[40px] min-w-[40px] -mr-2 flex items-center justify-center rounded-full text-[#5b5b63] dark:text-[#a1a3ad]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {error && (
              <p role="alert" className="text-xs text-red-700 dark:text-red-400">
                {error}
              </p>
            )}

            <div>
              <label htmlFor="wish-title" className="block text-xs font-medium text-[#5b5b63] dark:text-[#a1a3ad] mb-1.5">
                片名 *
              </label>
              <input
                id="wish-title"
                type="text"
                required
                maxLength={FIELD_LIMITS.title}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="例如：鏈鋸人 蕾潔篇"
                className={inputClass}
              />
            </div>

            <div>
              <label htmlFor="wish-date" className="block text-xs font-medium text-[#5b5b63] dark:text-[#a1a3ad] mb-1.5">
                特典開始日期
              </label>
              <input
                id="wish-date"
                type="date"
                value={bonusStartDate}
                onChange={(e) => setBonusStartDate(e.target.value)}
                className={`${inputClass} tabular-nums`}
              />
            </div>

            <div>
              <label htmlFor="wish-cinema" className="block text-xs font-medium text-[#5b5b63] dark:text-[#a1a3ad] mb-1.5">
                影城
              </label>
              <input
                id="wish-cinema"
                type="text"
                list="wish-cinema-list"
                maxLength={FIELD_LIMITS.cinema}
                value={cinema}
                onChange={(e) => setCinema(e.target.value)}
                placeholder="例如：信義威秀、美麗華"
                className={inputClass}
              />
              {cinemaSuggestions.length > 0 && (
                <datalist id="wish-cinema-list">
                  {cinemaSuggestions.map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              )}
            </div>

            <div>
              <label htmlFor="wish-notes" className="block text-xs font-medium text-[#5b5b63] dark:text-[#a1a3ad] mb-1.5">
                備註（選填）
              </label>
              <input
                id="wish-notes"
                type="text"
                maxLength={FIELD_LIMITS.wishNotes}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="例如：第1週 IMAX A3"
                className={inputClass}
              />
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#9a6d14] dark:bg-[#d9a441] text-white dark:text-[#0c0d10] text-sm font-semibold disabled:opacity-60"
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{editing ? '儲存變更' : '加入願望清單'}</span>
            </button>
          </form>
        </div>
      )}

      {/* Delete Confirm Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-xs p-0 sm:p-4 animate-fade-in"
          onClick={() => !deleting && setDeleteTarget(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-sm rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#15171c] p-6 pb-safe border-t sm:border border-black/10 dark:border-white/10 animate-slide-up"
          >
            <h3 className="text-base font-semibold">確定刪除這個願望項目嗎？</h3>
            <p className="mt-2 text-sm text-[#5b5b63] dark:text-[#a1a3ad]">
              「{deleteTarget.title}」將從願望清單移除。
            </p>
            <div className="mt-5 flex gap-3">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="flex-1 min-h-[44px] rounded-xl bg-black/5 dark:bg-white/10 text-sm font-medium"
              >
                取消
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="flex-1 min-h-[44px] rounded-xl bg-red-600 text-white text-sm font-semibold"
              >
                {deleting ? '刪除中…' : '確認刪除'}
              </button>
            </div>
          </div>
        </div>
      )}
      <DiscardConfirmModal
        open={discardOpen}
        onContinueEditing={() => setDiscardOpen(false)}
        onDiscard={() => {
          setDiscardOpen(false);
          setFormOpen(false);
        }}
      />
    </div>
  );
};
