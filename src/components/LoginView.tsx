import React from 'react';
import { Cloud, Loader2, Moon, Sun, WifiOff } from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton';

interface LoginViewProps {
  onSignIn: () => void;
  signingIn: boolean;
  error: string | null;
  isDark: boolean;
  onToggleTheme: () => void;
}

export const LoginView: React.FC<LoginViewProps> = ({
  onSignIn,
  signingIn,
  error,
  isDark,
  onToggleTheme,
}) => {
  return (
    <div className="min-h-dvh flex flex-col bg-[#f6f5f0] dark:bg-[#0c0d10] text-[#18181b] dark:text-[#f4f3ef]">
      <header className="flex items-center justify-between px-5 sm:px-8 min-h-14 pt-safe">
        <span className="text-base font-bold tracking-tight whitespace-nowrap shrink-0">
          影藏海報
        </span>
        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={isDark ? '切換為淺色模式' : '切換為深色模式'}
          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full text-[#5b5b63] dark:text-[#a1a3ad] hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
        >
          {isDark ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
        </button>
      </header>

      <main className="flex-1 flex items-center justify-center px-6 py-10">
        <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          {/* Editorial poster-frame showcase */}
          <div className="lg:col-span-5 flex justify-center">
            <div className="w-52 sm:w-64 aspect-[2/3] rounded-2xl bg-[#15171c] border border-[#d9a441]/50 p-3.5 shadow-2xl shadow-black/25 dark:shadow-black/60 flex flex-col">
              <div className="flex-1 rounded-lg bg-[#20242e] relative overflow-hidden flex items-end">
                <svg
                  viewBox="0 0 216 236"
                  className="w-full h-full"
                  aria-hidden="true"
                >
                  <circle cx="150" cy="68" r="26" fill="#f4f3ef" opacity="0.92" />
                  <path
                    d="M0 172L68 112L120 158L160 122L216 172V236H0V172Z"
                    fill="#d9a441"
                    opacity="0.28"
                  />
                  <path
                    d="M0 190L68 132L120 176L160 142L216 190V236H0V190Z"
                    fill="#d9a441"
                    opacity="0.88"
                  />
                </svg>
              </div>
              <div className="pt-3.5 space-y-1.5">
                <div className="h-3.5 w-3/5 rounded-full bg-[#f4f3ef]/90" />
                <div className="h-2.5 w-2/5 rounded-full bg-[#d9a441]/75" />
              </div>
            </div>
          </div>

          {/* Auth & value panel */}
          <div className="lg:col-span-7 text-center lg:text-left">
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight leading-tight text-balance">
              把每一張戲院海報與特典，安靜地收進口袋。
            </h1>
            <p className="mt-4 text-sm sm:text-base text-[#5b5b63] dark:text-[#a1a3ad] leading-relaxed max-w-xl mx-auto lg:mx-0">
              專為手機收藏設計的海報牆。支援拍照壓縮存放、離線隨時查閱，並在連線後自動同步到你的 Google 帳號。
            </p>

            <div className="mt-7 flex flex-col sm:flex-row items-center gap-3 justify-center lg:justify-start">
              <button
                type="button"
                onClick={onSignIn}
                disabled={signingIn}
                className="w-full sm:w-auto min-h-[48px] inline-flex items-center justify-center gap-3 rounded-xl bg-[#9a6d14] dark:bg-[#d9a441] px-6 py-3 text-sm font-semibold text-white dark:text-[#0c0d10] disabled:opacity-60 active:scale-[0.98] transition-transform whitespace-nowrap shrink-0"
              >
                {signingIn ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>登入中…</span>
                  </>
                ) : (
                  <>
                    <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
                      <path
                        fill="currentColor"
                        d="M21.35 11.1h-9.18v2.73h5.27c-.23 1.47-1.69 4.3-5.27 4.3-3.17 0-5.76-2.62-5.76-5.85s2.59-5.85 5.76-5.85c1.81 0 3.02.77 3.71 1.43l2.53-2.44C16.79 3.91 14.69 3 12.17 3 7.1 3 3 7.08 3 12.28s4.1 9.28 9.17 9.28c5.29 0 8.81-3.72 8.81-8.95 0-.6-.06-1.06-.15-1.51z"
                      />
                    </svg>
                    <span>使用 Google 帳號登入</span>
                  </>
                )}
              </button>

              <PWAInstallButton variant="compact" />
            </div>

            {error && (
              <p
                role="alert"
                className="mt-4 text-sm text-red-700 dark:text-red-400"
              >
                {error}
              </p>
            )}

            <div className="mt-8 pt-6 border-t border-black/10 dark:border-white/10 grid grid-cols-1 sm:grid-cols-2 gap-4 text-left max-w-xl mx-auto lg:mx-0">
              <div className="flex items-start gap-3">
                <WifiOff className="w-4 h-4 mt-0.5 text-[#9a6d14] dark:text-[#d9a441] shrink-0" />
                <div>
                  <p className="text-sm font-semibold">離線瀏覽與紀錄</p>
                  <p className="text-xs text-[#5b5b63] dark:text-[#a1a3ad] mt-0.5">
                    在地下影城沒訊號時也能查海報或先拍照存檔。
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Cloud className="w-4 h-4 mt-0.5 text-[#9a6d14] dark:text-[#d9a441] shrink-0" />
                <div>
                  <p className="text-sm font-semibold">私人加密隔離存放</p>
                  <p className="text-xs text-[#5b5b63] dark:text-[#a1a3ad] mt-0.5">
                    每筆資料與照片僅限你本人 Google 帳號讀寫。
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
