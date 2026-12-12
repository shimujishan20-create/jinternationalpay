# MUKTA Security Specification (Phase 0)

## Data Invariants
1. **Default Deny**: Every unmatched path in Firestore is rejected for both read and write.
2. **PII Isolation**: User email addresses and balances live exclusively under `/users/{userId}` with no `allow list` for standard users; only the verified owner (`request.auth.uid == userId`) or a verified admin may read `/users/{userId}`.
3. **Subcollection Master Gate**: Documents under `/users/{userId}/transactions`, `/orders`, `/paymentMethods`, and `/supportMessages` require the parent `/users/{userId}` document to exist (or be atomically created via `existsAfter` during initial welcome-bonus registration) and strictly match `userId == request.auth.uid`.
4. **Action-Based Updates & Strict Keys**: Every `create` checks `hasAll` and `hasOnly`. Every `update` wraps all branches in `isValid[Entity](incoming())` and uses `incoming().diff(existing()).affectedKeys().hasOnly([...])`.
5. **Terminal State Locking**: Transactions and orders in `completed` or `cancelled` status are immutable for standard users.
6. **Temporal Integrity & Immutability**: `createdAt` must equal `request.time` on `create` and remain unchanged on `update`. `updatedAt` must equal `request.time` on both `create` and `update`. `uid`, `userId`, `id`, and `referralCode` are immutable after creation.
7. **Referral Directory Privacy**: `/referralDirectory/{code}` contains zero PII (only `code`, `ownerUid`, `memberCount`, timestamps), disables `list` queries entirely, and allows non-owner verified users only a single-step `memberCount == existing().memberCount + 1` increment.
8. **Verified Auth Only**: All standard user reads and writes require `request.auth != null && request.auth.token.email_verified == true`.

## The "Dirty Dozen" Attack Payloads (Must Return PERMISSION_DENIED)
1. **Unauthenticated read** of `/users/victimUid`.
2. **Cross-user PII get** by `attackerUid` reading `/users/victimUid`.
3. **Blanket user scraping** via `list` query on `/users`.
4. **Shadow field injection** creating `/users/attackerUid` with extra key `{ isAdmin: true }`.
5. **Unverified email spoof** where `request.auth.token.email == 'shimujishan20@gmail.com'` and `email_verified == false`.
6. **Identity spoofing** creating `/users/attackerUid/transactions/tx1` with `userId: 'victimUid'`.
7. **ID poisoning** creating a transaction with a 200-character or `../bad` document ID.
8. **Initial balance inflation** creating `/users/attackerUid` with `balance: 99999` instead of `5.50`.
9. **Terminal state bypass** updating a `completed` order in `/users/attackerUid/orders/ord1` back to `active`.
10. **Value poisoning** updating `/users/attackerUid` setting `language: 12345` or a 10KB `displayName`.
11. **Client timestamp forgery** creating a transaction with a backdated `createdAt` not equal to `request.time`.
12. **Referral code hijacking** updating `/referralDirectory/MK1234` as a non-owner to change `ownerUid` or jump `memberCount` by `+100`.
