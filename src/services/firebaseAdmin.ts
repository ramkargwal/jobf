import {
  User,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  Timestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import {
  ActiveEventState,
  AdminEventListItem,
  AdminRegistrationRecord,
  buildCsvFilename,
  buildRegistrationsCsv,
} from '../utils/adminLogic';
import { normalizeMobile } from '../utils/registrationLogic';
import {
  formatSubmittedAtIST,
  isQuotaExceededError,
} from './firebaseRegistrationLogic';

// =====================================================================
// Firebase Auth & Admin Firestore Service (src/services/firebaseAdmin.ts)
// =====================================================================

function toMillis(value: unknown): number | null {
  if (value instanceof Timestamp) return value.toMillis();
  if (
    value &&
    typeof value === 'object' &&
    'toMillis' in value &&
    typeof (value as { toMillis: () => number }).toMillis === 'function'
  ) {
    return (value as { toMillis: () => number }).toMillis();
  }
  return null;
}

function toIstText(value: unknown): string {
  const ms = toMillis(value);
  return ms !== null ? formatSubmittedAtIST(new Date(ms)) : '';
}

function mapRegistrationDoc(
  data: Record<string, unknown>,
  eventMeta?: { eventName?: string; eventDate?: string },
): AdminRegistrationRecord {
  return {
    requestId: String(data.requestId || ''),
    eventKey: String(data.eventKey || ''),
    eventName: eventMeta?.eventName,
    eventDate: eventMeta?.eventDate,
    serialNo: Number(data.serialNo || 0),
    registrationId: String(data.registrationId || ''),
    submittedAtText: toIstText(data.submittedAt),
    candidateName: String(data.candidateName || ''),
    fatherName: String(data.fatherName || ''),
    dob: String(data.dob || ''),
    gender: String(data.gender || ''),
    category: String(data.category || ''),
    mobile: String(data.mobile || ''),
    email: String(data.email || ''),
    address: String(data.address || ''),
    state: String(data.state || ''),
    district: String(data.district || ''),
    qualification: String(data.qualification || ''),
    streamTrade: String(data.streamTrade || ''),
    otherDetails: String(data.otherDetails || ''),
    institutionName: String(data.institutionName || ''),
    passoutYear: String(data.passoutYear || ''),
    experienceStatus: String(data.experienceStatus || ''),
    experienceYears: String(data.experienceYears || ''),
  };
}

/**
 * Single 1-read fetch of the live event configuration at /settings/activeEvent.
 * Returns null if the admin has not saved dynamic settings yet (fallback to eventConfig.ts).
 */
export async function fetchActiveEventSettings(): Promise<ActiveEventState | null> {
  try {
    const snap = await getDoc(doc(db, 'settings', 'activeEvent'));
    if (!snap.exists()) return null;
    const data = snap.data();
    if (
      !data ||
      typeof data.eventName !== 'string' ||
      !data.eventName.trim() ||
      typeof data.eventDate !== 'string' ||
      !data.eventDate.trim() ||
      typeof data.eventKey !== 'string' ||
      !data.eventKey.trim()
    ) {
      return null;
    }
    const rawPrefix = typeof data.regPrefix === 'string' ? data.regPrefix.trim().toUpperCase() : 'R';
    return {
      instituteName: String(data.instituteName || 'Government ITI Hansi'),
      eventName: String(data.eventName),
      eventDate: String(data.eventDate),
      eventKey: data.eventKey.trim(),
      regPrefix: /^[A-Z]{1,6}$/.test(rawPrefix) ? rawPrefix : 'R',
      registrationOpen: Boolean(data.registrationOpen),
      autoCloseAtMs: toMillis(data.autoCloseAt),
      closedMessage: String(
        data.closedMessage ||
          'Online registration for this event is now closed. Please check back for upcoming events.',
      ),
      source: 'firebase',
    };
  } catch {
    // Gracefully fall back to static eventConfig.ts if offline or rules not yet deployed.
    return null;
  }
}

export function subscribeAdminAuth(callback: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, callback);
}

export async function signInAdmin(email: string, password: string): Promise<User> {
  const credential = await signInWithEmailAndPassword(auth, email.trim(), password);
  return credential.user;
}

export async function signOutAdmin(): Promise<void> {
  await signOut(auth);
}

export async function sendAdminPasswordReset(email: string): Promise<void> {
  await sendPasswordResetEmail(auth, email.trim());
}

export interface EventCounterStats {
  totalCount: number;
  lastUpdatedAtMs: number | null;
}

function rethrowAdminFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string,
  fallbackMessage: string,
): never {
  if (isQuotaExceededError(error)) {
    throw new Error('Daily Firestore quota reached. It resets at midnight Pacific time.');
  }
  try {
    handleFirestoreError(error, operationType, path);
  } catch {
    // Logged for diagnostics.
  }
  throw new Error(fallbackMessage);
}

/**
 * Reads only the single non-PII counter document (1 Read total, regardless of registration count).
 */
export async function fetchEventStats(eventKey: string): Promise<EventCounterStats> {
  const path = `events/${eventKey}/counters/main`;
  try {
    const snap = await getDoc(doc(db, 'events', eventKey, 'counters', 'main'));
    if (!snap.exists()) {
      return { totalCount: 0, lastUpdatedAtMs: null };
    }
    const data = snap.data();
    return {
      totalCount: typeof data.lastRegNo === 'number' ? data.lastRegNo : 0,
      lastUpdatedAtMs: toMillis(data.updatedAt),
    };
  } catch (error) {
    rethrowAdminFirestoreError(
      error,
      OperationType.GET,
      path,
      'Unable to load registration count right now.',
    );
  }
}

/**
 * Lists saved events from /events (bounded at limit(100); 1 Read per event doc).
 */
export async function fetchEventsList(): Promise<AdminEventListItem[]> {
  const path = 'events';
  try {
    const q = query(collection(db, 'events'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        eventKey: d.id,
        eventName: String(data.eventName || d.id),
        eventDate: String(data.eventDate || ''),
        regPrefix: String(data.regPrefix || 'R'),
        registrationOpen: Boolean(data.registrationOpen),
        autoCloseAtMs: toMillis(data.autoCloseAt),
        updatedAtMs: toMillis(data.updatedAt),
      };
    });
  } catch (error) {
    rethrowAdminFirestoreError(
      error,
      OperationType.LIST,
      path,
      'Unable to load events list. Check that your account is listed as Admin in Firebase.',
    );
  }
}

/**
 * Atomically saves both /settings/activeEvent and /events/{eventKey} (2 Writes total).
 * When switching away from an open previous event, also marks it registrationOpen: false
 * inside the same batch so dropdowns never show two events as [Open].
 */
