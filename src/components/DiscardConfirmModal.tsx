import React from 'react';
import { useBackHandler } from '../hooks/useBackHandler';

interface DiscardConfirmModalProps {
  open: boolean;
  title?: string;
  description?: string;
  onContinueEditing: () => void;
  onDiscard: () => void;
}

export const DiscardConfirmModal: React.FC<DiscardConfirmModalProps> = ({
  open,
  title = '放棄未儲存的變更？',
  description = '你目前編輯的內容尚未儲存，離開後將會遺失。',
  onContinueEditing,
  onDiscard,
}) => {
  useBackHandler(open, onContinueEditing);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-xs p-0 sm:p-4 animate-fade-in"
      onClick={onContinueEditing}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-sm rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#15171c] p-6 pb-safe border-t sm:border border-black/10 dark:border-white/10 space-y-4 animate-slide-up"
      >
        <h3 className="text-base font-bold">{title}</h3>
        <p className="text-xs leading-relaxed text-[#5b5b63] dark:text-[#a1a3ad]">
          {description}
        </p>
        <div className="grid grid-cols-2 gap-2.5 pt-1">
          <button
            type="button"
            onClick={onContinueEditing}
            className="min-h-[44px] rounded-xl border border-black/15 dark:border-white/15 text-sm font-semibold"
          >
            繼續編輯
          </button>
          <button
            type="button"
            onClick={onDiscard}
            className="min-h-[44px] rounded-xl bg-red-600 text-white text-sm font-semibold"
          >
            放棄並離開
          </button>
        </div>
      </div>
    </div>
  );
};
