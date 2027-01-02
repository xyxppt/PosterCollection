import React, { useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  BarChart3,
  CheckCircle2,
  ChevronRight,
  CloudUpload,
  Download,
  Loader2,
  LogOut,
  Moon,
  Sun,
  Upload,
  WifiOff,
  X,
} from 'lucide-react';
import {
  exportFullBackup,
  importFullBackup,
  parseAndValidateBackup,
} from '../lib/backupService';
import { useBackHandler } from '../hooks/useBackHandler';
import { prefersReducedMotion } from '../hooks/useIntroPreference';
import type { BackupPayload, PosterRecord, WishlistItem } from '../types/poster';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsViewProps {
  user: User;
  posters: PosterRecord[];
  wishlist: WishlistItem[];
  isOnline: boolean;
  pendingCount: number;
  isDark: boolean;
  introEnabled: boolean;
  onToggleTheme: () => void;
  onToggleIntro: () => void;
  onSignOut: () => void;
  onOpenStats: () => void;
  onNotify: (msg: string) => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  user,
  posters,
  wishlist,
  isOnline,
  pendingCount,
  isDark,
  introEnabled,
  onToggleTheme,
  onToggleIntro,
  onSignOut,
  onOpenStats,
  onNotify,
}) => {
  const reducedMotion = prefersReducedMotion();
  const totalCopies = posters.reduce((sum, p) => sum + (p.quantity || 1), 0);
  const importInputRef = useRef<HTMLInputElement>(null);

  const [exporting, setExporting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [progressText, setProgressText] = useState<string | null>(null);
  const [backupError, setBackupError] = useState<string | null>(null);
  const [pendingImport, setPendingImport] = useState<BackupPayload | null>(null);
  const [overwriteMode, setOverwriteMode] = useState(false);

  useBackHandler(Boolean(pendingImport), () => {
    if (!importing) setPendingImport(null);
  });

  const handleExport = async () => {
    setBackupError(null);
    setExporting(true);
    setProgressText('準備匯出…');
    try {
      const fileName = await exportFullBackup(user.uid, posters, wishlist, (label) => {
        setProgressText(label);
      });
      onNotify(`已下載備份檔：${fileName}`);
    } catch (err) {
      setBackupError(err instanceof Error ? err.message : '匯出失敗，請稍後再試。');
    } finally {
      setExporting(false);
      setProgressText(null);
    }
  };

  const handleSelectImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBackupError(null);
    try {
      const parsed = await parseAndValidateBackup(file);
      if (parsed.posters.length === 0 && parsed.wishlist.length === 0) {
        setBackupError('備份檔中沒有可匯入的海報或願望清單紀錄。');
        return;
      }
      setOverwriteMode(false);
      setPendingImport(parsed);
    } catch (err) {
      setBackupError(err instanceof Error ? err.message : '讀取備份檔失敗。');
    }
  };

  const handleConfirmImport = async () => {
    if (!pendingImport) return;
    setBackupError(null);
    setImporting(true);
    setProgressText('準備匯入…');
    try {
      const summary = await importFullBackup(
        user.uid,
        pendingImport,
        posters,
        wishlist,
        overwriteMode,
        (label) => setProgressText(label),
      );
      setPendingImport(null);
      onNotify(
        `匯入完成：海報 ${summary.importedPosters} 筆（略過 ${summary.skippedPosters}）、願望 ${summary.importedWishlist} 筆`,
      );
    } catch (err) {
      setBackupError(err instanceof Error ? err.message : '匯入失敗，請稍後再試。');
    } finally {
      setImporting(false);
      setProgressText(null);
    }
  };

  return (
    <div className="min-h-dvh pb-24 md:pb-12">
      <input
        ref={importInputRef}
        type="file"
        accept="application/json,.json"
        className="hidden"
        onChange={handleSelectImportFile}
      />

      <header className="sticky top-0 z-30 min-h-12 sm:min-h-14 pt-safe px-4 sm:px-6 flex items-center bg-[#f6f5f0]/92 dark:bg-[#0c0d10]/92 backdrop-blur-md border-b border-black/10 dark:border-white/10">
        <h1 className="text-base sm:text-lg font-bold tracking-tight">我的與設定</h1>
      </header>

      <main className="max-w-2xl mx-auto px-4 sm:px-6 pt-5 space-y-5">
        {/* Account */}
        <section className="rounded-2xl bg-white dark:bg-[#15171c] border border-black/10 dark:border-white/10 p-5">
          <div className="flex items-center gap-4">
            {user.photoURL ? (
              <img
                src={user.photoURL}
                alt={user.displayName || '使用者頭像'}
                referrerPolicy="no-referrer"
                className="w-12 h-12 rounded-full object-cover shrink-0 border border-black/10 dark:border-white/10"
              />
            ) : (
              <div className="w-12 h-12 rounded-full bg-[#9a6d14]/15 dark:bg-[#d9a441]/20 flex items-center justify-center text-base font-bold text-[#9a6d14] dark:text-[#d9a441] shrink-0">
                {(user.displayName || user.email || 'U').slice(0, 1).toUpperCase()}
              </div>
            )}
            <div className="flex-1 min-w-0">
              <p className="text-base font-semibold truncate">
                {user.displayName || 'Google 使用者'}
              </p>
              <p className="text-xs text-[#5b5b63] dark:text-[#a1a3ad] truncate">
                {user.email}
              </p>
            </div>
          </div>

          <div className="mt-4 pt-4 border-t border-black/10 dark:border-white/10 flex items-center justify-between gap-4 text-sm">
            <span className="text-[#5b5b63] dark:text-[#a1a3ad]">目前收藏</span>
            <span className="font-semibold tabular-nums">
              {posters.length} 筆 · {totalCopies} 張
            </span>
          </div>

          <button
            type="button"
            onClick={onOpenStats}
            className="mt-4 w-full min-h-[46px] px-4 flex items-center justify-between rounded-xl bg-black/5 dark:bg-white/8 text-sm font-medium hover:bg-black/8 dark:hover:bg-white/12 transition-colors"
          >
            <span className="inline-flex items-center gap-2.5">
              <BarChart3 className="w-4 h-4 text-[#9a6d14] dark:text-[#d9a441]" />
              <span>檢視收藏統計</span>
            </span>
            <ChevronRight className="w-4 h-4 text-[#5b5b63] dark:text-[#a1a3ad]" />
          </button>

          <button
            type="button"
            onClick={onSignOut}
            className="mt-3 w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-black/12 dark:border-white/12 text-sm font-medium hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
          >
            <LogOut className="w-4 h-4" />
            <span>登出帳號</span>
          </button>
        </section>

        {/* Backup Export & Import */}
        <section className="rounded-2xl bg-white dark:bg-[#15171c] border border-black/10 dark:border-white/10 p-5 space-y-4">
          <div>
            <h2 className="text-sm font-semibold">含照片的備份與還原</h2>
            <p className="text-xs text-[#5b5b63] dark:text-[#a1a3ad] mt-1 leading-relaxed">
              匯出單一 JSON 備份檔，完整包含海報紀錄、願望清單與已壓縮的海報及票根照片。
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={exporting || importing || (posters.length === 0 && wishlist.length === 0)}
              onClick={handleExport}
              className="min-h-[46px] px-4 inline-flex items-center justify-center gap-2 rounded-xl bg-[#9a6d14] dark:bg-[#d9a441] text-white dark:text-[#0c0d10] text-sm font-semibold disabled:opacity-50 active:scale-[0.98] transition-transform"
            >
              {exporting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Download className="w-4 h-4" />
              )}
              <span>匯出備份檔</span>
            </button>

            <button
              type="button"
              disabled={exporting || importing}
              onClick={() => importInputRef.current?.click()}
              className="min-h-[46px] px-4 inline-flex items-center justify-center gap-2 rounded-xl border border-black/15 dark:border-white/15 text-sm font-medium disabled:opacity-50 hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
            >
              {importing ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Upload className="w-4 h-4" />
              )}
              <span>匯入備份檔</span>
            </button>
          </div>

          {progressText && (
            <p className="text-xs text-[#9a6d14] dark:text-[#d9a441] tabular-nums">
              {progressText}
            </p>
          )}
          {backupError && (
            <p role="alert" className="text-xs text-red-700 dark:text-red-400">
              {backupError}
            </p>
          )}
        </section>

        {/* Sync Status */}
        <section className="rounded-2xl bg-white dark:bg-[#15171c] border border-black/10 dark:border-white/10 p-5 space-y-2">
          <h2 className="text-sm font-semibold">雲端同步狀態</h2>
          <div className="flex items-center gap-2.5 text-sm pt-1">
            {!isOnline ? (
              <>
                <WifiOff className="w-4 h-4 text-[#9a6d14] dark:text-[#d9a441] shrink-0" />
                <span>目前為離線模式，變更將於連線後自動同步。</span>
              </>
            ) : pendingCount > 0 ? (
              <>
                <CloudUpload className="w-4 h-4 text-[#9a6d14] dark:text-[#d9a441] shrink-0" />
                <span className="tabular-nums">正在同步 {pendingCount} 筆變更至雲端…</span>
              </>
            ) : (
              <>
                <CheckCircle2 className="w-4 h-4 text-[#9a6d14] dark:text-[#d9a441] shrink-0" />
                <span>已與雲端同步完成</span>
              </>
            )}
          </div>
          <p className="text-xs text-[#5b5b63] dark:text-[#a1a3ad] leading-relaxed">
            海報文字資料與壓縮後的照片分開存放於你的私人 Firestore 資料庫中，不使用 Cloud Storage。
          </p>
        </section>

        {/* Appearance & Install */}
        <section className="rounded-2xl bg-white dark:bg-[#15171c] border border-black/10 dark:border-white/10 divide-y divide-black/10 dark:divide-white/10">
          <div className="p-5 flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-semibold">外觀主題</p>
              <p className="text-xs text-[#5b5b63] dark:text-[#a1a3ad] mt-0.5">
                {isDark ? '深色模式（適合海報展示）' : '淺色模式'}
              </p>
            </div>
            <button
              type="button"
              onClick={onToggleTheme}
              className="min-h-[44px] px-4 inline-flex items-center gap-2 rounded-xl bg-black/5 dark:bg-white/10 text-xs font-semibold whitespace-nowrap shrink-0"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              <span>{isDark ? '切到淺色' : '切到深色'}</span>
            </button>
          </div>

          <div className="p-5 flex items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="text-sm font-semibold">開場動畫</p>
              <p className="text-xs text-[#5b5b63] dark:text-[#a1a3ad] mt-0.5 leading-relaxed">
                {reducedMotion
                  ? '系統已開啟「減少動態效果」，啟動時不會播放'
                  : introEnabled
                    ? '每次開啟 app 時播放一次（點擊可跳過）'
                    : '已關閉開場動畫'}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={introEnabled}
              aria-label="切換開場動畫"
              onClick={onToggleIntro}
              className={`relative w-12 h-7 rounded-full transition-colors shrink-0 ${
                introEnabled
                  ? 'bg-[#9a6d14] dark:bg-[#d9a441]'
                  : 'bg-black/20 dark:bg-white/20'
              }`}
            >
              <span
                className={`absolute top-1 left-1 w-5 h-5 rounded-full bg-white dark:bg-[#0c0d10] shadow-xs transition-transform ${
                  introEnabled ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          <div className="p-5 space-y-3">
            <div>
              <p className="text-sm font-semibold">安裝為桌面應用程式</p>
              <p className="text-xs text-[#5b5b63] dark:text-[#a1a3ad] mt-0.5">
                加入主畫面後可全螢幕開啟並支援離線瀏覽。
              </p>
            </div>
            <PWAInstallButton />
          </div>
        </section>
      </main>

      {/* Import Confirmation Modal */}
      {pendingImport && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-xs p-0 sm:p-4 animate-fade-in"
          onClick={() => !importing && setPendingImport(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#15171c] p-6 pb-safe border-t sm:border border-black/10 dark:border-white/10 space-y-4 animate-slide-up"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold">確認匯入備份檔</h3>
              <button
                type="button"
                aria-label="關閉"
                disabled={importing}
                onClick={() => setPendingImport(null)}
                className="min-h-[40px] min-w-[40px] -mr-2 flex items-center justify-center rounded-full text-[#5b5b63] dark:text-[#a1a3ad]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="rounded-xl bg-black/5 dark:bg-white/6 p-3.5 text-sm space-y-1 tabular-nums">
              <p>海報紀錄：{pendingImport.posters.length} 筆</p>
              <p>壓縮照片：{pendingImport.media.length} 張</p>
              <p>願望清單：{pendingImport.wishlist.length} 筆</p>
            </div>

            <div className="space-y-2 text-xs">
              <label className="flex items-start gap-2.5 cursor-pointer py-1">
                <input
                  type="radio"
                  name="import-mode"
                  checked={!overwriteMode}
                  onChange={() => setOverwriteMode(false)}
                  className="mt-0.5 accent-[#9a6d14] dark:accent-[#d9a441]"
                />
                <span>
                  <strong className="block text-sm font-medium">合併匯入（建議）</strong>
                  <span className="text-[#5b5b63] dark:text-[#a1a3ad]">
                    保留現有紀錄，只新增尚未存在的海報與願望。
                  </span>
                </span>
              </label>

              <label className="flex items-start gap-2.5 cursor-pointer py-1">
                <input
                  type="radio"
                  name="import-mode"
                  checked={overwriteMode}
                  onChange={() => setOverwriteMode(true)}
                  className="mt-0.5 accent-[#9a6d14] dark:accent-[#d9a441]"
                />
                <span>
                  <strong className="block text-sm font-medium">覆蓋相同 ID 的紀錄</strong>
                  <span className="text-[#5b5b63] dark:text-[#a1a3ad]">
                    使用備份檔內容覆蓋同 ID 的舊資料與照片。
                  </span>
                </span>
              </label>
            </div>

            {progressText && (
              <p className="text-xs text-[#9a6d14] dark:text-[#d9a441] tabular-nums">
                {progressText}
              </p>
            )}

            <div className="flex gap-3 pt-1">
              <button
                type="button"
                disabled={importing}
                onClick={() => setPendingImport(null)}
                className="flex-1 min-h-[44px] rounded-xl bg-black/5 dark:bg-white/10 text-sm font-medium"
              >
                取消
              </button>
              <button
                type="button"
                disabled={importing}
                onClick={handleConfirmImport}
                className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#9a6d14] dark:bg-[#d9a441] text-white dark:text-[#0c0d10] text-sm font-semibold disabled:opacity-60"
              >
                {importing && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>開始匯入</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
