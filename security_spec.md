# Security Specification — Job Fair Firebase Migration

## 1. Data Invariants
1. **PII Isolation**: Candidate records (`/events/{eventKey}/registrations/{requestId}`) contain personally identifiable information (`candidateName`, `fatherName`, `dob`, `mobile`, `email`, `address`). Public/unauthenticated users can NEVER `get` or `list` candidate registrations. Only verified administrators (`isAdmin()`) may read or list them.
2. **Append-Only Integrity**: Submitted registrations and receipts can NEVER be updated or deleted from client SDKs (`allow update, delete: if false;`).
3. **Atomic 3-Document Commit**: Creating a registration MUST atomically commit:
   - `/events/{eventKey}/registrations/{requestId}` (candidate record)
   - `/events/{eventKey}/receipts/{requestId}` (non-PII idempotency receipt)
   - `/events/{eventKey}/counters/main` (counter incremented by exactly `+1`)
   Verified via `existsAfter` and `getAfter` in `firestore.rules`.
4. **Sequential Registration ID Binding**: `registrationId` must match `^[A-Z]{1,6}[0-9]{4,}$` and its numeric suffix must equal `serialNo`, which must equal the incremented counter `lastRegNo`.
5. **Temporal Integrity**: `submittedAt` and counter `updatedAt` MUST strictly equal `request.time`.
6. **Mandatory Active Event Gate**: `/settings/activeEvent` MUST exist, match the target `eventKey`, have `registrationOpen == true`, (when `autoCloseAt` is set) satisfy `request.time < autoCloseAt`, and match `registrationId`'s prefix (`regPrefix`). Arbitrary, nonexistent, or previously active event keys are always denied.
7. **Strict Validation Synchronicity**: Every field enforces exact type, `minLength`/`maxLength`, `pattern`, enum allowlists, and cross-field rules matching `src/utils/registrationLogic.ts` and `firebase-blueprint.json`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **PII Scrape (`list` on registrations)** — Unauthenticated `getDocs('/events/mega-job-fair-2026-12-28/registrations')` -> `PERMISSION_DENIED`.
2. **PII Probe (`get` on registration)** — Unauthenticated `getDoc('/events/mega-job-fair-2026-12-28/registrations/<reqId>')` -> `PERMISSION_DENIED`.
3. **Shadow Field Injection** — Valid registration payload + `"isVerified": true` -> `PERMISSION_DENIED` (`hasOnly` rejects ghost key).
4. **Counter Manipulation Without Registration** — Increment `/events/mega-job-fair-2026-12-28/counters/main` alone -> `PERMISSION_DENIED` (`existsAfter` fails).
5. **Registration Without Counter Increment** — Create registration doc alone without updating `counters/main` -> `PERMISSION_DENIED` (`getAfter` fails).
6. **Counter Skip / ID Reuse** — Set `lastRegNo: 999` when current is `1` -> `PERMISSION_DENIED` (`lastRegNo == existing().lastRegNo + 1` fails).
7. **Mismatched Registration ID Suffix** — `serialNo: 2` with `registrationId: "R0099"` -> `PERMISSION_DENIED` (`int(replace(...)) == serialNo` fails).
8. **Forged Timestamp** — `submittedAt` set to a client past/future `Date` instead of `serverTimestamp()` -> `PERMISSION_DENIED` (`== request.time` fails).
9. **Haryana Missing District / Non-Haryana With District** — `state: "Haryana", district: ""` or `state: "Rajasthan", district: "Hansi"` -> `PERMISSION_DENIED`.
10. **Invalid Name / Repeated Mobile** — `candidateName: "Amit123"` or `candidateName: "Rammmm"` or `mobile: "9999999999"` -> `PERMISSION_DENIED`.
11. **Path ID Poisoning** — `requestId` shorter than 8 chars, longer than 80 chars, or containing spaces/symbols -> `PERMISSION_DENIED`.
12. **Privilege Escalation / Self-Assigned Admin** — Creating `/admins/{uid}` from client (only existing UID docs in `/admins` satisfy `isAdmin()`) -> `PERMISSION_DENIED`.
13. **Arbitrary / Closed Event Bypass** — Atomic commit to `/events/fake-event-999/...` or an old eventKey when `/settings/activeEvent` points elsewhere or is closed -> `PERMISSION_DENIED`.
14. **Mismatched Registration Prefix** — Atomic commit using `registrationId: "FAKE0001"` when `/settings/activeEvent.regPrefix` is `"R"` -> `PERMISSION_DENIED`.
