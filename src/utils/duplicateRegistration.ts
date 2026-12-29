import { normalizeMobile } from './registrationLogic';
import { SlipCandidateDetails } from './slipImage';

// =====================================================================
// लोकल डुप्लिकेट रजिस्ट्रेशन पहचान (src/utils/duplicateRegistration.ts)
// सफल सबमिशन का रिकॉर्ड ब्राउज़र के localStorage में (अधिकतम 20) रखता है।
// इससे बिना सर्वर पर लोड डाले उसी फ़ोन/ब्राउज़र पर दोबारा सबमिशन रोकने और
// पुरानी स्लिप फिर से डाउनलोड करने की सुविधा मिलती है।
// =====================================================================
export const SAVED_REGISTRATIONS_STORAGE_KEY = 'jobfair_saved_registrations_v1';
const MAX_SAVED_REGISTRATIONS = 20;

export interface SavedRegistrationRecord {
  eventName: string;
  eventDate: string;
  candidateName: string;
  mobile: string;
  registrationId: string;
  summary?: SlipCandidateDetails;
}

export interface RegistrationMatchQuery {
  eventName: string;
  eventDate: string;
  candidateName: string;
  mobile: string;
}

export function normalizeMatchText(value: string): string {
  return String(value || '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export function isMatchingRegistration(
  record: SavedRegistrationRecord,
  query: RegistrationMatchQuery,
): boolean {
  const queryEvent = normalizeMatchText(query.eventName);
  const queryDate = normalizeMatchText(query.eventDate);
  const queryName = normalizeMatchText(query.candidateName);
  const queryMobile = normalizeMobile(query.mobile);

  if (!queryEvent || !queryDate || !queryName || !queryMobile) {
    return false;
  }

  return (
    normalizeMatchText(record.eventName) === queryEvent &&
    normalizeMatchText(record.eventDate) === queryDate &&
    normalizeMatchText(record.candidateName) === queryName &&
    normalizeMobile(record.mobile) === queryMobile
  );
}

export function findMatchingRegistration(
  records: SavedRegistrationRecord[],
  query: RegistrationMatchQuery,
): SavedRegistrationRecord | null {
  for (const record of records) {
    if (isMatchingRegistration(record, query)) {
      return record;
    }
  }
  return null;
}

export function upsertSavedRegistrationRecord(
  records: SavedRegistrationRecord[],
  nextRecord: SavedRegistrationRecord,
  maxEntries: number = MAX_SAVED_REGISTRATIONS,
): SavedRegistrationRecord[] {
  const filtered = records.filter((existing) => !isMatchingRegistration(existing, nextRecord));
  return [nextRecord, ...filtered].slice(0, maxEntries);
}

function getDefaultStorage(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

function isValidSavedRecord(item: unknown): item is SavedRegistrationRecord {
  if (!item || typeof item !== 'object') return false;
  const r = item as Partial<SavedRegistrationRecord>;
  return (
    typeof r.eventName === 'string' &&
    typeof r.eventDate === 'string' &&
    typeof r.candidateName === 'string' &&
    typeof r.mobile === 'string' &&
    typeof r.registrationId === 'string' &&
    r.registrationId.trim().length > 0
  );
}

export function loadSavedRegistrations(
  storage: Storage | null = getDefaultStorage(),
): SavedRegistrationRecord[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(SAVED_REGISTRATIONS_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isValidSavedRecord);
  } catch {
    return [];
  }
}

export function findLocalDuplicateRegistration(
  query: RegistrationMatchQuery,
  storage: Storage | null = getDefaultStorage(),
): SavedRegistrationRecord | null {
  const records = loadSavedRegistrations(storage);
  return findMatchingRegistration(records, query);
}

export function saveRegistrationToLocalStorage(
  record: SavedRegistrationRecord,
  storage: Storage | null = getDefaultStorage(),
): void {
  if (!storage || !record.registrationId.trim()) return;
  try {
    const existing = loadSavedRegistrations(storage);
    const updated = upsertSavedRegistrationRecord(existing, {
      ...record,
      mobile: normalizeMobile(record.mobile),
    });
    storage.setItem(SAVED_REGISTRATIONS_STORAGE_KEY, JSON.stringify(updated));
  } catch {
    // Never block registration if localStorage is unavailable or full.
  }
}
