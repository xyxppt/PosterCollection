# Security Specification — 影藏海報 (Movie Poster Archive)

## 1. Data Invariants

1. **Strict Single-Tenant Ownership**: Every document under `/users/{userId}`, `/users/{userId}/posters/{posterId}`, and `/users/{userId}/media/{mediaId}` can only be read, listed, created, updated, or deleted by the authenticated user whose `request.auth.uid == userId` and `data.ownerId == request.auth.uid`.
2. **PII Isolation**: User profile documents contain `email`, so `get` is restricted strictly to `isOwner(userId)` and `list` is denied.
3. **Separated Media Storage**: Poster metadata documents contain zero base64 image payloads; compressed images live strictly in `/users/{userId}/media/{mediaId}`.
4. **Atomic Media Integrity**: Creating a `PosterRecord` requires `existsAfter()` for both its `posterMediaId` and `posterThumbId` documents in the same commit. Creating a `PosterMedia` document requires `existsAfter()` for its parent `posterId`.
5. **Verified Identity & Temporal Integrity**: All write operations mandate `request.auth.token.email_verified == true`. `createdAt` must equal `request.time` on creation and is immutable on update; `updatedAt` must equal `request.time` on both creation and update.
6. **Size & Type Hardening**: Every string field enforces strict `.size()` bounds matching `firebase-blueprint.json`, IDs match `^[a-zA-Z0-9_\-]+$` (`<= 128`), and `dataUrl` is strictly capped at `<= 750000` characters and must begin with `data:image/(webp|jpeg);base64,`.

## 2. The "Dirty Dozen" Attack Payloads (All Must Return PERMISSION_DENIED)

1. **Cross-user read**: User B attempts `get` on `/users/{userA}/posters/p1`.
2. **Cross-user list**: User B attempts `list` on `/users/{userA}/posters`.
3. **Cross-user media steal**: User B attempts `get` on `/users/{userA}/media/m1`.
4. **Owner spoofing on create**: User A creates `/users/{userA}/posters/p1` with `ownerId: userB`.
5. **Shadow / ghost field injection**: User A creates poster with extra field `isAdmin: true`.
6. **Profile email scraping**: User B attempts `get` on `/users/{userA}` or `list` on `/users`.
7. **Unverified email write**: Token with `email_verified: false` writes to `/users/{userA}/posters/p1`.
8. **Immutable ownerId hijack on update**: User A updates `ownerId` to `userB`.
9. **Immutable createdAt tampering on update**: User A alters `createdAt` during edit.
10. **Client-forged timestamp**: User A sends a hardcoded past `updatedAt` instead of `request.time`.
11. **Oversized media / MIME poisoning**: User A writes `dataUrl` of `data:text/html;base64,...` or length `> 750000`.
12. **Orphaned poster / ID poisoning**: User A creates a poster whose ID contains invalid chars/length `> 128`, or references a non-existent `posterMediaId`.

## 3. Poster Album Sharing Invariants (Additive)

1. **Non-destructive references**: `/users/{userId}/albums/{albumId}` stores only `posterIds` references (`<= 100`). Deleting or removing posters from an album never affects `/users/{userId}/posters` or `/users/{userId}/media`.
2. **Zero-account-data public copy**: Public documents under `/sharedAlbums/{shareCode}` contain NO `ownerId`, `email`, `displayName`, `photoURL`, or `albumId`. Ownership is enforced strictly via the owner-only `/sharedAlbumOwners/{shareCode}` collection.
3. **Strict public allowlist**: `/sharedAlbums/{shareCode}/items/{itemId}` exposes ONLY `order`, `title`, `version`, `size`, thumbnail fields, and `hasFullMedia`. Private fields (`cost`, `storageLocation`, `notes`, `companions`, `acquiredDate`, `cinema`, `ticketMediaId`, `forTrade`, `tradeNote`) are strictly rejected by `hasOnly(...)`.
4. **No enumeration**: `allow list` is `false` on `/sharedAlbums`, `/sharedAlbumOwners`, and `/sharedAlbums/{shareCode}/media`. Only `get` by unguessable `shareCode` (16–64 URL-safe chars) is permitted.
5. **Instant revocation**: Disabling sharing deletes `/sharedAlbums/{shareCode}`, its `items`/`media` subcollections, and `/sharedAlbumOwners/{shareCode}`. Because `items` and `media` reads check `exists(/databases/$(database)/documents/sharedAlbums/$(shareCode))`, revoked links fail immediately.
6. **Additional Dirty Dozen Cases (Albums)**:
   - Unauthenticated `list` on `/sharedAlbums` -> DENIED.
   - Unauthenticated `write`/`delete` on `/sharedAlbums/{code}` -> DENIED.
   - User B modifying/deleting User A's `/sharedAlbums/{code}` or `/sharedAlbumOwners/{code}` -> DENIED.
   - Injecting `cost`, `cinema`, `notes`, `ownerId`, or `ticketMediaId` into `/sharedAlbums/{code}/items/{id}` -> DENIED.
   - Reading `/sharedAlbums/{code}/items/{id}` or `media/{id}` after parent `/sharedAlbums/{code}` is deleted -> DENIED.
   - Creating a `/users/{userA}/albums/{id}` with `posterIds.size() > 100` or invalid `shareCode` length `< 16` -> DENIED.
