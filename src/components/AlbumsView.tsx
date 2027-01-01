import React, { useMemo, useState } from 'react';
import { BookOpen, Globe, Loader2, Lock, Plus, X } from 'lucide-react';
import {
  ALBUM_LIMITS,
  type AlbumFormInput,
  type AlbumRecord,
  type PosterRecord,
} from '../types/poster';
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
  const [form, setForm] = useState<AlbumFormInput>({
    title: '',
    description: '',
    coverPosterId: '',
  });
  const [saving, setSaving] = useState(false);

  const postersById = useMemo(
    () => new Map(posters.map((p) => [p.id, p])),
    [posters],
  );

  const sortedAlbums = useMemo(
    () => [...albums].sort((a, b) => a.title.localeCompare(b.title, 'zh-Hant-TW')),
    [albums],
  );

  const handleOpenCreate = () => {
    setForm({ title: '', description: '', coverPosterId: '' });
    setShowCreate(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) {
      onNotify('請輸入海報冊名稱');
      return;
    }
    setSaving(true);
    try {
      const initialIds = form.coverPosterId ? [form.coverPosterId] : [];
      await onCreateAlbum(form, initialIds);
      setShowCreate(false);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '建立失敗');
    } finally {
      setSaving(false);
    }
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
            const existingIds = album.posterIds.filter((id) => postersById.has(id));
            const coverPoster =
              (album.coverPosterId && postersById.get(album.coverPosterId)) ||
              (existingIds[0] ? postersById.get(existingIds[0]) : undefined);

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
                      mediaId={coverPoster.posterThumbId}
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
                  <div className="pt-0.5 flex items-center gap-2 text-[11px] text-[#5b5b63] dark:text-[#a1a3ad]">
                    <span className="tabular-nums font-medium">
                      {existingIds.length} 張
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
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Create Album Modal */}
      {showCreate && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="建立海報冊"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs animate-fade-in"
          onClick={() => setShowCreate(false)}
        >
          <form
            onSubmit={handleSubmit}
            className="w-full sm:max-w-md max-h-[88dvh] overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#15171c] p-6 pb-safe border-t sm:border border-black/10 dark:border-white/10 space-y-4 animate-slide-up"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold">建立海報冊</h2>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                aria-label="關閉"
                className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-full hover:bg-black/6 dark:hover:bg-white/8"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#5b5b63] dark:text-[#a1a3ad]">
                海報冊名稱 *
              </label>
              <input
                type="text"
                required
                maxLength={ALBUM_LIMITS.title}
                value={form.title}
                onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                placeholder="例如：吉卜力精選、2026 最愛特典"
                className="w-full min-h-[44px] px-3.5 rounded-xl text-sm bg-[#f6f5f0] dark:bg-[#0c0d10] border border-black/10 dark:border-white/12 focus:outline-none focus:border-[#9a6d14] dark:focus:border-[#d9a441]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#5b5b63] dark:text-[#a1a3ad]">
                說明（選填）
              </label>
              <textarea
                rows={3}
                maxLength={ALBUM_LIMITS.description}
                value={form.description}
                onChange={(e) =>
                  setForm((f) => ({ ...f, description: e.target.value }))
                }
                placeholder="簡短介紹這本海報冊的主題…"
                className="w-full px-3.5 py-2.5 rounded-xl text-sm bg-[#f6f5f0] dark:bg-[#0c0d10] border border-black/10 dark:border-white/12 focus:outline-none focus:border-[#9a6d14] dark:focus:border-[#d9a441]"
              />
            </div>

            {posters.length > 0 && (
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[#5b5b63] dark:text-[#a1a3ad]">
                  選擇封面海報（選填，之後可更換）
                </label>
                <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
                  <button
                    type="button"
                    onClick={() => setForm((f) => ({ ...f, coverPosterId: '' }))}
                    className={`w-14 aspect-[2/3] rounded-lg shrink-0 border-2 text-[11px] font-medium flex items-center justify-center bg-[#f6f5f0] dark:bg-[#0c0d10] ${
                      !form.coverPosterId
                        ? 'border-[#9a6d14] dark:border-[#d9a441] text-[#9a6d14] dark:text-[#d9a441]'
                        : 'border-black/10 dark:border-white/12 text-[#5b5b63] dark:text-[#a1a3ad]'
                    }`}
                  >
                    自動
                  </button>
                  {posters.slice(0, 30).map((p) => {
                    const selected = form.coverPosterId === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() =>
                          setForm((f) => ({ ...f, coverPosterId: p.id }))
                        }
                        className={`w-14 aspect-[2/3] rounded-lg overflow-hidden shrink-0 border-2 ${
                          selected
                            ? 'border-[#9a6d14] dark:border-[#d9a441]'
                            : 'border-transparent opacity-70'
                        }`}
                      >
                        <MediaImage
                          uid={uid}
                          mediaId={p.posterThumbId}
                          alt={p.title}
                        />
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="min-h-[44px] rounded-xl border border-black/15 dark:border-white/15 text-sm font-semibold"
              >
                取消
              </button>
              <button
                type="submit"
                disabled={saving}
                className="min-h-[44px] rounded-xl bg-[#9a6d14] dark:bg-[#d9a441] text-white dark:text-[#0c0d10] text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>建立</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
