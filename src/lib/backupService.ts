import { doc, getDoc, serverTimestamp, writeBatch } from 'firebase/firestore';
import {
  type BackupMediaRecord,
  type BackupPayload,
  type BackupPosterRecord,
  type BackupWishlistRecord,
  DATE_PATTERN,
  FIELD_LIMITS,
  getTodayLocalDate,
  ID_PATTERN,
  normalizeMovieTitle,
  OPTIONAL_DATE_PATTERN,
  type PosterRecord,
  sanitizePosterInput,
  sanitizeWishlistInput,
  type WishlistItem,
} from '../types/poster';
import { db, handleFirestoreError, OperationType } from './firebase';
import { generateSafeId, setCachedMediaUrl } from './posterService';

export interface ImportSummary {
  importedPosters: number;
  skippedPosters: number;
  importedWishlist: number;
  skippedWishlist: number;
}

export async function exportFullBackup(
  uid: string,
  posters: PosterRecord[],
  wishlist: WishlistItem[],
  onProgress?: (label: string) => void,
): Promise<string> {
  const mediaIds = new Set<string>();
  for (const p of posters) {
    if (p.posterMediaId) mediaIds.add(p.posterMediaId);
    if (p.posterThumbId) mediaIds.add(p.posterThumbId);
    if (p.ticketMediaId) mediaIds.add(p.ticketMediaId);
  }

  const allMediaIds = Array.from(mediaIds);
  const mediaList: BackupMediaRecord[] = [];

  for (let i = 0; i < allMediaIds.length; i++) {
    const mediaId = allMediaIds[i];
    onProgress?.(`正在打包照片 ${i + 1} / ${allMediaIds.length}…`);
    try {
      const snap = await getDoc(doc(db, 'users', uid, 'media', mediaId));
      if (!snap.exists()) continue;
      const d = snap.data();
      if (typeof d.dataUrl !== 'string' || !d.dataUrl.startsWith('data:image/')) continue;
      mediaList.push({
        id: mediaId,
        posterId: String(d.posterId ?? ''),
        kind: d.kind === 'thumb' || d.kind === 'ticket' ? d.kind : 'poster',
        mimeType: d.mimeType === 'image/jpeg' ? 'image/jpeg' : 'image/webp',
        dataUrl: d.dataUrl,
        width: Math.max(1, Math.round(Number(d.width) || 1)),
        height: Math.max(1, Math.round(Number(d.height) || 1)),
        sizeBytes: d.dataUrl.length,
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, `users/${uid}/media/${mediaId}`);
    }
  }

  const payload: BackupPayload = {
    app: 'poster-archive',
    version: 1,
    exportedAt: new Date().toISOString(),
    posters: posters.map((p) => ({
      id: p.id,
      title: p.title,
      titleNormalized: p.titleNormalized,
      acquiredDate: p.acquiredDate,
      posterMediaId: p.posterMediaId,
      posterThumbId: p.posterThumbId,
      ticketMediaId: p.ticketMediaId,
      acquireMethod: p.acquireMethod,
      cinema: p.cinema,
      format: p.format,
      weekLabel: p.weekLabel,
      size: p.size,
      version: p.version,
      quantity: p.quantity,
      cost: p.cost,
      condition: p.condition,
      storageLocation: p.storageLocation,
      watchedDate: p.watchedDate,
      companions: p.companions,
      notes: p.notes,
      forTrade: Boolean(p.forTrade),
      tradeNote: p.tradeNote ?? '',
    })),
    media: mediaList,
    wishlist: wishlist.map((w) => ({
      id: w.id,
      title: w.title,
      bonusStartDate: w.bonusStartDate,
      cinema: w.cinema,
      notes: w.notes,
    })),
  };

  onProgress?.('正在產生備份檔案…');
  const json = JSON.stringify(payload);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const fileName = `影藏海報備份_${getTodayLocalDate()}.json`;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);

  return fileName;
}