export async function saveAdminEventSettings(params: {
  instituteName: string;
  eventName: string;
  eventDate: string;
  eventKey: string;
  regPrefix: string;
  registrationOpen: boolean;
  autoCloseAtMs: number | null;
  closedMessage: string;
  previousEventToClose?: {
    eventKey: string;
    eventName: string;
    eventDate: string;
    regPrefix: string;
    autoCloseAtMs: number | null;
  };
}): Promise<void> {
  const batch = writeBatch(db);
  const activeRef = doc(db, 'settings', 'activeEvent');
  const eventRef = doc(db, 'events', params.eventKey);
  const autoCloseTs =
    params.autoCloseAtMs !== null ? Timestamp.fromMillis(params.autoCloseAtMs) : null;
  const now = serverTimestamp();

  batch.set(activeRef, {
    instituteName: params.instituteName,
    eventName: params.eventName,
    eventDate: params.eventDate,
    eventKey: params.eventKey,
    regPrefix: params.regPrefix,
    registrationOpen: params.registrationOpen,
    autoCloseAt: autoCloseTs,
    closedMessage: params.closedMessage,
    updatedAt: now,
  });

  batch.set(eventRef, {
    eventName: params.eventName,
    eventDate: params.eventDate,
    regPrefix: params.regPrefix,
    registrationOpen: params.registrationOpen,
    autoCloseAt: autoCloseTs,
    updatedAt: now,
  });

  const prev = params.previousEventToClose;
  if (prev && prev.eventKey && prev.eventKey !== params.eventKey) {
    const prevRef = doc(db, 'events', prev.eventKey);
    batch.set(prevRef, {
      eventName: prev.eventName,
      eventDate: prev.eventDate,
      regPrefix: prev.regPrefix,
      registrationOpen: false,
      autoCloseAt: prev.autoCloseAtMs !== null ? Timestamp.fromMillis(prev.autoCloseAtMs) : null,
      updatedAt: now,
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    rethrowAdminFirestoreError(
      error,
      OperationType.WRITE,
      `settings/activeEvent | events/${params.eventKey}`,
      'Permission denied or unable to save settings. Confirm your Admin UID is added in Firebase.',
    );
  }
}

/**
 * Indexed exact-match search (mobile or registrationId) bounded with limit(20).
 * Uses 1 Read for 0 or 1 match, and at most 20 Reads in any situation.
 */
export async function searchEventRegistrations(params: {
  eventKey: string;
  mode: 'mobile' | 'registrationId';
  value: string;
  eventMeta?: { eventName?: string; eventDate?: string };
}): Promise<AdminRegistrationRecord[]> {
  const path = `events/${params.eventKey}/registrations`;
  const cleanValue =
    params.mode === 'mobile'
      ? normalizeMobile(params.value)
      : String(params.value || '').trim().toUpperCase();

  if (params.mode === 'mobile' ? !/^[6-9]\d{9}$/.test(cleanValue) : !cleanValue) {
    throw new Error(
      params.mode === 'mobile'
        ? 'Please enter a valid 10-digit mobile number.'
        : 'Please enter a Registration ID (e.g. R0001).',
    );
  }

  try {
    const fieldName = params.mode === 'mobile' ? 'mobile' : 'registrationId';
    const q = query(
      collection(db, 'events', params.eventKey, 'registrations'),
      where(fieldName, '==', cleanValue),
      limit(20),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapRegistrationDoc(d.data(), params.eventMeta));
  } catch (error) {
    rethrowAdminFirestoreError(
      error,
      OperationType.LIST,
      path,
      'Unable to search registrations. Check Admin permissions in Firebase.',
    );
  }
}

function triggerCsvDownload(csvText: string, filename: string): void {
  const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function fetchEventRegistrationRows(
  eventItem: Pick<AdminEventListItem, 'eventKey' | 'eventName' | 'eventDate'>,
  errorMessage: string,
): Promise<AdminRegistrationRecord[]> {
  const path = `events/${eventItem.eventKey}/registrations`;
  try {
    const q = query(
      collection(db, 'events', eventItem.eventKey, 'registrations'),
      orderBy('serialNo', 'asc'),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) =>
      mapRegistrationDoc(d.data(), {
        eventName: eventItem.eventName,
        eventDate: eventItem.eventDate,
      }),
    );
  } catch (error) {
    rethrowAdminFirestoreError(error, OperationType.LIST, path, errorMessage);
  }
}

export function exportCachedRowsCsv(
  rows: AdminRegistrationRecord[],
  eventItem: Pick<AdminEventListItem, 'eventName' | 'eventDate'>,
): void {
  const csv = buildRegistrationsCsv(rows, { includeEventMeta: true });
  triggerCsvDownload(
    csv,
    buildCsvFilename({ eventName: eventItem.eventName, eventDate: eventItem.eventDate }),
  );
}

/**
 * Exports registrations strictly for ONE event folder (bills only that event's docs).
 * Returns the fetched rows so AdminPanel can cache them and compute instant summaries with 0 extra Reads.
 */
export async function downloadSingleEventCsv(
  eventItem: Pick<AdminEventListItem, 'eventKey' | 'eventName' | 'eventDate'>,
): Promise<{ count: number; rows: AdminRegistrationRecord[] }> {
  const rows = await fetchEventRegistrationRows(
    eventItem,
    'Unable to export CSV for this event. Check Admin permissions in Firebase.',
  );
  exportCachedRowsCsv(rows, eventItem);
  return { count: rows.length, rows };
}

export function exportCachedAllEventsCsv(rows: AdminRegistrationRecord[]): void {
  const csv = buildRegistrationsCsv(rows, { includeEventMeta: true });
  triggerCsvDownload(csv, buildCsvFilename({ isAllEvents: true }));
}

/**
 * Exports registrations across all listed events sequentially into one CSV file.
 * Returns combined and per-event rows so AdminPanel can cache them (0 Reads on re-download).
 */
export async function downloadAllEventsCsv(
  events: Array<Pick<AdminEventListItem, 'eventKey' | 'eventName' | 'eventDate'>>,
): Promise<{
  count: number;
  rows: AdminRegistrationRecord[];
  byEvent: Record<string, AdminRegistrationRecord[]>;
}> {
  const allRows: AdminRegistrationRecord[] = [];
  const byEvent: Record<string, AdminRegistrationRecord[]> = {};
  for (const ev of events) {
    const rows = await fetchEventRegistrationRows(
      ev,
      `Unable to export registrations for ${ev.eventName}.`,
    );
    byEvent[ev.eventKey] = rows;
    allRows.push(...rows);
  }
  exportCachedAllEventsCsv(allRows);
  return { count: allRows.length, rows: allRows, byEvent };
}
