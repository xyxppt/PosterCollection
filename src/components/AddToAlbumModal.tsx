import React, { useMemo, useState } from 'react';
import { BookOpen, Globe, Loader2, Lock, Plus, X } from 'lucide-react';
import {
  ALBUM_LIMITS,
  type AlbumRecord,
  type PosterRecord,
} from '../types/poster';
import { useBackHandler } from '../hooks/useBackHandler';
import { MediaImage } from './MediaImage';

interface AddToAlbumModalProps {
  uid: string;
  albums: AlbumRecord[];
  posters: PosterRecord[];
  selectedPosterIds: string[];
  onClose: () => void;
  onAddToAlbum: (album: AlbumRecord, mergedPosterIds: string[]) => Promise<number>;
  onCreateNewFromSelection: () => void;
  onNotify: (msg: string) => void;
}

export const AddToAlbumModal: React.FC<AddToAlbumModalProps> = ({
  uid,
  albums,
  posters,
  selectedPosterIds,
  onClose,
  onAddToAlbum,
  onCreateNewFromSelection,
  onNotify,
}) => {
  const [busyAlbumId, setBusyAlbumId] = useState<string | null>(null);

  useBackHandler(true, () => {
    if (!busyAlbumId) onClose();
  });

  const postersById = useMemo(
    () => new Map(posters.map((p) => [p.id, p])),
    [posters],
  );

  const sortedAlbums = useMemo(
    () => [...albums].sort((a, b) => a.title.localeCompare(b.title, 'zh-Hant-TW')),
    [albums],
  );

  const handlePickAlbum = async (album: AlbumRecord) => {
    if (busyAlbumId) return;
    const existingSet = new Set(album.posterIds);
    const toAdd = selectedPosterIds.filter((id) => !existingSet.has(id));

    if (toAdd.length === 0) {
      onNotify(`所選海報都已在「${album.title}」中`);
      onClose();
      return;
    }

    const available = ALBUM_LIMITS.maxPosters - album.posterIds.length;
    if (available <= 0) {
      onNotify(`「${album.title}」已達 ${ALBUM_LIMITS.maxPosters} 張上限`);
      return;
    }

    const limitedAdd = toAdd.slice(0, available);
    const merged = [...album.posterIds, ...limitedAdd];

    setBusyAlbumId(album.id);
    try {
      await onAddToAlbum(album, merged);
      if (limitedAdd.length < toAdd.length) {
        onNotify(
          `已加入 ${limitedAdd.length} 張至「${album.title}」（已達 ${ALBUM_LIMITS.maxPosters} 張上限）`,
        );
      } else {
        onNotify(`已加入 ${limitedAdd.length} 張至「${album.title}」`);
      }
      onClose();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '加入海報冊失敗');
    } finally {
      setBusyAlbumId(null);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="加入現有海報冊"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs animate-fade-in"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md max-h-[82dvh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#15171c] border-t sm:border border-black/10 dark:border-white/10 overflow-hidden animate-slide-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-black/10 dark:border-white/10 shrink-0">
          <div>
            <h2 className="text-base font-bold">加入現有海報冊</h2>
            <p className="text-xs text-[#5b5b63] dark:text-[#a1a3ad] tabular-nums">
              已選 {selectedPosterIds.length} 張海報（同一張可放入多本）
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="關閉"
            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-full hover:bg-black/6 dark:hover:bg-white/8"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
          <button
            type="button"
            onClick={onCreateNewFromSelection}
            className="w-full flex items-center gap-3 p-3 rounded-xl border border-dashed border-[#9a6d14]/45 dark:border-[#d9a441]/45 text-left text-[#9a6d14] dark:text-[#d9a441] hover:bg-[#9a6d14]/6 dark:hover:bg-[#d9a441]/8 transition-colors"
          >
            <span className="w-10 h-10 rounded-lg bg-[#9a6d14]/12 dark:bg-[#d9a441]/15 flex items-center justify-center shrink-0">
              <Plus className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-semibold">直接建立新海報冊</p>
              <p className="text-[11px] opacity-80">帶入已選的 {selectedPosterIds.length} 張海報</p>
            </div>
          </button>

          {sortedAlbums.length === 0 ? (
            <p className="py-8 text-center text-xs text-[#5b5b63] dark:text-[#a1a3ad]">
              目前還沒有海報冊，請點上方建立新海報冊。
            </p>
          ) : (
            sortedAlbums.map((album) => {
              const existingSet = new Set(album.posterIds);
              const existingValidCount = album.posterIds.filter((id) => postersById.has(id)).length;
              const newCount = selectedPosterIds.filter((id) => !existingSet.has(id)).length;
              const coverPoster =
                (album.coverPosterId && postersById.get(album.coverPosterId)) ||
                album.posterIds.map((id) => postersById.get(id)).find(Boolean);
              const isBusy = busyAlbumId === album.id;

              return (
                <button
                  key={album.id}
                  type="button"
                  disabled={Boolean(busyAlbumId)}
                  onClick={() => handlePickAlbum(album)}
                  className="w-full flex items-center gap-3 p-2.5 rounded-xl bg-[#f6f5f0] dark:bg-[#0c0d10] border border-black/8 dark:border-white/10 text-left hover:border-[#9a6d14]/45 dark:hover:border-[#d9a441]/45 transition-colors disabled:opacity-60"
                >
                  <div className="w-11 aspect-[2/3] rounded-lg overflow-hidden bg-[#e4e1d7] dark:bg-[#1e2129] shrink-0 flex items-center justify-center">
                    {coverPoster ? (
                      <MediaImage
                        uid={uid}
                        mediaId={coverPoster.posterThumbId || coverPoster.posterMediaId}
                        alt={album.title}
                      />
                    ) : (
                      <BookOpen className="w-4 h-4 opacity-45" />
                    )}
                  </div>

                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold truncate">{album.title}</p>
                    <p className="mt-0.5 text-[11px] text-[#5b5b63] dark:text-[#a1a3ad] flex items-center gap-1.5 tabular-nums">
                      <span>{existingValidCount} 張</span>
                      <span>·</span>
                      <span className="inline-flex items-center gap-0.5">
                        {album.shareEnabled ? (
                          <>
                            <Globe className="w-3 h-3 text-[#9a6d14] dark:text-[#d9a441]" />
                            <span className="text-[#9a6d14] dark:text-[#d9a441]">分享中</span>
                          </>
                        ) : (
                          <>
                            <Lock className="w-3 h-3" />
                            <span>私人</span>
                          </>
                        )}
                      </span>
                    </p>
                  </div>

                  <div className="shrink-0 text-xs font-semibold tabular-nums">
                    {isBusy ? (
                      <Loader2 className="w-4 h-4 animate-spin text-[#9a6d14] dark:text-[#d9a441]" />
                    ) : newCount === 0 ? (
                      <span className="text-[#5b5b63] dark:text-[#a1a3ad]">已全部收錄</span>
                    ) : (
                      <span className="text-[#9a6d14] dark:text-[#d9a441]">+{newCount}</span>
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
