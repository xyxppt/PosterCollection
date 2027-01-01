export const ACQUIRE_METHODS = ['特典', '購買', '交換', '抽獎', '其他'] as const;
export type AcquireMethod = (typeof ACQUIRE_METHODS)[number] | '';

export const POSTER_CONDITIONS = ['全新未拆', '完美無瑕', '輕微傷', '明顯折痕'] as const;
export type PosterCondition = (typeof POSTER_CONDITIONS)[number] | '';

export const COMMON_FORMATS = ['2D', 'IMAX', '4DX', 'Dolby Cinema', '杜比全景聲', 'ScreenX', 'MX4D', '特別場'];
export const COMMON_SIZES = ['A3', 'B2', 'A4', 'B1', '明信片', '特殊尺寸'];

// Verbatim limits synced with firebase-blueprint.json & firestore.rules
export const FIELD_LIMITS = {
  title: 120,
  cinema: 80,
  format: 40,
  weekLabel: 40,
  size: 40,
  version: 80,
  storageLocation: 80,
  companions: 100,
  notes: 1000,
  tradeNote: 200,
  wishNotes: 300,
  quantityMin: 1,
  quantityMax: 999,
  costMin: 0,
  costMax: 9999999,
  mediaMaxChars: 750000,
} as const;

export const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
export const OPTIONAL_DATE_PATTERN = /^(\d{4}-\d{2}-\d{2})?$/;
export const ID_PATTERN = /^[a-zA-Z0-9_\-]+$/;

export interface CompressedImage {
  dataUrl: string;
  mimeType: 'image/webp' | 'image/jpeg';
  width: number;
  height: number;
  sizeBytes: number;
}

export interface PosterRecord {
  id: string;
  ownerId: string;
  title: string;
  titleNormalized: string;
  acquiredDate: string;
  posterMediaId: string;
  posterThumbId: string;
  ticketMediaId: string;
  acquireMethod: AcquireMethod;
  cinema: string;
  format: string;
  weekLabel: string;
  size: string;
  version: string;
  quantity: number;
  cost: number;
  condition: PosterCondition;
  storageLocation: string;
  watchedDate: string;
  companions: string;
  notes: string;
  forTrade: boolean;
  tradeNote: string;
  createdAt: unknown;
  updatedAt: unknown;
  hasPendingWrites?: boolean;
}

export interface PosterFormInput {
  title: string;
  acquiredDate: string;
  acquireMethod: AcquireMethod;
  cinema: string;
  format: string;
  weekLabel: string;
  size: string;
  version: string;
  quantity: number;
  cost: number;
  condition: PosterCondition;
  storageLocation: string;
  watchedDate: string;
  companions: string;
  notes: string;
  forTrade: boolean;
  tradeNote: string;
}

export interface WishlistItem {
  id: string;
  ownerId: string;
  title: string;
  bonusStartDate: string;
  cinema: string;
  notes: string;
  createdAt: unknown;
  updatedAt: unknown;
  hasPendingWrites?: boolean;
}

export interface WishlistFormInput {
  title: string;
  bonusStartDate: string;
  cinema: string;
  notes: string;
}

export interface BackupPosterRecord {
  id: string;
  title: string;
  titleNormalized?: string;
  acquiredDate: string;
  posterMediaId: string;
  posterThumbId: string;
  ticketMediaId: string;
  acquireMethod: string;
  cinema: string;
  format: string;
  weekLabel: string;
  size: string;
  version: string;
  quantity: number;
  cost: number;
  condition: string;
  storageLocation: string;
  watchedDate: string;
  companions: string;
  notes: string;
  forTrade?: boolean;
  tradeNote?: string;
}

export interface BackupMediaRecord {
  id: string;
  posterId: string;
  kind: 'poster' | 'thumb' | 'ticket';
  mimeType: 'image/webp' | 'image/jpeg';
  dataUrl: string;
  width: number;
  height: number;
  sizeBytes: number;
}

export interface BackupWishlistRecord {
  id: string;
  title: string;
  bonusStartDate: string;
  cinema: string;
  notes: string;
}

export interface BackupPayload {
  app: 'poster-archive';
  version: 1;
  exportedAt: string;
  posters: BackupPosterRecord[];
  media: BackupMediaRecord[];
  wishlist: BackupWishlistRecord[];
}

export type SortOption =
  | 'acquired_desc'
  | 'acquired_asc'
  | 'watched_desc'
  | 'title_asc'
  | 'cost_desc';

export type WallViewMode = 'grid' | 'list';

export type AppTab = 'wall' | 'timeline' | 'add' | 'lists' | 'stats' | 'settings';
export type ListsSubTab = 'albums' | 'wishlist' | 'exchange';

