import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Link2,
  Loader2,
  Nfc,
  RefreshCw,
  Share2,
  ShieldCheck,
  X,
} from 'lucide-react';
import { buildAlbumShareUrl } from '../lib/shareUrl';
import {
  isWebNfcSupported,
  mapNfcErrorMessage,
  scanBeforeWriteUrl,
  writeUrlRecord,
} from '../lib/webNfc';
import { useBackHandler } from '../hooks/useBackHandler';
import type { AlbumRecord } from '../types/poster';

interface AlbumShareSheetProps {
  album: AlbumRecord;
  isOnline: boolean;
  onClose: () => void;
  onEnableShare: () => Promise<string>;
  onDisableShare: () => Promise<void>;
  onSyncNow: () => Promise<void>;
  onNotify: (msg: string) => void;
}

type NfcStatus =
  | { kind: 'idle' }
  | { kind: 'scanning' }
  | { kind: 'confirm_overwrite'; preview: string }
  | { kind: 'writing' }
  | { kind: 'success' }
  | { kind: 'error'; message: string };

export const AlbumShareSheet: React.FC<AlbumShareSheetProps> = ({
  album,
  isOnline,
  onClose,
  onEnableShare,
  onDisableShare,
  onSyncNow,
  onNotify,
}) => {
  const [toggling, setToggling] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [copied, setCopied] = useState(false);
  const [confirmDisable, setConfirmDisable] = useState(false);
  const [nfcStatus, setNfcStatus] = useState<NfcStatus>({ kind: 'idle' });
  const abortRef = useRef<AbortController | null>(null);

  const nfcSupported = isWebNfcSupported();
  const canSystemShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const shareUrl =
    album.shareEnabled && album.shareCode
      ? buildAlbumShareUrl(album.shareCode)
      : '';

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const cancelNfc = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setNfcStatus({ kind: 'idle' });
  };

  useBackHandler(true, () => {
    if (confirmDisable) {
      setConfirmDisable(false);
      return;
    }
    if (nfcStatus.kind !== 'idle') {
      cancelNfc();
      return;
    }
    cancelNfc();
    onClose();
  });

  const handleToggle = async () => {
    if (toggling) return;
    if (!isOnline) {
      onNotify('需要連線才能開啟或關閉公開分享');
      return;
    }

    if (album.shareEnabled) {
      setConfirmDisable(true);
      return;
    }

    setToggling(true);
    try {
      await onEnableShare();
      setNfcStatus({ kind: 'idle' });
      onNotify('已開啟公開分享並建立唯讀連結');
    } catch (err) {
      const msg = err instanceof Error ? err.message : '開啟分享失敗';
      onNotify(msg);
    } finally {
      setToggling(false);
    }
  };

  const handleConfirmDisable = async () => {
    if (toggling) return;
    setConfirmDisable(false);
    cancelNfc();
    setToggling(true);
    try {
      await onDisableShare();
      onNotify('已關閉分享，舊連結已立即失效');
    } catch (err) {
      const msg = err instanceof Error ? err.message : '關閉分享失敗';
      onNotify(msg);
    } finally {
      setToggling(false);
    }
  };

  const handleCopy = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      onNotify('已複製唯讀分享連結');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      onNotify('無法自動複製，請長按網址欄位複製');
    }
  };

  const handleSystemShare = async () => {
    if (!shareUrl || !canSystemShare) return;
    try {
      await navigator.share({
        title: album.title,
        text: album.description || `來看看我的「${album.title}」海報冊收藏`,
        url: shareUrl,
      });
    } catch (err) {
      const name = (err as { name?: string })?.name;
      if (name !== 'AbortError') {
        onNotify('無法開啟系統分享，請改用複製連結');
      }
    }
  };

  const handleSync = async () => {
    if (syncing || !album.shareEnabled) return;
    if (!isOnline) {
      onNotify('需要連線才能同步公開副本');
      return;
    }
    setSyncing(true);
    try {
      await onSyncNow();
      onNotify('已同步公開海報冊副本');
    } catch {
      onNotify('同步失敗，請稍後再試');
    } finally {
      setSyncing(false);
    }
  };

  const handleStartNfc = async () => {
    if (!shareUrl || !nfcSupported) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setNfcStatus({ kind: 'scanning' });

    try {
      const result = await scanBeforeWriteUrl(
        shareUrl,
        controller.signal,
        (info) => {
          setNfcStatus({ kind: 'confirm_overwrite', preview: info.preview });
        },
      );
      if (result === 'written') {
        setNfcStatus({ kind: 'success' });
        onNotify('NFC 標籤寫入成功');
      }
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') {
        setNfcStatus({ kind: 'idle' });
      } else {
        setNfcStatus({
          kind: 'error',
          message: err instanceof Error && err.message.startsWith('無法')
            ? err.message
            : mapNfcErrorMessage(err),
        });
      }
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
    }
  };

  const handleConfirmOverwriteNfc = async () => {
    if (!shareUrl || !nfcSupported) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setNfcStatus({ kind: 'writing' });

    try {
      await writeUrlRecord(shareUrl, controller.signal);
      setNfcStatus({ kind: 'success' });
      onNotify('NFC 標籤覆寫成功');
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') {
        setNfcStatus({ kind: 'idle' });
      } else {
        setNfcStatus({ kind: 'error', message: mapNfcErrorMessage(err) });
      }
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="海報冊分享設定"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs animate-fade-in"
      onClick={() => {
        cancelNfc();
        onClose();
      }}
    >
      <div
        className="w-full sm:max-w-md max-h-[88dvh] overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#15171c] border-t sm:border border-black/10 dark:border-white/10 p-5 sm:p-6 pb-safe space-y-5 animate-slide-up"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-base font-bold tracking-tight truncate">
              分享海報冊
            </h2>
            <p className="text-xs text-[#5b5b63] dark:text-[#a1a3ad] truncate mt-0.5">
              {album.title}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              cancelNfc();
              onClose();
            }}
            aria-label="關閉分享設定"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full hover:bg-black/6 dark:hover:bg-white/8 shrink-0 -mr-1 -mt-1"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Share Toggle */}
        <div className="flex items-center justify-between gap-4 rounded-xl bg-[#f6f5f0] dark:bg-[#0c0d10] border border-black/8 dark:border-white/10 p-4">
          <div className="min-w-0">
            <p className="text-sm font-semibold">開啟公開唯讀分享</p>
            <p className="text-xs text-[#5b5b63] dark:text-[#a1a3ad] mt-0.5">
              {album.shareEnabled
                ? '訪客不用登入即可透過連結瀏覽'
                : '預設關閉，僅你本人能看到'}
            </p>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={album.shareEnabled}
            disabled={toggling}
            onClick={handleToggle}
            className={`relative w-12 h-7 rounded-full transition-colors shrink-0 disabled:opacity-60 ${
              album.shareEnabled
                ? 'bg-[#9a6d14] dark:bg-[#d9a441]'
                : 'bg-black/20 dark:bg-white/20'
            }`}
          >
            <span
              className={`absolute top-1 left-1 w-5 h-5 rounded-full bg-white dark:bg-[#0c0d10] shadow-xs transition-transform flex items-center justify-center ${
                album.shareEnabled ? 'translate-x-5' : 'translate-x-0'
              }`}
            >
              {toggling && <Loader2 className="w-3 h-3 animate-spin text-[#5b5b63]" />}
            </span>
          </button>
        </div>

        {/* Privacy Notice */}
        <div className="flex items-start gap-2.5 rounded-xl bg-[#9a6d14]/8 dark:bg-[#d9a441]/10 border border-[#9a6d14]/20 dark:border-[#d9a441]/25 p-3.5 text-xs leading-relaxed text-[#5b440e] dark:text-[#f0d08a]">
          <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">公開副本內容限制</p>
            <p className="mt-0.5 opacity-90">
              僅複製並公開：<strong>海報照片、片名、版本、尺寸</strong>。不會包含花費、收納位置、心得、同行的人、取得日期、影城、票根與任何帳號資料。
            </p>
          </div>
        </div>

        {/* Share URL & Actions (when enabled) */}
        {album.shareEnabled && shareUrl && (
          <div className="space-y-3">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#5b5b63] dark:text-[#a1a3ad] flex items-center gap-1.5">
                <Link2 className="w-3.5 h-3.5" />
                唯讀分享連結
              </label>
              <input
                type="text"
                readOnly
                value={shareUrl}
                onFocus={(e) => e.currentTarget.select()}
                className="w-full min-h-[42px] px-3 rounded-xl text-xs bg-[#f6f5f0] dark:bg-[#0c0d10] border border-black/10 dark:border-white/12 text-[#18181b] dark:text-[#f4f3ef] select-all"
              />
            </div>

            <div className={`grid gap-2.5 ${canSystemShare ? 'grid-cols-2' : 'grid-cols-1'}`}>
              <button
                type="button"
                onClick={handleCopy}
                className="min-h-[44px] px-3 rounded-xl bg-[#9a6d14] dark:bg-[#d9a441] text-white dark:text-[#0c0d10] text-sm font-semibold flex items-center justify-center gap-2 active:scale-[0.98] transition-transform"
              >
                {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                <span>{copied ? '已複製' : '複製連結'}</span>
              </button>

              {canSystemShare && (
                <button
                  type="button"
                  onClick={handleSystemShare}
                  className="min-h-[44px] px-3 rounded-xl border border-black/12 dark:border-white/15 bg-white dark:bg-[#1e2129] text-sm font-semibold flex items-center justify-center gap-2 active:scale-[0.98] transition-transform"
                >
                  <Share2 className="w-4 h-4" />
                  <span>系統分享</span>
                </button>
              )}
            </div>

            {/* Web NFC Section (completely hidden when unsupported) */}
            {nfcSupported && (
              <div className="pt-2 border-t border-black/8 dark:border-white/10 space-y-2.5">
                {nfcStatus.kind === 'idle' && (
                  <button
                    type="button"
                    onClick={handleStartNfc}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-[#9a6d14]/40 dark:border-[#d9a441]/45 text-[#9a6d14] dark:text-[#d9a441] text-sm font-semibold flex items-center justify-center gap-2 hover:bg-[#9a6d14]/6 dark:hover:bg-[#d9a441]/10 transition-colors"
                  >
                    <Nfc className="w-4 h-4" />
                    <span>寫入 NFC 標籤</span>
                  </button>
                )}

                {nfcStatus.kind === 'scanning' && (
                  <div className="rounded-xl bg-[#f6f5f0] dark:bg-[#0c0d10] border border-[#9a6d14]/35 dark:border-[#d9a441]/35 p-4 text-center space-y-2.5">
                    <div className="flex items-center justify-center gap-2 text-[#9a6d14] dark:text-[#d9a441] text-sm font-semibold">
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>請將手機背面靠近 NFC 標籤…</span>
                    </div>
                    <p className="text-xs text-[#5b5b63] dark:text-[#a1a3ad]">
                      會先檢查標籤是否已有內容，不會鎖定標籤
                    </p>
                    <button
                      type="button"
                      onClick={cancelNfc}
                      className="min-h-[38px] px-4 rounded-lg border border-black/15 dark:border-white/15 text-xs font-medium"
                    >
                      取消
                    </button>
                  </div>
                )}

                {nfcStatus.kind === 'confirm_overwrite' && (
                  <div className="rounded-xl bg-amber-500/10 border border-amber-500/35 p-4 space-y-3">
                    <div className="flex items-start gap-2 text-amber-800 dark:text-amber-300">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                      <div className="text-xs leading-relaxed">
                        <p className="font-semibold text-sm">此 NFC 標籤已有內容，確定要覆寫嗎？</p>
                        {nfcStatus.preview && (
                          <p className="mt-1 opacity-85 break-all">目前內容：{nfcStatus.preview}</p>
                        )}
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={cancelNfc}
                        className="min-h-[40px] rounded-lg border border-black/15 dark:border-white/15 text-xs font-semibold"
                      >
                        取消
                      </button>
                      <button
                        type="button"
                        onClick={handleConfirmOverwriteNfc}
                        className="min-h-[40px] rounded-lg bg-[#9a6d14] dark:bg-[#d9a441] text-white dark:text-[#0c0d10] text-xs font-semibold"
                      >
                        確定覆寫
                      </button>
                    </div>
                  </div>
                )}

                {nfcStatus.kind === 'writing' && (
                  <div className="rounded-xl bg-[#f6f5f0] dark:bg-[#0c0d10] border border-[#9a6d14]/35 dark:border-[#d9a441]/35 p-4 text-center space-y-2.5">
                    <div className="flex items-center justify-center gap-2 text-[#9a6d14] dark:text-[#d9a441] text-sm font-semibold">
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>請再次貼近 NFC 標籤以完成寫入…</span>
                    </div>
                    <button
                      type="button"
                      onClick={cancelNfc}
                      className="min-h-[38px] px-4 rounded-lg border border-black/15 dark:border-white/15 text-xs font-medium"
                    >
                      取消
                    </button>
                  </div>
                )}

                {nfcStatus.kind === 'success' && (
                  <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 p-3.5 flex items-center justify-between gap-2 text-emerald-800 dark:text-emerald-300">
                    <div className="flex items-center gap-2 text-xs font-semibold">
                      <Check className="w-4 h-4 shrink-0" />
                      <span>已成功寫入唯讀連結（未鎖定標籤）</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setNfcStatus({ kind: 'idle' })}
                      className="text-xs underline shrink-0"
                    >
                      再寫一張
                    </button>
                  </div>
                )}

                {nfcStatus.kind === 'error' && (
                  <div className="rounded-xl bg-red-500/10 border border-red-500/30 p-3.5 space-y-2 text-red-700 dark:text-red-300">
                    <p className="text-xs leading-relaxed">{nfcStatus.message}</p>
                    <button
                      type="button"
                      onClick={handleStartNfc}
                      className="min-h-[34px] px-3 rounded-lg bg-red-500/15 text-xs font-semibold"
                    >
                      重試
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Manual sync button */}
            <button
              type="button"
              onClick={handleSync}
              disabled={syncing || !isOnline}
              className="w-full min-h-[40px] px-3 rounded-xl text-xs font-medium text-[#5b5b63] dark:text-[#a1a3ad] hover:bg-black/5 dark:hover:bg-white/6 flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
              <span>{syncing ? '正在同步公開副本…' : '立即同步公開副本'}</span>
            </button>
          </div>
        )}

        {/* Confirm Disable Share */}
        {confirmDisable && (
          <div className="rounded-xl bg-red-500/8 border border-red-500/25 p-4 space-y-3">
            <p className="text-xs leading-relaxed text-red-700 dark:text-red-300">
              關閉分享後，系統會立即刪除公開副本，原本的分享連結與寫入的 NFC 標籤都會<strong>立即失效</strong>。
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setConfirmDisable(false)}
                className="min-h-[40px] rounded-lg border border-black/15 dark:border-white/15 text-xs font-semibold"
              >
                保留分享
              </button>
              <button
                type="button"
                onClick={handleConfirmDisable}
                className="min-h-[40px] rounded-lg bg-red-600 text-white text-xs font-semibold"
              >
                確定關閉
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
