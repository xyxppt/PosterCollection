import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  type WriteBatch,
} from 'firebase/firestore';
import {
  ALBUM_LIMITS,
  type AlbumFormInput,
  type AlbumRecord,
  FIELD_LIMITS,
  ID_PATTERN,
  type PosterRecord,
  sanitizeAlbumInput,
  SHARE_CODE_PATTERN,
  type SharedAlbumItemRecord,
  type SharedAlbumViewData,
} from '../types/poster';
import { db, handleFirestoreError, OperationType } from './firebase';
import { generateSafeId } from './posterService';

const SHARE_CODE_ALPHABET =
  'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';

export function generateShareCode(length = 32): string {
  const bytes = new Uint8Array(length);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let code = '';
  for (let i = 0; i < length; i++) {
    code += SHARE_CODE_ALPHABET[bytes[i] % SHARE_CODE_ALPHABET.length];
  }
  return code;
}

interface MediaDocPayload {
  mimeType: 'image/webp' | 'image/jpeg';
  dataUrl: string;
  sizeBytes: number;
}

function validateImagePayload(
  mimeType: unknown,
  dataUrl: unknown,
): MediaDocPayload | null {
  if (
    (mimeType !== 'image/webp' && mimeType !== 'image/jpeg') ||
    typeof dataUrl !== 'string' ||
    dataUrl.length < 30 ||
    dataUrl.length > FIELD_LIMITS.mediaMaxChars
  ) {
    return null;
  }
  const expectedPrefix =
    mimeType === 'image/webp'
      ? 'data:image/webp;base64,'
      : 'data:image/jpeg;base64,';
  if (!dataUrl.startsWith(expectedPrefix)) {
    return null;
  }
  return {
    mimeType,
    dataUrl,
    sizeBytes: dataUrl.length,
  };
}

async function fetchPrivateMediaDoc(
  uid: string,
  mediaId: string,
): Promise<MediaDocPayload | null> {
  if (!uid || !mediaId) return null;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'media', mediaId));
    if (!snap.exists()) return null;
    const data = snap.data();
    return validateImagePayload(data.mimeType, data.dataUrl);
  } catch {
    return null;
  }
}

async function commitOperationsInChunks(
  ops: Array<(batch: WriteBatch) => void>,
  chunkSize = 350,
): Promise<void> {
  for (let i = 0; i < ops.length; i += chunkSize) {
    const batch = writeBatch(db);
    for (const op of ops.slice(i, i + chunkSize)) {
      op(batch);
    }
    await batch.commit();
  }
}

function sanitizePosterIds(rawIds: string[]): string[] {
  const seen = new Set<string>();
  const clean: string[] = [];
  for (const id of rawIds) {
    if (!id || !ID_PATTERN.test(id) || seen.has(id)) continue;
    seen.add(id);
    clean.push(id.slice(0, 128));
    if (clean.length >= ALBUM_LIMITS.maxPosters) break;
  }
  return clean;
}

// ============================================================
// Private Album CRUD (users/{uid}/albums/{albumId})
// Never touches /users/{uid}/posters or /users/{uid}/media
// ============================================================