function isValidDataUrl(dataUrl: unknown, mimeType: unknown): boolean {
  if (typeof dataUrl !== 'string') return false;
  if (dataUrl.length < 30 || dataUrl.length > FIELD_LIMITS.mediaMaxChars) return false;
  if (mimeType === 'image/webp' && dataUrl.startsWith('data:image/webp;base64,')) return true;
  if (mimeType === 'image/jpeg' && dataUrl.startsWith('data:image/jpeg;base64,')) return true;
  return false;
}

export async function parseAndValidateBackup(file: File): Promise<BackupPayload> {
  let raw: unknown;
  try {
    const text = await file.text();
    raw = JSON.parse(text);
  } catch {
    throw new Error('無法讀取備份檔，請確認是否為有效的 JSON 備份檔案。');
  }

  if (!raw || typeof raw !== 'object') {
    throw new Error('備份檔格式不正確。');
  }

  const obj = raw as Partial<BackupPayload>;
  if (obj.app !== 'poster-archive' || obj.version !== 1) {
    throw new Error('這不是「影藏海報」支援的備份檔版本。');
  }

  if (!Array.isArray(obj.posters) || !Array.isArray(obj.media)) {
    throw new Error('備份檔缺少必要的海報或照片資料。');
  }

  const validMedia: BackupMediaRecord[] = [];
  for (const m of obj.media) {
    if (!m || typeof m !== 'object') continue;
    const item = m as Partial<BackupMediaRecord>;
    if (!item.id || !ID_PATTERN.test(item.id) || item.id.length > 128) continue;
    if (!item.posterId || !ID_PATTERN.test(item.posterId) || item.posterId.length > 128) continue;
    const mimeType = item.mimeType === 'image/jpeg' ? 'image/jpeg' : item.mimeType === 'image/webp' ? 'image/webp' : null;
    if (!mimeType || !isValidDataUrl(item.dataUrl, mimeType)) continue;
    const dataUrl = item.dataUrl as string;
    const kind = item.kind === 'thumb' || item.kind === 'ticket' ? item.kind : 'poster';
    validMedia.push({
      id: item.id,
      posterId: item.posterId,
      kind,
      mimeType,
      dataUrl,
      width: Math.max(1, Math.min(4096, Math.round(Number(item.width) || 1))),
      height: Math.max(1, Math.min(4096, Math.round(Number(item.height) || 1))),
      sizeBytes: dataUrl.length,
    });
  }

  const mediaMap = new Map(validMedia.map((m) => [m.id, m]));
  const validPosters: BackupPosterRecord[] = [];
  for (const p of obj.posters) {
    if (!p || typeof p !== 'object') continue;
    const item = p as Partial<BackupPosterRecord>;
    if (!item.id || !ID_PATTERN.test(item.id) || item.id.length > 128) continue;
    if (!item.title || typeof item.title !== 'string' || !item.title.trim()) continue;
    if (!item.posterMediaId || !mediaMap.has(item.posterMediaId)) continue;
    const thumbId = item.posterThumbId && mediaMap.has(item.posterThumbId)
      ? item.posterThumbId
      : item.posterMediaId;
    const ticketId = item.ticketMediaId && mediaMap.has(item.ticketMediaId) ? item.ticketMediaId : '';

    validPosters.push({
      id: item.id,
      title: item.title.trim().slice(0, FIELD_LIMITS.title),
      titleNormalized: normalizeMovieTitle(item.title),
      acquiredDate: item.acquiredDate && DATE_PATTERN.test(item.acquiredDate)
        ? item.acquiredDate
        : getTodayLocalDate(),
      posterMediaId: item.posterMediaId,
      posterThumbId: thumbId,
      ticketMediaId: ticketId,
      acquireMethod: String(item.acquireMethod ?? ''),
      cinema: String(item.cinema ?? ''),
      format: String(item.format ?? ''),
      weekLabel: String(item.weekLabel ?? ''),
      size: String(item.size ?? ''),
      version: String(item.version ?? ''),
      quantity: Number(item.quantity ?? 1),
      cost: Number(item.cost ?? 0),
      condition: String(item.condition ?? ''),
      storageLocation: String(item.storageLocation ?? ''),
      watchedDate: item.watchedDate && OPTIONAL_DATE_PATTERN.test(item.watchedDate) ? item.watchedDate : '',
      companions: String(item.companions ?? ''),
      notes: String(item.notes ?? ''),
      forTrade: Boolean(item.forTrade),
      tradeNote: String(item.tradeNote ?? ''),
    });
  }

  const validWishlist: BackupWishlistRecord[] = [];
  if (Array.isArray(obj.wishlist)) {
    for (const w of obj.wishlist) {
      if (!w || typeof w !== 'object') continue;
      const item = w as Partial<BackupWishlistRecord>;
      if (!item.id || !ID_PATTERN.test(item.id) || item.id.length > 128) continue;
      if (!item.title || typeof item.title !== 'string' || !item.title.trim()) continue;
      validWishlist.push({
        id: item.id,
        title: item.title.trim().slice(0, FIELD_LIMITS.title),
        bonusStartDate:
          item.bonusStartDate && OPTIONAL_DATE_PATTERN.test(item.bonusStartDate)
            ? item.bonusStartDate
            : '',
        cinema: String(item.cinema ?? ''),
        notes: String(item.notes ?? ''),
      });
    }
  }

  return {
    app: 'poster-archive',
    version: 1,
    exportedAt: typeof obj.exportedAt === 'string' ? obj.exportedAt : new Date().toISOString(),
    posters: validPosters,
    media: validMedia,
    wishlist: validWishlist,
  };
}

