import type { User } from 'firebase/auth';
import {
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  type CompressedImage,
  type PosterFormInput,
  type PosterRecord,
  sanitizePosterInput,
  sanitizeWishlistInput,
  type WishlistFormInput,
  type WishlistItem,
} from '../types/poster';
import { db, handleFirestoreError, OperationType } from './firebase';

// In-memory cache of fetched media dataUrls to avoid redundant Firestore reads
const mediaCache = new Map<string, string>();
const inFlightMedia = new Map<string, Promise<string | null>>();

function cacheKey(uid: string, mediaId: string): string {
  return `${uid}/${mediaId}`;
}

export function getCachedMediaUrl(uid: string, mediaId: string): string | null {
  if (!mediaId) return null;
  return mediaCache.get(cacheKey(uid, mediaId)) ?? null;
}

export function setCachedMediaUrl(uid: string, mediaId: string, dataUrl: string): void {
  if (!mediaId || !dataUrl) return;
  if (mediaCache.size > 400) {
    const oldest = mediaCache.keys().next().value;
    if (oldest) mediaCache.delete(oldest);
  }
  mediaCache.set(cacheKey(uid, mediaId), dataUrl);
}

export function removeCachedMediaUrl(uid: string, mediaId: string): void {
  if (!mediaId) return;
  mediaCache.delete(cacheKey(uid, mediaId));
}

export function clearMediaCache(): void {
  mediaCache.clear();
  inFlightMedia.clear();
}

export function generateSafeId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '')
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
  return `${prefix}_${rand}`.slice(0, 64);
}

