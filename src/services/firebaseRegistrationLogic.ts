import {
  ADDRESS_MAX_LENGTH,
  EMAIL_MAX_LENGTH,
  INSTITUTION_MAX_LENGTH,
  NAME_MAX_LENGTH,
  OTHER_DETAILS_MAX_LENGTH,
  normalizeMobile,
  toTitleCase,
} from '../utils/registrationLogic';

// =====================================================================
// Pure Firebase Registration Helpers (Zero SDK imports — fast node:test)
// =====================================================================

export interface FirestoreRegistrationFields {
  requestId: string;
  eventKey: string;
  serialNo: number;
  registrationId: string;
  candidateName: string;
  fatherName: string;
  dob: string;
  gender: string;
  category: string;
  mobile: string;
  email: string;
  address: string;
  state: string;
  district: string;
  qualification: string;
  streamTrade: string;
  otherDetails: string;
  institutionName: string;
  passoutYear: string;
  experienceStatus: string;
  experienceYears: string;
}

/**
 * Generates a deterministic, rules-safe Firestore document ID (1..128 chars, [a-zA-Z0-9_-])
 * from eventName and eventDate so each event gets its own isolated collection and counter.
 */
export function buildEventKey(eventName: string, eventDate: string): string {
  const combined = `${String(eventName || '').trim()}-${String(eventDate || '').trim()}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 128);
  return combined || 'default-event';
}

/**
 * Normalizes the registration prefix to 1..6 uppercase ASCII letters (defaults to 'R').
 */
export function normalizeRegPrefix(prefix?: string): string {
  const cleaned = String(prefix || '')
    .toUpperCase()
    .replace(/[^A-Z]/g, '')
    .slice(0, 6);
  return cleaned || 'R';
}

/**
 * Formats sequential registration numbers: R0001..R9999, R10000+.
 */
export function formatRegistrationId(num: number, prefix: string = 'R'): string {
  const safeNum = Math.max(1, Math.floor(num));
  const safePrefix = normalizeRegPrefix(prefix);
  const digits = String(safeNum);
  return safePrefix + (safeNum < 10000 ? `0000${digits}`.slice(-4) : digits);
}

/**
 * Resolves and clamps outgoing Firestore registration fields to match
 * firebase-blueprint.json and firestore.rules verbatim.
 */
export function buildFirestoreRegistrationFields(params: {
  payload: Record<string, string>;
  eventKey: string;
  requestId: string;
  serialNo: number;
  regPrefix?: string;
}): FirestoreRegistrationFields {
  const { payload, eventKey, requestId, serialNo, regPrefix = 'R' } = params;
  const safeSerial = Math.max(1, Math.floor(serialNo));
  const state = String(payload.state || '').trim();
  const qualification = String(payload.qualification || '').trim();
  const streamTrade = String(payload.streamTrade || '').trim();
  const experienceStatus = String(payload.experienceStatus || '').trim();
  const rawInstitution = String(payload.institutionName || '').trim();
  const otherInstitution = String(payload.otherInstitutionName || '').trim();
  const resolvedInstitution =
    qualification === 'ITI' && rawInstitution === 'Other' ? otherInstitution : rawInstitution;

  return {
    requestId: String(requestId || '').trim(),
    eventKey: String(eventKey || '').trim(),
    serialNo: safeSerial,
    registrationId: formatRegistrationId(safeSerial, regPrefix),
    candidateName: toTitleCase(String(payload.candidateName || '').replace(/\s+/g, ' ').trim()).slice(
      0,
      NAME_MAX_LENGTH,
    ),
    fatherName: toTitleCase(String(payload.fatherName || '').replace(/\s+/g, ' ').trim()).slice(
      0,
      NAME_MAX_LENGTH,
    ),
    dob: String(payload.dob || '').trim(),
    gender: String(payload.gender || '').trim(),
    category: String(payload.category || '').trim(),
    mobile: normalizeMobile(String(payload.mobile || '')),
    email: String(payload.email || '').trim().slice(0, EMAIL_MAX_LENGTH),
    address: String(payload.address || '').trim().slice(0, ADDRESS_MAX_LENGTH),
    state,
    district: state === 'Haryana' ? String(payload.district || '').trim() : '',
    qualification,
    streamTrade,
    otherDetails:
      streamTrade === 'Other'
        ? String(payload.otherDetails || '').trim().slice(0, OTHER_DETAILS_MAX_LENGTH)
        : '',
    institutionName: resolvedInstitution.slice(0, INSTITUTION_MAX_LENGTH),
    passoutYear: String(payload.passoutYear || '').trim(),
    experienceStatus,
    experienceYears:
      experienceStatus === 'Experienced' ? String(payload.experienceYears || '').trim() : '',
  };
}

/**
 * Formats a JS Date into IST string (YYYY-MM-DD HH:mm:ss).
 */
export function formatSubmittedAtIST(date: Date = new Date()): string {
  const istMs = date.getTime() + 330 * 60 * 1000;
  const d = new Date(istMs);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`;
}

/**
 * Extracts a Firestore error code from FirebaseError objects or wrapped error messages.
 */
export function extractFirestoreErrorCode(error: unknown): string {
  if (error && typeof error === 'object' && 'code' in error) {
    const code = (error as { code?: unknown }).code;
    if (typeof code === 'string' && code.trim()) {
      return code.trim().toLowerCase();
    }
  }
  const msg = error instanceof Error ? error.message : String(error || '');
  const lower = msg.toLowerCase();
  if (lower.includes('aborted')) return 'aborted';
  if (lower.includes('unavailable') || lower.includes('client is offline')) return 'unavailable';
  if (lower.includes('deadline-exceeded') || lower.includes('timed out')) return 'deadline-exceeded';
  if (lower.includes('resource-exhausted') || lower.includes('quota exceeded')) return 'resource-exhausted';
  if (lower.includes('permission-denied') || lower.includes('insufficient permissions')) return 'permission-denied';
  if (lower.includes('failed-precondition')) return 'failed-precondition';
  return '';
}

/**
 * Returns true for transient Firestore contention or network errors that are safe to retry
 * with the same idempotent requestId.
 */
export function isRetryableFirestoreError(error: unknown): boolean {
  const code = extractFirestoreErrorCode(error);
  return (
    code === 'aborted' ||
    code === 'unavailable' ||
    code === 'deadline-exceeded' ||
    code === 'internal' ||
    code === 'unknown'
  );
}

export function isQuotaExceededError(error: unknown): boolean {
  const msg = (error instanceof Error ? error.message : String(error || '')).toLowerCase();
  const code = extractFirestoreErrorCode(error);
  return code === 'resource-exhausted' || msg.includes('quota exceeded');
}