export async function importFullBackup(
  uid: string,
  payload: BackupPayload,
  existingPosters: PosterRecord[],
  existingWishlist: WishlistItem[],
  overwriteExisting: boolean,
  onProgress?: (label: string) => void,
): Promise<ImportSummary> {
  const existingPosterMap = new Map(existingPosters.map((p) => [p.id, p]));
  const existingWishIds = new Set(existingWishlist.map((w) => w.id));
  const mediaMap = new Map(payload.media.map((m) => [m.id, m]));

  let importedPosters = 0;
  let skippedPosters = 0;
  let importedWishlist = 0;
  let skippedWishlist = 0;

  // Commit each poster atomically with its own media docs so existsAfter() rules always pass
  for (let i = 0; i < payload.posters.length; i++) {
    const p = payload.posters[i];
    const alreadyExists = existingPosterMap.has(p.id);

    if (alreadyExists && !overwriteExisting) {
      skippedPosters++;
      continue;
    }

    const posterMedia = mediaMap.get(p.posterMediaId);
    const thumbMedia = mediaMap.get(p.posterThumbId) ?? posterMedia;
    const ticketMedia = p.ticketMediaId ? mediaMap.get(p.ticketMediaId) : undefined;
    if (!posterMedia || !thumbMedia) {
      skippedPosters++;
      continue;
    }

    onProgress?.(`正在匯入海報 ${i + 1} / ${payload.posters.length}…`);

    const safePosterId = ID_PATTERN.test(p.id) ? p.id : generateSafeId('pst');
    const newPosterMediaId = generateSafeId('med_p');
    const newThumbMediaId = generateSafeId('med_t');
    const newTicketMediaId = ticketMedia ? generateSafeId('med_k') : '';

    const sanitized = sanitizePosterInput({
      title: p.title,
      acquiredDate: p.acquiredDate,
      acquireMethod: p.acquireMethod as never,
      cinema: p.cinema,
      format: p.format,
      weekLabel: p.weekLabel,
      size: p.size,
      version: p.version,
      quantity: p.quantity,
      cost: p.cost,
      condition: p.condition as never,
      storageLocation: p.storageLocation,
      watchedDate: p.watchedDate,
      companions: p.companions,
      notes: p.notes,
      forTrade: Boolean(p.forTrade),
      tradeNote: p.tradeNote ?? '',
    });

    const batch = writeBatch(db);
    const posterRef = doc(db, 'users', uid, 'posters', safePosterId);

    if (alreadyExists) {
      // Overwrite existing poster safely while keeping immutable ownerId & createdAt
      const old = existingPosterMap.get(safePosterId);
      if (old?.posterMediaId) batch.delete(doc(db, 'users', uid, 'media', old.posterMediaId));
      if (old?.posterThumbId) batch.delete(doc(db, 'users', uid, 'media', old.posterThumbId));
      if (old?.ticketMediaId) batch.delete(doc(db, 'users', uid, 'media', old.ticketMediaId));
      batch.update(posterRef, {
        ...sanitized,
        posterMediaId: newPosterMediaId,
        posterThumbId: newThumbMediaId,
        ticketMediaId: newTicketMediaId,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(posterRef, {
        ownerId: uid,
        ...sanitized,
        posterMediaId: newPosterMediaId,
        posterThumbId: newThumbMediaId,
        ticketMediaId: newTicketMediaId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    batch.set(doc(db, 'users', uid, 'media', newPosterMediaId), {
      ownerId: uid,
      posterId: safePosterId,
      kind: 'poster',
      mimeType: posterMedia.mimeType,
      dataUrl: posterMedia.dataUrl,
      width: posterMedia.width,
      height: posterMedia.height,
      sizeBytes: posterMedia.dataUrl.length,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'users', uid, 'media', newThumbMediaId), {
      ownerId: uid,
      posterId: safePosterId,
      kind: 'thumb',
      mimeType: thumbMedia.mimeType,
      dataUrl: thumbMedia.dataUrl,
      width: thumbMedia.width,
      height: thumbMedia.height,
      sizeBytes: thumbMedia.dataUrl.length,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    if (ticketMedia && newTicketMediaId) {
      batch.set(doc(db, 'users', uid, 'media', newTicketMediaId), {
        ownerId: uid,
        posterId: safePosterId,
        kind: 'ticket',
        mimeType: ticketMedia.mimeType,
        dataUrl: ticketMedia.dataUrl,
        width: ticketMedia.width,
        height: ticketMedia.height,
        sizeBytes: ticketMedia.dataUrl.length,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    setCachedMediaUrl(uid, newPosterMediaId, posterMedia.dataUrl);
    setCachedMediaUrl(uid, newThumbMediaId, thumbMedia.dataUrl);
    if (ticketMedia && newTicketMediaId) {
      setCachedMediaUrl(uid, newTicketMediaId, ticketMedia.dataUrl);
    }

    try {
      await batch.commit();
      importedPosters++;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${uid}/posters/${safePosterId}`);
    }
  }

  // Import wishlist items in batches
  const wishChunks: BackupWishlistRecord[][] = [];
  let currentChunk: BackupWishlistRecord[] = [];
  for (const w of payload.wishlist) {
    if (existingWishIds.has(w.id) && !overwriteExisting) {
      skippedWishlist++;
      continue;
    }
    currentChunk.push(w);
    if (currentChunk.length >= 200) {
      wishChunks.push(currentChunk);
      currentChunk = [];
    }
  }
  if (currentChunk.length > 0) wishChunks.push(currentChunk);

  for (let c = 0; c < wishChunks.length; c++) {
    onProgress?.(`正在匯入願望清單…`);
    const batch = writeBatch(db);
    for (const w of wishChunks[c]) {
      const sanitized = sanitizeWishlistInput({
        title: w.title,
        bonusStartDate: w.bonusStartDate,
        cinema: w.cinema,
        notes: w.notes,
      });
      const wishRef = doc(db, 'users', uid, 'wishlist', w.id);
      if (existingWishIds.has(w.id)) {
        batch.update(wishRef, {
          ...sanitized,
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(wishRef, {
          ownerId: uid,
          ...sanitized,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      importedWishlist++;
    }
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${uid}/wishlist`);
    }
  }

  return {
    importedPosters,
    skippedPosters,
    importedWishlist,
    skippedWishlist,
  };
}