export async function ensureUserProfile(user: User): Promise<void> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  const displayName = (user.displayName ?? '').trim().slice(0, 120);
  const email = (user.email ?? '').trim().slice(0, 200);
  const photoURL = (user.photoURL ?? '').trim().slice(0, 500);

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        ownerId: user.uid,
        displayName,
        email,
        photoURL,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const existing = snap.data();
      if (
        existing.displayName !== displayName ||
        existing.email !== email ||
        existing.photoURL !== photoURL
      ) {
        await updateDoc(ref, {
          displayName,
          email,
          photoURL,
          updatedAt: serverTimestamp(),
        });
      }
    }
  } catch (error) {
    const msg = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
    if (msg.includes('offline') || msg.includes('unavailable')) {
      return;
    }
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchMediaDataUrl(uid: string, mediaId: string): Promise<string | null> {
  if (!uid || !mediaId) return null;
  const key = cacheKey(uid, mediaId);
  const cached = mediaCache.get(key);
  if (cached) return cached;

  const existingPromise = inFlightMedia.get(key);
  if (existingPromise) return existingPromise;

  const path = `users/${uid}/media/${mediaId}`;
  const promise = (async () => {
    try {
      const snap = await getDoc(doc(db, 'users', uid, 'media', mediaId));
      if (!snap.exists()) return null;
      const dataUrl = snap.data().dataUrl;
      if (typeof dataUrl === 'string' && dataUrl.startsWith('data:image/')) {
        setCachedMediaUrl(uid, mediaId, dataUrl);
        return dataUrl;
      }
      return null;
    } catch (error) {
      const msg = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
      if (msg.includes('offline') || msg.includes('unavailable')) {
        return null;
      }
      handleFirestoreError(error, OperationType.GET, path);
    } finally {
      inFlightMedia.delete(key);
    }
  })();

  inFlightMedia.set(key, promise);
  return promise;
}

export async function createPosterRecord(
  uid: string,
  rawInput: PosterFormInput,
  posterImage: CompressedImage,
  thumbImage: CompressedImage,
  ticketImage: CompressedImage | null,
  convertFromWishId?: string | null,
): Promise<string> {
  const sanitized = sanitizePosterInput(rawInput);
  if (!sanitized.title) {
    throw new Error('請輸入片名。');
  }

  const posterId = generateSafeId('pst');
  const posterMediaId = generateSafeId('med_p');
  const posterThumbId = generateSafeId('med_t');
  const ticketMediaId = ticketImage ? generateSafeId('med_k') : '';

  const batch = writeBatch(db);
  const posterRef = doc(db, 'users', uid, 'posters', posterId);
  const posterMediaRef = doc(db, 'users', uid, 'media', posterMediaId);
  const thumbMediaRef = doc(db, 'users', uid, 'media', posterThumbId);

  batch.set(posterRef, {
    ownerId: uid,
    ...sanitized,
    posterMediaId,
    posterThumbId,
    ticketMediaId,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(posterMediaRef, {
    ownerId: uid,
    posterId,
    kind: 'poster',
    mimeType: posterImage.mimeType,
    dataUrl: posterImage.dataUrl,
    width: posterImage.width,
    height: posterImage.height,
    sizeBytes: posterImage.sizeBytes,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(thumbMediaRef, {
    ownerId: uid,
    posterId,
    kind: 'thumb',
    mimeType: thumbImage.mimeType,
    dataUrl: thumbImage.dataUrl,
    width: thumbImage.width,
    height: thumbImage.height,
    sizeBytes: thumbImage.sizeBytes,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  if (ticketImage && ticketMediaId) {
    const ticketMediaRef = doc(db, 'users', uid, 'media', ticketMediaId);
    batch.set(ticketMediaRef, {
      ownerId: uid,
      posterId,
      kind: 'ticket',
      mimeType: ticketImage.mimeType,
      dataUrl: ticketImage.dataUrl,
      width: ticketImage.width,
      height: ticketImage.height,
      sizeBytes: ticketImage.sizeBytes,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  if (convertFromWishId) {
    batch.delete(doc(db, 'users', uid, 'wishlist', convertFromWishId));
  }

  setCachedMediaUrl(uid, posterMediaId, posterImage.dataUrl);
  setCachedMediaUrl(uid, posterThumbId, thumbImage.dataUrl);
  if (ticketImage && ticketMediaId) {
    setCachedMediaUrl(uid, ticketMediaId, ticketImage.dataUrl);
  }

  try {
    await batch.commit();
    return posterId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}/posters/${posterId}`);
  }
}

export async function updatePosterRecord(
  uid: string,
  existing: PosterRecord,
  rawInput: PosterFormInput,
  newPosterImages: { poster: CompressedImage; thumb: CompressedImage } | null,
  newTicketImage: CompressedImage | null,
  removeTicket: boolean,
): Promise<{
  posterMediaId: string;
  posterThumbId: string;
  ticketMediaId: string;
}> {
  const sanitized = sanitizePosterInput(rawInput);
  if (!sanitized.title) {
    throw new Error('請輸入片名。');
  }

  const batch = writeBatch(db);
  const posterRef = doc(db, 'users', uid, 'posters', existing.id);

  let nextPosterMediaId = existing.posterMediaId;
  let nextPosterThumbId = existing.posterThumbId;
  let nextTicketMediaId = existing.ticketMediaId;
  const mediaChanged = Boolean(
    newPosterImages || newTicketImage || (removeTicket && existing.ticketMediaId),
  );

  if (newPosterImages) {
    nextPosterMediaId = generateSafeId('med_p');
    nextPosterThumbId = generateSafeId('med_t');

    batch.set(doc(db, 'users', uid, 'media', nextPosterMediaId), {
      ownerId: uid,
      posterId: existing.id,
      kind: 'poster',
      mimeType: newPosterImages.poster.mimeType,
      dataUrl: newPosterImages.poster.dataUrl,
      width: newPosterImages.poster.width,
      height: newPosterImages.poster.height,
      sizeBytes: newPosterImages.poster.sizeBytes,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'users', uid, 'media', nextPosterThumbId), {
      ownerId: uid,
      posterId: existing.id,
      kind: 'thumb',
      mimeType: newPosterImages.thumb.mimeType,
      dataUrl: newPosterImages.thumb.dataUrl,
      width: newPosterImages.thumb.width,
      height: newPosterImages.thumb.height,
      sizeBytes: newPosterImages.thumb.sizeBytes,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    if (existing.posterMediaId) {
      batch.delete(doc(db, 'users', uid, 'media', existing.posterMediaId));
    }
    if (existing.posterThumbId) {
      batch.delete(doc(db, 'users', uid, 'media', existing.posterThumbId));
    }

    setCachedMediaUrl(uid, nextPosterMediaId, newPosterImages.poster.dataUrl);
    setCachedMediaUrl(uid, nextPosterThumbId, newPosterImages.thumb.dataUrl);
  }

  if (newTicketImage) {
    nextTicketMediaId = generateSafeId('med_k');
    batch.set(doc(db, 'users', uid, 'media', nextTicketMediaId), {
      ownerId: uid,
      posterId: existing.id,
      kind: 'ticket',
      mimeType: newTicketImage.mimeType,
      dataUrl: newTicketImage.dataUrl,
      width: newTicketImage.width,
      height: newTicketImage.height,
      sizeBytes: newTicketImage.sizeBytes,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    if (existing.ticketMediaId) {
      batch.delete(doc(db, 'users', uid, 'media', existing.ticketMediaId));
    }
    setCachedMediaUrl(uid, nextTicketMediaId, newTicketImage.dataUrl);
  } else if (removeTicket && existing.ticketMediaId) {
    nextTicketMediaId = '';
    batch.delete(doc(db, 'users', uid, 'media', existing.ticketMediaId));
    removeCachedMediaUrl(uid, existing.ticketMediaId);
  }

  if (mediaChanged) {
    batch.update(posterRef, {
      ...sanitized,
      posterMediaId: nextPosterMediaId,
      posterThumbId: nextPosterThumbId,
      ticketMediaId: nextTicketMediaId,
      updatedAt: serverTimestamp(),
    });
  } else {
    batch.update(posterRef, {
      ...sanitized,
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
    return {
      posterMediaId: nextPosterMediaId,
      posterThumbId: nextPosterThumbId,
      ticketMediaId: nextTicketMediaId,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}/posters/${existing.id}`);
  }
}

export async function togglePosterTrade(
  uid: string,
  posterId: string,
  forTrade: boolean,
  tradeNote: string,
): Promise<void> {
  const path = `users/${uid}/posters/${posterId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'posters', posterId), {
      forTrade,
      tradeNote: tradeNote.trim().slice(0, 200),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deletePosterRecord(uid: string, poster: PosterRecord): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'users', uid, 'posters', poster.id));

  if (poster.posterMediaId) {
    batch.delete(doc(db, 'users', uid, 'media', poster.posterMediaId));
  }
  if (poster.posterThumbId) {
    batch.delete(doc(db, 'users', uid, 'media', poster.posterThumbId));
  }
  if (poster.ticketMediaId) {
    batch.delete(doc(db, 'users', uid, 'media', poster.ticketMediaId));
  }

  try {
    await batch.commit();
    removeCachedMediaUrl(uid, poster.posterMediaId);
    removeCachedMediaUrl(uid, poster.posterThumbId);
    removeCachedMediaUrl(uid, poster.ticketMediaId);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}/posters/${poster.id}`);
  }
}

// Wishlist CRUD
export async function createWishlistItem(
  uid: string,
  rawInput: WishlistFormInput,
): Promise<string> {
  const sanitized = sanitizeWishlistInput(rawInput);
  if (!sanitized.title) {
    throw new Error('請輸入片名。');
  }
  const wishId = generateSafeId('wsh');
  const path = `users/${uid}/wishlist/${wishId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'wishlist', wishId), {
      ownerId: uid,
      ...sanitized,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return wishId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateWishlistItem(
  uid: string,
  item: WishlistItem,
  rawInput: WishlistFormInput,
): Promise<void> {
  const sanitized = sanitizeWishlistInput(rawInput);
  if (!sanitized.title) {
    throw new Error('請輸入片名。');
  }
  const path = `users/${uid}/wishlist/${item.id}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'wishlist', item.id), {
      ...sanitized,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteWishlistItem(uid: string, wishId: string): Promise<void> {
  const path = `users/${uid}/wishlist/${wishId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'wishlist', wishId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
