import React, { useEffect, useState } from 'react';
import { Film } from 'lucide-react';
import { fetchMediaDataUrl, getCachedMediaUrl } from '../lib/posterService';

interface MediaImageProps {
  uid: string;
  mediaId: string;
  alt: string;
  className?: string;
  fallbackLabel?: string;
  onError?: () => void;
}

export const MediaImage: React.FC<MediaImageProps> = ({
  uid,
  mediaId,
  alt,
  className = 'w-full h-full object-cover',
  fallbackLabel,
  onError,
}) => {
  const [src, setSrc] = useState<string | null>(() => getCachedMediaUrl(uid, mediaId));
  const [loading, setLoading] = useState<boolean>(() => !getCachedMediaUrl(uid, mediaId) && Boolean(mediaId));
  const [failed, setFailed] = useState<boolean>(false);

  useEffect(() => {
    if (!uid || !mediaId) {
      setSrc(null);
      setLoading(false);
      setFailed(true);
      return;
    }

    const cached = getCachedMediaUrl(uid, mediaId);
    if (cached) {
      setSrc(cached);
      setLoading(false);
      setFailed(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setFailed(false);

    fetchMediaDataUrl(uid, mediaId)
      .then((url) => {
        if (cancelled) return;
        if (url) {
          setSrc(url);
          setFailed(false);
        } else {
          setSrc(null);
          setFailed(true);
          onError?.();
        }
      })
      .catch(() => {
        if (cancelled) return;
        setSrc(null);
        setFailed(true);
        onError?.();
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [uid, mediaId, onError]);

  if (loading) {
    return (
      <div
        className="w-full h-full bg-[#e4e1d7] dark:bg-[#1e2129] animate-pulse"
        aria-label={alt}
      />
    );
  }

  if (failed || !src) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center gap-2 p-3 text-center bg-gradient-to-br from-[#e7e4db] to-[#d9d5c8] dark:from-[#1b1e25] dark:to-[#111318] text-[#5b5b63] dark:text-[#7f838f]">
        <Film className="w-6 h-6 opacity-60" strokeWidth={1.6} />
        {fallbackLabel && (
          <span className="text-[11px] leading-snug line-clamp-2 opacity-80">{fallbackLabel}</span>
        )}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      className={className}
      onError={() => {
        setFailed(true);
        onError?.();
      }}
    />
  );
};