export const ALBUM_LIMITS = {
  title: 80,
  description: 500,
  maxPosters: 100,
  shareCodeMin: 16,
  shareCodeMax: 64,
} as const;

export const SHARE_CODE_PATTERN = /^[a-zA-Z0-9_\-]{16,64}$/;

export interface AlbumRecord {
  id: string;
  ownerId: string;
  title: string;
  description: string;
  coverPosterId: string;
  posterIds: string[];
  shareEnabled: boolean;
  shareCode: string;
  createdAt: unknown;
  updatedAt: unknown;
  hasPendingWrites?: boolean;
}

export interface AlbumFormInput {
  title: string;
  description: string;
  coverPosterId: string;
}

export interface SharedAlbumHeader {
  title: string;
  description: string;
  coverItemId: string;
  itemCount: number;
  updatedAt: unknown;
}

export interface SharedAlbumItemRecord {
  id: string;
  order: number;
  title: string;
  version: string;
  size: string;
  thumbMimeType: 'image/webp' | 'image/jpeg' | '';
  thumbDataUrl: string;
  thumbSizeBytes: number;
  hasFullMedia: boolean;
}

export interface SharedAlbumViewData {
  album: SharedAlbumHeader;
  items: SharedAlbumItemRecord[];
}

export function normalizeMovieTitle(title: string): string {
  return title.trim().replace(/\s+/g, ' ').toLowerCase().slice(0, FIELD_LIMITS.title);
}

export function getTodayLocalDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function sanitizePosterInput(raw: PosterFormInput) {
  const title = raw.title.trim().slice(0, FIELD_LIMITS.title);
  const acquiredDate = DATE_PATTERN.test(raw.acquiredDate) ? raw.acquiredDate : getTodayLocalDate();
  const watchedDate = OPTIONAL_DATE_PATTERN.test(raw.watchedDate) ? raw.watchedDate : '';
  const quantity = Math.max(
    FIELD_LIMITS.quantityMin,
    Math.min(FIELD_LIMITS.quantityMax, Math.round(Number(raw.quantity) || 1)),
  );
  const parsedCost = Number(raw.cost);
  const cost = Number.isFinite(parsedCost)
    ? Math.max(FIELD_LIMITS.costMin, Math.min(FIELD_LIMITS.costMax, parsedCost))
    : 0;

  return {
    title,
    titleNormalized: normalizeMovieTitle(title),
    acquiredDate,
    acquireMethod: (ACQUIRE_METHODS.includes(raw.acquireMethod as (typeof ACQUIRE_METHODS)[number])
      ? raw.acquireMethod
      : '') as AcquireMethod,
    cinema: raw.cinema.trim().slice(0, FIELD_LIMITS.cinema),
    format: raw.format.trim().slice(0, FIELD_LIMITS.format),
    weekLabel: raw.weekLabel.trim().slice(0, FIELD_LIMITS.weekLabel),
    size: raw.size.trim().slice(0, FIELD_LIMITS.size),
    version: raw.version.trim().slice(0, FIELD_LIMITS.version),
    quantity,
    cost,
    condition: (POSTER_CONDITIONS.includes(raw.condition as (typeof POSTER_CONDITIONS)[number])
      ? raw.condition
      : '') as PosterCondition,
    storageLocation: raw.storageLocation.trim().slice(0, FIELD_LIMITS.storageLocation),
    watchedDate,
    companions: raw.companions.trim().slice(0, FIELD_LIMITS.companions),
    notes: raw.notes.trim().slice(0, FIELD_LIMITS.notes),
    forTrade: Boolean(raw.forTrade),
    tradeNote: raw.tradeNote.trim().slice(0, FIELD_LIMITS.tradeNote),
  };
}

export function sanitizeWishlistInput(raw: WishlistFormInput) {
  const title = raw.title.trim().slice(0, FIELD_LIMITS.title);
  const bonusStartDate = OPTIONAL_DATE_PATTERN.test(raw.bonusStartDate) ? raw.bonusStartDate : '';
  return {
    title,
    bonusStartDate,
    cinema: raw.cinema.trim().slice(0, FIELD_LIMITS.cinema),
    notes: raw.notes.trim().slice(0, FIELD_LIMITS.wishNotes),
  };
}

export function sanitizeAlbumInput(raw: AlbumFormInput) {
  const title = raw.title.trim().slice(0, ALBUM_LIMITS.title);
  const description = raw.description.trim().slice(0, ALBUM_LIMITS.description);
  const coverPosterId =
    raw.coverPosterId && ID_PATTERN.test(raw.coverPosterId)
      ? raw.coverPosterId.slice(0, 128)
      : '';
  return { title, description, coverPosterId };
}

export function formatCurrency(amount: number): string {
  return `NT$ ${Math.round(amount).toLocaleString('zh-Hant-TW')}`;
}
