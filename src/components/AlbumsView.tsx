import React, { useMemo, useState } from 'react';
import { BookOpen, Globe, Lock, Plus } from 'lucide-react';
import { computeOwnerAlbumSummary, formatDateRangeLabel } from '../lib/albumSummary';
import {
  type AlbumFormInput,
  type AlbumRecord,
  type PosterRecord,
} from '../types/poster';
import { AlbumCreateModal } from './AlbumCreateModal';
import { MediaImage } from './MediaImage';

interface AlbumsViewProps {
  uid: string;
  albums: AlbumRecord[];
  posters: PosterRecord[];
  loading: boolean;
  onCreateAlbum: (input: AlbumFormInput, initialPosterIds: string[]) => Promise<void>;
  onSelectAlbum: (album: AlbumRecord) => void;
  onNotify: (msg: string) => void;
}

export const AlbumsView: React.FC<AlbumsViewProps> = ({
  uid,
  albums,
  posters,
  loading,
  onCreateAlbum,
  onSelectAlbum,
  onNotify,
}) => {
  const [showCreate, setShowCreate] = useState(false);

  const postersById = useMemo(
    () => new Map(posters.map((p) => [p.id, p])),
    [posters],
  );

  const albumCountByPosterId = useMemo(() => {
    const counts = new Map<string, number>();
    for (const album of albums) {
      const seen = new Set(album.posterIds);
      for (const id of seen) {
        counts.set(id, (counts.get(id) ?? 0) + 1);
      }
    }
    return counts;
  }, [albums]);

  const sortedAlbums = useMemo(
    () => [...albums].sort((a, b) => a.title.localeCompare(b.title, 'zh-Hant-TW')),
    [albums],
  );

  const handleOpenCreate = () => {
    setShowCreate(true);
  };

  if (loading) {
    return (
      <div className="space-y-3 py-4">
        {[0, 1].map((i) => (
          <div
            key={i}
            className="h-24 rounded-2xl bg-black/6 dark:bg-white/6 animate-pulse"
          />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs text-[#5b5b63] dark:text-[#a1a3ad]">
          把現有收藏整理成主題海報冊，可隨時開啟唯讀分享
        </p>
        <button
          type="button"
          onClick={handleOpenCreate}
          className="min-h-[38px] px-3.5 rounded-xl bg-[#9a6d14] dark:bg-[#d9a441] text-white dark:text-[#0c0d10] text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 active:scale-[0.98] transition-transform"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>新增海報冊</span>
        </button>
      </div>

      {sortedAlbums.length === 0 ? (
        <div className="py-14 px-6 rounded-2xl border border-dashed border-black/15 dark:border-white/15 text-center space-y-3">
          <BookOpen className="w-8 h-8 mx-auto text-[#5b5b63] dark:text-[#a1a3ad] opacity-55" strokeWidth={1.6} />
          <p className="text-sm font-semibold">尚未建立任何海報冊</p>
          <p className="text-xs text-[#5b5b63] dark:text-[#a1a3ad] max-w-xs mx-auto leading-relaxed">
            可依系列、導演或年度建立海報冊。只引用原收藏，移出或刪除海報冊不會刪到原本的海報。
          </p>
          <button
            type="button"
            onClick={handleOpenCreate}
            className="min-h-[42px] px-4 rounded-xl bg-[#9a6d14] dark:bg-[#d9a441] text-white dark:text-[#0c0d10] text-sm font-semibold inline-flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>建立第一本海報冊</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {sortedAlbums.map((album) => {
            const existingPosters = album.posterIds
              .map((id) => postersById.get(id))
              .filter((p): p is PosterRecord => Boolean(p));
            const coverPoster =
              (album.coverPosterId && postersById.get(album.coverPosterId)) ||
              existingPosters[0];
            const summary = computeOwnerAlbumSummary(existingPosters);

            return (
              <button
                key={album.id}
                type="button"
                onClick={() => onSelectAlbum(album)}
                className="flex items-center gap-3.5 p-3 rounded-2xl bg-white dark:bg-[#15171c] border border-black/10 dark:border-white/10 text-left hover:border-[#9a6d14]/45 dark:hover:border-[#d9a441]/45 transition-colors active:scale-[0.99]"
              >
                <div className="w-16 aspect-[2/3] rounded-xl overflow-hidden bg-[#eceae2] dark:bg-[#1e2129] shrink-0 flex items-center justify-center">
                  {coverPoster ? (
                    <MediaImage
                      uid={uid}
                      mediaId={coverPoster.posterThumbId || coverPoster.posterMediaId}
                      alt={album.title}
                      fallbackLabel={album.title}
                    />
                  ) : (
                    <BookOpen className="w-6 h-6 text-[#5b5b63] dark:text-[#a1a3ad] opacity-45" />
                  )}
                </div>

                <div className="flex-1 min-w-0 space-y-1">
                  <h2 className="text-sm font-bold truncate">{album.title}</h2>
                  {album.description && (
                    <p className="text-xs text-[#5b5b63] dark:text-[#a1a3ad] line-clamp-2 leading-snug">
                      {album.description}
                    </p>
                  )}
                  <div className="pt-0.5 flex items-center flex-wrap gap-x-2 gap-y-0.5 text-[11px] text-[#5b5b63] dark:text-[#a1a3ad]">
                    <span className="tabular-nums font-medium">
                      {summary.totalCopies} 張
                    </span>
                    <span>·</span>
                    <span
                      className={`inline-flex items-center gap-1 font-medium ${
                        album.shareEnabled
                          ? 'text-[#9a6d14] dark:text-[#d9a441]'
                          : ''
                      }`}
                    >
                      {album.shareEnabled ? (
                        <>
                          <Globe className="w-3 h-3" />
                          <span>分享中</span>
                        </>
                      ) : (
                        <>
                          <Lock className="w-3 h-3" />
                          <span>私人</span>
                        </>
                      )}
                    </span>
                    {summary.dateRange && (
                      <span className="w-full text-[10px] opacity-80 tabular-nums truncate">
                        {formatDateRangeLabel(summary.dateRange)}
                      </span>
                    )}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Create Album Modal (supports multi-select, search, filters & select-all) */}
      {showCreate && (
        <AlbumCreateModal
          uid={uid}
          posters={posters}
          albumCountByPosterId={albumCountByPosterId}
          onClose={() => setShowCreate(false)}
          onCreate={onCreateAlbum}
          onNotify={onNotify}
        />
      )}
    </div>
  );
};
