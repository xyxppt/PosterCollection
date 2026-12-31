import React from 'react';
import { RefreshCw } from 'lucide-react';
import { FIREBASE_PROJECT_ID, FIRESTORE_DATABASE_ID } from '../lib/firebase';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
  isQuotaExceeded: boolean;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = {
      hasError: false,
      message: '',
      isQuotaExceeded: false,
    };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    const raw = error?.message || '';
    const isQuota = raw.toLowerCase().includes('quota exceeded');
    let friendly = '發生未預期的錯誤，請重新整理頁面。';

    if (isQuota) {
      friendly = '今日資料庫免費額度已達上限，將於太平洋時間午夜重置。';
    } else {
      try {
        const parsed = JSON.parse(raw);
        if (parsed?.error) {
          friendly = `資料讀取或寫入失敗：${parsed.error}`;
        }
      } catch {
        if (raw) friendly = raw;
      }
    }

    return {
      hasError: true,
      message: friendly,
      isQuotaExceeded: isQuota,
    };
  }

  render() {
    if (this.state.hasError) {
      const upgradeUrl = `https://console.firebase.google.com/project/${FIREBASE_PROJECT_ID}/firestore/databases/${FIRESTORE_DATABASE_ID}/data?openUpgradeDialog=true`;
      return (
        <div className="min-h-dvh flex items-center justify-center p-6 bg-[#f6f5f0] dark:bg-[#0c0d10] text-[#18181b] dark:text-[#f4f3ef]">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#15171c] p-6 border border-black/10 dark:border-white/10">
            <h1 className="text-lg font-semibold">應用程式暫時無法使用</h1>
            <p className="mt-2 text-sm text-[#5b5b63] dark:text-[#a1a3ad] leading-relaxed">
              {this.state.message}
            </p>
            {this.state.isQuotaExceeded && (
              <a
                href={upgradeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-4 inline-flex items-center justify-center text-sm font-medium text-[#9a6d14] dark:text-[#d9a441] underline underline-offset-4"
              >
                前往 Firebase 主控台查看額度
              </a>
            )}
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-6 w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#9a6d14] dark:bg-[#d9a441] text-white dark:text-[#0c0d10] text-sm font-semibold px-4 py-2.5 active:scale-[0.98] transition-transform"
            >
              <RefreshCw className="w-4 h-4" />
              重新載入
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
