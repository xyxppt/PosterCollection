import React, { useState } from 'react';
import { Check, Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'default' | 'compact';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = 'default' }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    if (variant === 'compact') return null;
    return (
      <div className="inline-flex items-center gap-2 text-sm text-[#5b5b63] dark:text-[#a1a3ad]">
        <Check className="w-4 h-4 text-[#9a6d14] dark:text-[#d9a441]" />
        <span>已安裝到主畫面</span>
      </div>
    );
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={
          variant === 'compact'
            ? 'min-h-[40px] inline-flex items-center gap-1.5 rounded-lg bg-[#9a6d14] dark:bg-[#d9a441] px-3 py-1.5 text-xs font-semibold text-white dark:text-[#0c0d10] whitespace-nowrap shrink-0 active:scale-[0.98] transition-transform'
            : 'min-h-[44px] w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-[#9a6d14] dark:bg-[#d9a441] px-5 py-2.5 text-sm font-semibold text-white dark:text-[#0c0d10] whitespace-nowrap shrink-0 active:scale-[0.98] transition-transform'
        }
      >
        <Download className="w-4 h-4" />
        <span>安裝到主畫面</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={
            variant === 'compact'
              ? 'min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border border-black/15 dark:border-white/15 px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0'
              : 'min-h-[44px] w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl border border-black/15 dark:border-white/15 px-5 py-2.5 text-sm font-medium whitespace-nowrap shrink-0'
          }
        >
          <Share className="w-4 h-4" />
          <span>加入主畫面說明</span>
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs p-0 sm:p-4 animate-fade-in"
            onClick={() => setShowIOSGuide(false)}
          >
            <div
              className="w-full sm:max-w-sm rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#15171c] p-6 pb-safe border-t sm:border border-black/10 dark:border-white/10 animate-slide-up"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-4">
                <h3 className="text-base font-semibold">在 iPhone / iPad 安裝</h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="關閉"
                  className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-full text-[#5b5b63] dark:text-[#a1a3ad] hover:bg-black/5 dark:hover:bg-white/5"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <ol className="mt-3 space-y-2.5 text-sm text-[#5b5b63] dark:text-[#a1a3ad] leading-relaxed">
                <li>1. 點擊 Safari 工具列的「分享」按鈕。</li>
                <li>2. 向下滑動並選擇「加入主畫面」。</li>
                <li>3. 點擊右上角「新增」即可像 App 一樣開啟。</li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full min-h-[44px] rounded-xl bg-[#18181b] dark:bg-[#f4f3ef] text-white dark:text-[#0c0d10] text-sm font-semibold"
              >
                知道了
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  if (variant === 'compact') return null;

  return (
    <p className="text-xs text-[#5b5b63] dark:text-[#a1a3ad] leading-relaxed">
      在 Android Chrome 中開啟選單（⋮），選擇「安裝應用程式」或「加到主畫面」即可安裝。
    </p>
  );
};
