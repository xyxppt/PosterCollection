import { SHARE_CODE_PATTERN } from '../types/poster';

const SHARE_HASH_PREFIX = '#/s/';

export function getShareCodeFromHash(hash?: string): string | null {
  const raw = typeof hash === 'string' ? hash : window.location.hash;
  if (!raw || !raw.startsWith(SHARE_HASH_PREFIX)) {
    return null;
  }
  const segment = raw.slice(SHARE_HASH_PREFIX.length).split(/[?#]/)[0].trim();
  if (!SHARE_CODE_PATTERN.test(segment)) {
    return null;
  }
  return segment;
}

export function isInvalidShareHash(hash?: string): boolean {
  const raw = typeof hash === 'string' ? hash : window.location.hash;
  return Boolean(raw && raw.startsWith(SHARE_HASH_PREFIX) && !getShareCodeFromHash(raw));
}

export function buildAlbumShareUrl(shareCode: string): string {
  const origin = window.location.origin;
  const baseUrl = import.meta.env.BASE_URL || '/';
  const normalizedBase = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  return `${origin}${normalizedBase}#/s/${shareCode}`;
}

export function clearShareHash(): void {
  const cleanUrl = `${window.location.pathname}${window.location.search}`;
  window.history.replaceState(null, '', cleanUrl);
}