export async function createAlbumRecord(
  uid: string,
  rawInput: AlbumFormInput,
  initialPosterIds: string[] = [],
): Promise<string> {
  const sanitized = sanitizeAlbumInput(rawInput);
  if (!sanitized.title) {
    throw new Error('請輸入海報冊名稱。');
  }
  const albumId = generateSafeId('alb');
  const posterIds = sanitizePosterIds(initialPosterIds);
  const path = `users/${uid}/albums/${albumId}`;

  try {
    await setDoc(doc(db, 'users', uid, 'albums', albumId), {
      ownerId: uid,
      title: sanitized.title,
      description: sanitized.description,
      coverPosterId: sanitized.coverPosterId,
      posterIds,
      shareEnabled: false,
      shareCode: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return albumId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateAlbumRecord(
  uid: string,
  existing: AlbumRecord,
  updates: {
    title?: string;
    description?: string;
    coverPosterId?: string;
    posterIds?: string[];
  },
  postersById: Map<string, PosterRecord>,
): Promise<AlbumRecord> {
  const sanitized = sanitizeAlbumInput({
    title: updates.title ?? existing.title,
    description: updates.description ?? existing.description,
    coverPosterId: updates.coverPosterId ?? existing.coverPosterId,
  });
  if (!sanitized.title) {
    throw new Error('請輸入海報冊名稱。');
  }
  const nextPosterIds = sanitizePosterIds(updates.posterIds ?? existing.posterIds);

  const path = `users/${uid}/albums/${existing.id}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'albums', existing.id), {
      title: sanitized.title,
      description: sanitized.description,
      coverPosterId: sanitized.coverPosterId,
      posterIds: nextPosterIds,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }

  const nextAlbum: AlbumRecord = {
    ...existing,
    title: sanitized.title,
    description: sanitized.description,
    coverPosterId: sanitized.coverPosterId,
    posterIds: nextPosterIds,
  };

  if (nextAlbum.shareEnabled && nextAlbum.shareCode) {
    await syncSharedAlbumCopy(uid, nextAlbum, postersById, {
      refreshMediaForIds: new Set(),
    });
  }

  return nextAlbum;
}

export async function deleteAlbumRecord(
  uid: string,
  album: AlbumRecord,
): Promise<void> {
  // First remove public copy if sharing was enabled
  if (album.shareEnabled && album.shareCode) {
    await deleteSharedCopyOnly(album.shareCode);
  }

  const path = `users/${uid}/albums/${album.id}`;
  try {
    // Only deletes the album document; never touches posters or media
    await deleteDoc(doc(db, 'users', uid, 'albums', album.id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ============================================================
// Public Share Copy Management
// Public copy exposes ONLY: title, version, size, poster images.
// Zero ownerId, email, cost, storageLocation, notes, companions,
// acquiredDate, cinema, ticket, or trade info.
// ============================================================

async function deleteSharedCopyOnly(shareCode: string): Promise<void> {
  if (!SHARE_CODE_PATTERN.test(shareCode)) return;

  const ops: Array<(batch: WriteBatch) => void> = [];

  try {
    const itemsSnap = await getDocs(collection(db, 'sharedAlbums', shareCode, 'items'));
    itemsSnap.docs.forEach((itemDoc) => {
      ops.push((batch) => {
        batch.delete(doc(db, 'sharedAlbums', shareCode, 'items', itemDoc.id));
      });
      ops.push((batch) => {
        batch.delete(doc(db, 'sharedAlbums', shareCode, 'media', itemDoc.id));
      });
    });
  } catch {
    // Parent may already be deleted or offline; proceed to attempt header/owner cleanup
  }

  // Commit subcollection deletes first, then parent & owner record
  if (ops.length > 0) {
    await commitOperationsInChunks(ops);
  }

  const finalBatch = writeBatch(db);
  finalBatch.delete(doc(db, 'sharedAlbums', shareCode));
  finalBatch.delete(doc(db, 'sharedAlbumOwners', shareCode));
  await finalBatch.commit();
}

export async function enableAlbumShare(
  uid: string,
  album: AlbumRecord,
  postersById: Map<string, PosterRecord>,
): Promise<string> {
  const shareCode = generateShareCode(32);

  // If an old code somehow existed, clean it up first
  if (album.shareCode && SHARE_CODE_PATTERN.test(album.shareCode)) {
    await deleteSharedCopyOnly(album.shareCode).catch(() => {});
  }

  const includedPosters = album.posterIds
    .map((id) => postersById.get(id))
    .filter((p): p is PosterRecord => Boolean(p));

  const coverItemId =
    album.coverPosterId && includedPosters.some((p) => p.id === album.coverPosterId)
      ? album.coverPosterId
      : includedPosters[0]?.id ?? '';

  // Pre-fetch private images for all posters included in the album
  const mediaEntries = await Promise.all(
    includedPosters.map(async (poster) => {
      const [thumb, full] = await Promise.all([
        fetchPrivateMediaDoc(uid, poster.posterThumbId),
        fetchPrivateMediaDoc(uid, poster.posterMediaId),
      ]);
      return { poster, thumb, full };
    }),
  );

  // Atomic initial batch: owner mapping + public album header + private album flag
  // plus as many items/media as fit safely under the 500-write batch limit
  const initialBatch = writeBatch(db);
  initialBatch.set(doc(db, 'sharedAlbumOwners', shareCode), {
    ownerId: uid,
    albumId: album.id,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  initialBatch.set(doc(db, 'sharedAlbums', shareCode), {
    title: album.title.slice(0, ALBUM_LIMITS.title),
    description: album.description.slice(0, ALBUM_LIMITS.description),
    coverItemId,
    itemCount: includedPosters.length,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  initialBatch.update(doc(db, 'users', uid, 'albums', album.id), {
    shareEnabled: true,
    shareCode,
    updatedAt: serverTimestamp(),
  });

  try {
    await initialBatch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `sharedAlbums/${shareCode}`);
  }

  // Write sanitized item entries & full poster image copies
  const itemOps: Array<(batch: WriteBatch) => void> = [];
  mediaEntries.forEach(({ poster, thumb, full }, index) => {
    const thumbPayload = thumb ?? full;
    itemOps.push((batch) => {
      batch.set(doc(db, 'sharedAlbums', shareCode, 'items', poster.id), {
        order: index,
        title: poster.title.slice(0, FIELD_LIMITS.title),
        version: poster.version.slice(0, FIELD_LIMITS.version),
        size: poster.size.slice(0, FIELD_LIMITS.size),
        thumbMimeType: thumbPayload ? thumbPayload.mimeType : '',
        thumbDataUrl: thumbPayload ? thumbPayload.dataUrl : '',
        thumbSizeBytes: thumbPayload ? thumbPayload.sizeBytes : 0,
        hasFullMedia: Boolean(full),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    if (full) {
      itemOps.push((batch) => {
        batch.set(doc(db, 'sharedAlbums', shareCode, 'media', poster.id), {
          mimeType: full.mimeType,
          dataUrl: full.dataUrl,
          sizeBytes: full.sizeBytes,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
    }
  });

  if (itemOps.length > 0) {
    try {
      await commitOperationsInChunks(itemOps, 300);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `sharedAlbums/${shareCode}/items`);
    }
  }

  return shareCode;
}

export async function disableAlbumShare(
  uid: string,
  album: AlbumRecord,
): Promise<void> {
  const code = album.shareCode;

  if (code && SHARE_CODE_PATTERN.test(code)) {
    try {
      await deleteSharedCopyOnly(code);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `sharedAlbums/${code}`);
    }
  }

  try {
    await updateDoc(doc(db, 'users', uid, 'albums', album.id), {
      shareEnabled: false,
      shareCode: '',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}/albums/${album.id}`);
  }
}

export async function syncSharedAlbumCopy(
  uid: string,
  album: AlbumRecord,
  postersById: Map<string, PosterRecord>,
  options?: { refreshMediaForIds?: Set<string> },
): Promise<void> {
  if (!album.shareEnabled || !SHARE_CODE_PATTERN.test(album.shareCode)) return;
  const shareCode = album.shareCode;
  const refreshMediaForIds = options?.refreshMediaForIds ?? new Set<string>();

  const includedPosters = album.posterIds
    .map((id) => postersById.get(id))
    .filter((p): p is PosterRecord => Boolean(p));

  const coverItemId =
    album.coverPosterId && includedPosters.some((p) => p.id === album.coverPosterId)
      ? album.coverPosterId
      : includedPosters[0]?.id ?? '';

  // Check parent exists first (if revoked externally, do nothing)
  const parentRef = doc(db, 'sharedAlbums', shareCode);
  const parentSnap = await getDoc(parentRef);
  if (!parentSnap.exists()) return;

  const existingItemsSnap = await getDocs(collection(db, 'sharedAlbums', shareCode, 'items'));
  const existingMap = new Map<string, { hasFullMedia: boolean }>();
  existingItemsSnap.docs.forEach((d) => {
    existingMap.set(d.id, { hasFullMedia: Boolean(d.data().hasFullMedia) });
  });

  const keepIds = new Set(includedPosters.map((p) => p.id));
  const ops: Array<(batch: WriteBatch) => void> = [];

  // Update public album header
  ops.push((batch) => {
    batch.update(parentRef, {
      title: album.title.slice(0, ALBUM_LIMITS.title),
      description: album.description.slice(0, ALBUM_LIMITS.description),
      coverItemId,
      itemCount: includedPosters.length,
      updatedAt: serverTimestamp(),
    });
  });

  // Delete removed items & their media copies
  for (const existingId of existingMap.keys()) {
    if (!keepIds.has(existingId)) {
      ops.push((batch) => {
        batch.delete(doc(db, 'sharedAlbums', shareCode, 'items', existingId));
      });
      if (existingMap.get(existingId)?.hasFullMedia) {
        ops.push((batch) => {
          batch.delete(doc(db, 'sharedAlbums', shareCode, 'media', existingId));
        });
      }
    }
  }

  // Add new or update changed items
  for (let index = 0; index < includedPosters.length; index++) {
    const poster = includedPosters[index];
    const existingItem = existingMap.get(poster.id);
    const shouldFetchMedia = !existingItem || refreshMediaForIds.has(poster.id);

    if (!existingItem) {
      const [thumb, full] = await Promise.all([
        fetchPrivateMediaDoc(uid, poster.posterThumbId),
        fetchPrivateMediaDoc(uid, poster.posterMediaId),
      ]);
      const thumbPayload = thumb ?? full;

      ops.push((batch) => {
        batch.set(doc(db, 'sharedAlbums', shareCode, 'items', poster.id), {
          order: index,
          title: poster.title.slice(0, FIELD_LIMITS.title),
          version: poster.version.slice(0, FIELD_LIMITS.version),
          size: poster.size.slice(0, FIELD_LIMITS.size),
          thumbMimeType: thumbPayload ? thumbPayload.mimeType : '',
          thumbDataUrl: thumbPayload ? thumbPayload.dataUrl : '',
          thumbSizeBytes: thumbPayload ? thumbPayload.sizeBytes : 0,
          hasFullMedia: Boolean(full),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
      if (full) {
        ops.push((batch) => {
          batch.set(doc(db, 'sharedAlbums', shareCode, 'media', poster.id), {
            mimeType: full.mimeType,
            dataUrl: full.dataUrl,
            sizeBytes: full.sizeBytes,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        });
      }
    } else if (shouldFetchMedia) {
      const [thumb, full] = await Promise.all([
        fetchPrivateMediaDoc(uid, poster.posterThumbId),
        fetchPrivateMediaDoc(uid, poster.posterMediaId),
      ]);
      const thumbPayload = thumb ?? full;

      ops.push((batch) => {
        batch.update(doc(db, 'sharedAlbums', shareCode, 'items', poster.id), {
          order: index,
          title: poster.title.slice(0, FIELD_LIMITS.title),
          version: poster.version.slice(0, FIELD_LIMITS.version),
          size: poster.size.slice(0, FIELD_LIMITS.size),
          thumbMimeType: thumbPayload ? thumbPayload.mimeType : '',
          thumbDataUrl: thumbPayload ? thumbPayload.dataUrl : '',
          thumbSizeBytes: thumbPayload ? thumbPayload.sizeBytes : 0,
          hasFullMedia: Boolean(full),
          updatedAt: serverTimestamp(),
        });
      });
      if (full) {
        if (existingItem.hasFullMedia) {
          ops.push((batch) => {
            batch.update(doc(db, 'sharedAlbums', shareCode, 'media', poster.id), {
              mimeType: full.mimeType,
              dataUrl: full.dataUrl,
              sizeBytes: full.sizeBytes,
              updatedAt: serverTimestamp(),
            });
          });
        } else {
          ops.push((batch) => {
            batch.set(doc(db, 'sharedAlbums', shareCode, 'media', poster.id), {
              mimeType: full.mimeType,
              dataUrl: full.dataUrl,
              sizeBytes: full.sizeBytes,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          });
        }
      } else if (existingItem.hasFullMedia) {
        ops.push((batch) => {
          batch.delete(doc(db, 'sharedAlbums', shareCode, 'media', poster.id));
        });
      }
    } else {
      // Metadata/order update only (keep existing image docs untouched to save writes)
      const existingData = existingItemsSnap.docs
        .find((d) => d.id === poster.id)
        ?.data();
      const unchanged =
        existingData &&
        existingData.order === index &&
        existingData.title === poster.title.slice(0, FIELD_LIMITS.title) &&
        existingData.version === poster.version.slice(0, FIELD_LIMITS.version) &&
        existingData.size === poster.size.slice(0, FIELD_LIMITS.size);

      if (!unchanged && existingData) {
        ops.push((batch) => {
          batch.update(doc(db, 'sharedAlbums', shareCode, 'items', poster.id), {
            order: index,
            title: poster.title.slice(0, FIELD_LIMITS.title),
            version: poster.version.slice(0, FIELD_LIMITS.version),
            size: poster.size.slice(0, FIELD_LIMITS.size),
            thumbMimeType: existingData.thumbMimeType ?? '',
            thumbDataUrl: existingData.thumbDataUrl ?? '',
            thumbSizeBytes: Number(existingData.thumbSizeBytes ?? 0),
            hasFullMedia: Boolean(existingData.hasFullMedia),
            updatedAt: serverTimestamp(),
          });
        });
      }
    }
  }

  try {
    await commitOperationsInChunks(ops, 300);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `sharedAlbums/${shareCode}`);
  }
}

export async function syncAlbumsAfterPosterUpdate(
  uid: string,
  albums: AlbumRecord[],
  updatedPoster: PosterRecord,
  postersById: Map<string, PosterRecord>,
  imageChanged: boolean,
): Promise<void> {
  const affected = albums.filter(
    (a) => a.shareEnabled && a.shareCode && a.posterIds.includes(updatedPoster.id),
  );
  if (affected.length === 0) return;

  const mergedMap = new Map(postersById);
  mergedMap.set(updatedPoster.id, updatedPoster);

  const refreshMediaForIds = imageChanged
    ? new Set<string>([updatedPoster.id])
    : new Set<string>();

  await Promise.all(
    affected.map((album) =>
      syncSharedAlbumCopy(uid, album, mergedMap, { refreshMediaForIds }).catch((err) => {
        console.warn('Shared album sync warning:', err);
      }),
    ),
  );
}

export async function cleanupAlbumsAfterPosterDelete(
  uid: string,
  albums: AlbumRecord[],
  deletedPosterId: string,
  postersById: Map<string, PosterRecord>,
): Promise<void> {
  const affected = albums.filter(
    (a) => a.posterIds.includes(deletedPosterId) || a.coverPosterId === deletedPosterId,
  );
  if (affected.length === 0) return;

  const nextMap = new Map(postersById);
  nextMap.delete(deletedPosterId);

  await Promise.all(
    affected.map(async (album) => {
      const nextPosterIds = album.posterIds.filter((id) => id !== deletedPosterId);
      const nextCoverId =
        album.coverPosterId === deletedPosterId ? '' : album.coverPosterId;
      try {
        await updateAlbumRecord(
          uid,
          album,
          { posterIds: nextPosterIds, coverPosterId: nextCoverId },
          nextMap,
        );
      } catch (err) {
        console.warn('Album cleanup warning after poster delete:', err);
      }
    }),
  );
}

// ============================================================
// Public Guest Read-Only Loaders (NO authentication required)
// ============================================================

const sharedMediaCache = new Map<string, string>();

export async function fetchSharedAlbumView(
  shareCode: string,
): Promise<SharedAlbumViewData | null> {
  if (!SHARE_CODE_PATTERN.test(shareCode)) return null;

  try {
    const albumSnap = await getDoc(doc(db, 'sharedAlbums', shareCode));
    if (!albumSnap.exists()) return null;

    const d = albumSnap.data();
    const itemsSnap = await getDocs(
      query(
        collection(db, 'sharedAlbums', shareCode, 'items'),
        orderBy('order', 'asc'),
      ),
    );

    const items: SharedAlbumItemRecord[] = itemsSnap.docs.map((itemDoc) => {
      const row = itemDoc.data();
      return {
        id: itemDoc.id,
        order: Number(row.order ?? 0),
        title: String(row.title ?? ''),
        version: String(row.version ?? ''),
        size: String(row.size ?? ''),
        thumbMimeType:
          row.thumbMimeType === 'image/webp' || row.thumbMimeType === 'image/jpeg'
            ? row.thumbMimeType
            : '',
        thumbDataUrl: typeof row.thumbDataUrl === 'string' ? row.thumbDataUrl : '',
        thumbSizeBytes: Number(row.thumbSizeBytes ?? 0),
        hasFullMedia: Boolean(row.hasFullMedia),
      };
    });

    return {
      album: {
        title: String(d.title ?? ''),
        description: String(d.description ?? ''),
        coverItemId: String(d.coverItemId ?? ''),
        itemCount: Number(d.itemCount ?? items.length),
        updatedAt: d.updatedAt,
      },
      items,
    };
  } catch (error) {
    const code = (error as { code?: string })?.code ?? '';
    if (code === 'permission-denied' || code === 'not-found') {
      return null;
    }
    throw error;
  }
}

export async function fetchSharedItemFullMedia(
  shareCode: string,
  itemId: string,
): Promise<string | null> {
  if (!SHARE_CODE_PATTERN.test(shareCode) || !ID_PATTERN.test(itemId)) {
    return null;
  }
  const key = `${shareCode}/${itemId}`;
  const cached = sharedMediaCache.get(key);
  if (cached) return cached;

  try {
    const snap = await getDoc(doc(db, 'sharedAlbums', shareCode, 'media', itemId));
    if (!snap.exists()) return null;
    const dataUrl = snap.data().dataUrl;
    if (typeof dataUrl === 'string' && dataUrl.startsWith('data:image/')) {
      if (sharedMediaCache.size > 120) {
        const oldest = sharedMediaCache.keys().next().value;
        if (oldest) sharedMediaCache.delete(oldest);
      }
      sharedMediaCache.set(key, dataUrl);
      return dataUrl;
    }
    return null;
  } catch {
    return null;
  }
}
