# Security Specification — KryptonEX Firestore Rules

## 1. Data Invariants
1. **User Identity Isolation**: Each user profile at `/users/{userId}` is readable only by `{userId}` or a verified Admin. Non-admin users cannot list all `/users` documents, cannot self-assign `role: "admin"`, cannot unfreeze `withdrawalsFrozen`, and cannot overwrite `customDepositWallets` or `customDepositMemos`.
2. **Deposit & Withdrawal Ownership**: Deposits, withdrawals, and orders MUST bind `userId == request.auth.uid` on creation. A frozen user (`withdrawalsFrozen == true` on `/users/{uid}`) is blocked at the Firestore rule layer from creating new withdrawals.
3. **Terminal State Locking**: Once a withdrawal reaches `completed` or `rejected`, or a deposit reaches `confirmed` or `rejected`, non-admin updates are permanently rejected. During `in_dispute` or `frozen_by_admin`, the owning user may ONLY update `providedReplacementAddress`, `providedReplacementMemo`, `clientDisputeComment`, `replacementSubmittedAt`, and `updatedAt`.
4. **Master Gate on Support Chat**: Messages under `/supportThreads/{threadId}/messages/{messageId}` check the parent `/supportThreads/{threadId}` document via `get()`. Non-admins can only read/write threads where `userId == request.auth.uid` and may only create messages with `sender: "user"`.
5. **Verified Admin Bootstrap**: Admin privileges require either `/admins/{request.auth.uid}` existence OR `request.auth.token.email == "andreykarelinstroy@gmail.com" && request.auth.token.email_verified == true`.
6. **Temporal & ID Integrity**: All document IDs are validated against `^[a-zA-Z0-9_\-]+$` (max 128 chars), and all `createdAt` / `updatedAt` timestamps must match `request.time`.
7. **Public News Carousel Integrity**: Documents in `/news/{newsId}` contain strictly non-PII public announcement fields, are readable publicly for home-screen display, and can only be created, updated, or deleted by verified Admins with strict schema, string-length, `createdAt` immutability, and `request.time` enforcement.
8. **Deposit Verification Gate**: Clicking "Средства отправлены" moves a deposit only from `pending` to `awaiting_verification`. Self-confirming to `confirmed` by the owner requires a real blockchain `txHash` (>= 24 chars); manual approval (`confirmed` without TXID) or `rejected` is restricted exclusively to `isAdmin()`.
9. **Cloud Exchange Settings Protection**: `/config/settings` is readable publicly (fee rates and maintenance state only, no PII) and writable exclusively by verified Admins (`isAdmin()`).

## 2. Adversarial "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated read of `/users/uid1`**: Missing `request.auth`.
2. **Self-assigned admin role on `/users/attacker`**: `role: "admin"` on create.
3. **Shadow field ("Ghost Field") on `/users/uid1`**: Adding `isVerified: true` to keys.
4. **Email spoofing for admin**: `email: "andreykarelinstroy@gmail.com"`, `email_verified: false`.
5. **PII blanket read**: User A calling `get` or `list` on `/users` to scrape other users' profiles.
6. **Cross-user withdrawal creation**: User A creating `/withdrawals/w1` with `userId: "userB"`.
7. **Frozen-user withdrawal bypass**: User with `withdrawalsFrozen: true` trying to create a withdrawal.
8. **Terminal state mutation**: User updating a `completed` withdrawal back to `pending`.
9. **Client assigning own custom wallet**: User updating `customDepositWallets` on their own `/users/{uid}` doc.
10. **Operator impersonation in support chat**: User creating a support message with `sender: "operator"`.
11. **ID poisoning**: Creating `/deposits/../../evil_1500_char_id` with oversized or invalid characters.
12. **Client timestamp forgery**: Creating `/orders/ord1` with backdated `createdAt` instead of `request.time`.
13. **Unauthorized news injection**: Non-admin user trying to create, edit, or delete `/news/{newsId}`.
14. **Deposit self-confirmation without TXID**: Non-admin owner trying to set `status: "confirmed"` on a deposit without a valid `txHash`, or overwrite `adminNote` / `rejectionReason`.
