import React from 'react';
import type {
  ListsSubTab,
  PosterRecord,
  WishlistFormInput,
  WishlistItem,
} from '../types/poster';
import { ExchangeView } from './ExchangeView';
import { WishlistView } from './WishlistView';

interface ListsViewProps {
  uid: string;
  subTab: ListsSubTab;
  onChangeSubTab: (tab: ListsSubTab) => void;
  wishlist: WishlistItem[];
  loadingWishlist: boolean;
  posters: PosterRecord[];
  cinemaSuggestions: string[];
  isDark: boolean;
  onCreateWish: (input: WishlistFormInput) => Promise<void>;
  onUpdateWish: (item: WishlistItem, input: WishlistFormInput) => Promise<void>;
  onDeleteWish: (wishId: string) => Promise<void>;
  onConvertWish: (item: WishlistItem) => void;
  onSelectPoster: (poster: PosterRecord) => void;
  onToggleTrade: (poster: PosterRecord, forTrade: boolean, tradeNote: string) => Promise<void>;
}

export const ListsView: React.FC<ListsViewProps> = ({
  uid,
  subTab,
  onChangeSubTab,
  wishlist,
  loadingWishlist,
  posters,
  cinemaSuggestions,
  isDark,
  onCreateWish,
  onUpdateWish,
  onDeleteWish,
  onConvertWish,
  onSelectPoster,
  onToggleTrade,
}) => {
  const tradeCount = posters.filter((p) => p.forTrade).length;

  return (
    <div className="min-h-dvh pb-24 md:pb-12">
      <header className="sticky top-0 z-30 min-h-12 sm:min-h-14 pt-safe px-4 sm:px-6 flex items-center justify-between gap-3 bg-[#f6f5f0]/92 dark:bg-[#0c0d10]/92 backdrop-blur-md border-b border-black/10 dark:border-white/10">
        <h1 className="text-base sm:text-lg font-bold tracking-tight whitespace-nowrap shrink-0">
          {subTab === 'wishlist' ? '願望清單' : '交換清單'}
        </h1>

        <div className="flex items-center p-1 rounded-lg bg-black/6 dark:bg-white/8 shrink-0">
          <button
            type="button"
            onClick={() => onChangeSubTab('wishlist')}
            className={`min-h-[32px] px-3 rounded-md text-xs font-semibold transition-colors whitespace-nowrap tabular-nums ${
              subTab === 'wishlist'
                ? 'bg-white dark:bg-[#15171c] text-[#18181b] dark:text-[#f4f3ef] shadow-xs'
                : 'text-[#5b5b63] dark:text-[#a1a3ad]'
            }`}
          >
            願望 {wishlist.length}
          </button>
          <button
            type="button"
            onClick={() => onChangeSubTab('exchange')}
            className={`min-h-[32px] px-3 rounded-md text-xs font-semibold transition-colors whitespace-nowrap tabular-nums ${
              subTab === 'exchange'
                ? 'bg-white dark:bg-[#15171c] text-[#18181b] dark:text-[#f4f3ef] shadow-xs'
                : 'text-[#5b5b63] dark:text-[#a1a3ad]'
            }`}
          >
            交換 {tradeCount}
          </button>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 sm:px-6 pt-4">
        {subTab === 'wishlist' ? (
          <WishlistView
            items={wishlist}
            loading={loadingWishlist}
            cinemaSuggestions={cinemaSuggestions}
            onCreate={onCreateWish}
            onUpdate={onUpdateWish}
            onDelete={onDeleteWish}
            onConvertToPoster={onConvertWish}
          />
        ) : (
          <ExchangeView
            uid={uid}
            posters={posters}
            isDark={isDark}
            onSelectPoster={onSelectPoster}
            onToggleTrade={onToggleTrade}
          />
        )}
      </main>
    </div>
  );
};
