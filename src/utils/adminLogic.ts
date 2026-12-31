import { isAutoCloseExpired, parseAutoCloseDateTimeIST } from './autoClose';
import { buildEventKey, normalizeRegPrefix } from '../services/firebaseRegistrationLogic';

// =====================================================================
// Pure Admin Panel Helpers (Zero Firebase SDK imports — fast node:test)
// =====================================================================

export const ADMIN_TAP_THRESHOLD = 5;
export const ADMIN_TAP_WINDOW_MS = 2500;
const IST_OFFSET_MS = 330 * 60 * 1000;

export interface TapSequenceState {
  count: number;
  lastTapAtMs: number;
}

export interface ActiveEventState {
  instituteName: string;
  eventName: string;
  eventDate: string;
  eventKey: string;
  regPrefix: string;
  registrationOpen: boolean;
  autoCloseAtMs: number | null;
  closedMessage: string;
  source: 'firebase' | 'default';
}

export interface AdminEventListItem {
  eventKey: string;
  eventName: string;
  eventDate: string;
  regPrefix: string;
  registrationOpen: boolean;
  autoCloseAtMs: number | null;
  updatedAtMs: number | null;
}

export interface AdminRegistrationRecord {
  requestId: string;
  eventKey: string;
  eventName?: string;
  eventDate?: string;
  serialNo: number;
  registrationId: string;
  submittedAtText: string;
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

export interface AdminSettingsFormInput {
  instituteName: string;
  eventName: string;
  eventDate: string;
  regPrefix: string;
  registrationOpen: boolean;
  autoCloseInputIST: string; // 'YYYY-MM-DDTHH:mm' or ''
  closedMessage: string;
}

export interface AdminSettingsValidationResult {
  valid: boolean;
  errors: Partial<Record<keyof AdminSettingsFormInput, string>>;
  normalized?: {
    instituteName: string;
    eventName: string;
    eventDate: string;
    eventKey: string;
    regPrefix: string;
    registrationOpen: boolean;
    autoCloseAtMs: number | null;
    closedMessage: string;
  };
}

/**
 * Registers a tap/click on the event title heading.
 * Triggers when 5 consecutive taps happen within ADMIN_TAP_WINDOW_MS.
 */
export function registerAdminTap(
  prev: TapSequenceState,
  nowMs: number,
  threshold: number = ADMIN_TAP_THRESHOLD,
  windowMs: number = ADMIN_TAP_WINDOW_MS,
): { nextState: TapSequenceState; triggered: boolean } {
  const withinWindow = prev.count > 0 && nowMs - prev.lastTapAtMs <= windowMs;
  const nextCount = withinWindow ? prev.count + 1 : 1;
  if (nextCount >= threshold) {
    return {
      nextState: { count: 0, lastTapAtMs: 0 },
      triggered: true,
    };
  }
  return {
    nextState: { count: nextCount, lastTapAtMs: nowMs },
    triggered: false,
  };
}

/**
 * Converts epoch milliseconds to an HTML `datetime-local` value in IST (YYYY-MM-DDTHH:mm).
 */
export function epochMsToISTInputValue(epochMs: number | null | undefined): string {
  if (typeof epochMs !== 'number' || !Number.isFinite(epochMs) || epochMs <= 0) {
    return '';
  }
  const d = new Date(epochMs + IST_OFFSET_MS);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
}

/**
 * Formats epoch milliseconds into a readable IST date-time string for the Admin Panel.
 */
export function formatISTDisplay(epochMs: number | null | undefined): string {
  if (typeof epochMs !== 'number' || !Number.isFinite(epochMs) || epochMs <= 0) {
    return 'Not set';
  }
  const d = new Date(epochMs + IST_OFFSET_MS);
  const pad = (n: number) => String(n).padStart(2, '0');
  const months = [
    'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
    'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
  ];
  const day = pad(d.getUTCDate());
  const month = months[d.getUTCMonth()];
  const year = d.getUTCFullYear();
  let hours = d.getUTCHours();
  const minutes = pad(d.getUTCMinutes());
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12 || 12;
  return `${day} ${month} ${year}, ${hours}:${minutes} ${ampm} IST`;
}

/**
 * Returns a human-readable remaining time string until auto-close.
 */
export function formatRemainingTime(nowMs: number, autoCloseAtMs: number | null | undefined): string {
  if (typeof autoCloseAtMs !== 'number' || !Number.isFinite(autoCloseAtMs) || autoCloseAtMs <= 0) {
    return 'No auto-close timer';
  }
  const diff = autoCloseAtMs - nowMs;
  if (diff <= 0) return 'Closed (timer expired)';

  const totalMinutes = Math.floor(diff / 60000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;

  if (days > 0) return `${days}d ${hours}h ${minutes}m left`;
  if (hours > 0) return `${hours}h ${minutes}m left`;
  if (minutes > 0) return `${minutes}m left`;
  return 'Less than 1 minute left';
}

/**
 * Returns the status caption shown under Open/Closed badges.
 * Prevents showing a misleading countdown (e.g. "12h 42m left") when manually paused.
 */
export function formatEventStatusCaption(
  event: Pick<ActiveEventState, 'registrationOpen' | 'autoCloseAtMs'>,
  nowMs: number,
): string {
  if (!event.registrationOpen) return 'Closed manually';
  return formatRemainingTime(nowMs, event.autoCloseAtMs);
}

/**
 * Evaluates whether an active event is currently accepting candidate submissions.
 */
export function isActiveEventCurrentlyOpen(
  event: Pick<ActiveEventState, 'registrationOpen' | 'autoCloseAtMs'>,
  nowMs: number = Date.now(),
): boolean {
  return event.registrationOpen && !isAutoCloseExpired(nowMs, event.autoCloseAtMs);
}

/**
 * Builds the fallback ActiveEventState from the repository's default eventConfig.ts values.
 */
export function buildDefaultActiveEvent(params: {
  instituteName: string;
  eventName: string;
  eventDate: string;
  regPrefix: string;
  registrationOpen: boolean;
  autoCloseAtMs: number | null;
  closedMessage: string;
}): ActiveEventState {
  return {
    instituteName: params.instituteName,
    eventName: params.eventName,
    eventDate: params.eventDate,
    eventKey: buildEventKey(params.eventName, params.eventDate),
    regPrefix: normalizeRegPrefix(params.regPrefix),
    registrationOpen: params.registrationOpen,
    autoCloseAtMs: params.autoCloseAtMs,
    closedMessage: params.closedMessage,
    source: 'default',
  };
}

/**
 * Validates and normalizes Admin Panel event settings before writing to Firestore.
 */
export function validateAdminSettingsInput(
  input: AdminSettingsFormInput,
): AdminSettingsValidationResult {
  const errors: Partial<Record<keyof AdminSettingsFormInput, string>> = {};
  const instituteName = String(input.instituteName || '').replace(/\s+/g, ' ').trim();
  const eventName = String(input.eventName || '').replace(/\s+/g, ' ').trim();
  const eventDate = String(input.eventDate || '').replace(/\s+/g, ' ').trim();
  const rawPrefix = String(input.regPrefix || '').trim().toUpperCase();
  const closedMessage = String(input.closedMessage || '').trim();
  const autoCloseRaw = String(input.autoCloseInputIST || '').trim();

  if (!instituteName) {
    errors.instituteName = 'Institute name is required.';
  } else if (instituteName.length > 120) {
    errors.instituteName = 'Institute name must be 120 characters or fewer.';
  }

  if (!eventName) {
    errors.eventName = 'Event name is required.';
  } else if (eventName.length > 120) {
    errors.eventName = 'Event name must be 120 characters or fewer.';
  }

  if (!eventDate) {
    errors.eventDate = 'Event date is required.';
  } else if (eventDate.length > 60) {
    errors.eventDate = 'Event date must be 60 characters or fewer.';
  }

  if (!rawPrefix) {
    errors.regPrefix = 'Prefix is required (e.g. R).';
  } else if (!/^[A-Z]{1,6}$/.test(rawPrefix)) {
    errors.regPrefix = 'Use 1 to 6 English letters only (A–Z).';
  }

  let autoCloseAtMs: number | null = null;
  if (autoCloseRaw) {
    const parsed = parseAutoCloseDateTimeIST(autoCloseRaw);
    if (parsed === null) {
      errors.autoCloseInputIST = 'Enter a valid IST date and time.';
    } else {
      autoCloseAtMs = parsed;
    }
  }

  if (!closedMessage) {
    errors.closedMessage = 'Closed message is required.';
  } else if (closedMessage.length > 300) {
    errors.closedMessage = 'Closed message must be 300 characters or fewer.';
  }

  if (Object.keys(errors).length > 0) {
    return { valid: false, errors };
  }

  return {
    valid: true,
    errors: {},
    normalized: {
      instituteName,
      eventName,
      eventDate,
      eventKey: buildEventKey(eventName, eventDate),
      regPrefix: rawPrefix,
      registrationOpen: Boolean(input.registrationOpen),
      autoCloseAtMs,
      closedMessage,
    },
  };
}

/**
 * Neutralizes spreadsheet formula injection (Excel/Sheets) and escapes CSV cell per RFC 4180.
 */
export function escapeCsvCell(value: unknown): string {
  let text = value === null || value === undefined ? '' : String(value);
  // Prevent CSV formula execution if opened in Excel/Google Sheets
  if (/^[=+\-@\t\r]/.test(text)) {
    text = `'${text}`;
  }
  if (/[",\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export const CSV_COLUMNS_BASE = [
  'Registration ID',
  'Serial No',
  'Submitted At (IST)',
  'Candidate Name',
  "Father's Name",
  'Date of Birth',
  'Gender',
  'Category',
  'Mobile Number',
  'Email ID',
  'State',
  'District',
  'Full Address',
  'Qualification',
  'Stream / Trade',
  'Other Details',
  'Institution / ITI Name',
  'Passout Year',
  'Experience Status',
  'Experience Years',
  'Event Key',
] as const;

export function buildRegistrationsCsv(
  rows: AdminRegistrationRecord[],
  options: { includeEventMeta?: boolean } = {},
): string {
  const includeMeta = Boolean(options.includeEventMeta);
  const headers = includeMeta
    ? ['Event Name', 'Event Date', ...CSV_COLUMNS_BASE]
    : [...CSV_COLUMNS_BASE];

  const lines: string[] = [headers.map(escapeCsvCell).join(',')];
  for (const row of rows) {
    const baseValues = [
      row.registrationId,
      row.serialNo,
      row.submittedAtText,
      row.candidateName,
      row.fatherName,
      row.dob,
      row.gender,
      row.category,
      row.mobile,
      row.email,
      row.state,
      row.district,
      row.address,
      row.qualification,
      row.streamTrade,
      row.otherDetails,
      row.institutionName,
      row.passoutYear,
      row.experienceStatus,
      row.experienceYears,
      row.eventKey,
    ];
    const fullValues = includeMeta
      ? [row.eventName || '', row.eventDate || '', ...baseValues]
      : baseValues;
    lines.push(fullValues.map(escapeCsvCell).join(','));
  }

  // Prepend UTF-8 BOM so Microsoft Excel opens Unicode/Hindi characters cleanly.
  return `\uFEFF${lines.join('\r\n')}`;
}

export function buildCsvFilename(params: {
  eventName?: string;
  eventDate?: string;
  isAllEvents?: boolean;
}): string {
  if (params.isAllEvents) {
    return 'All-Events-Registrations.csv';
  }
  const cleanName = String(params.eventName || 'Event')
    .trim()
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'Event';
  const cleanDate = String(params.eventDate || '')
    .trim()
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleanDate ? `${cleanName}-${cleanDate}.csv` : `${cleanName}.csv`;
}

/**
 * Ensures the currently active event always appears in the Admin dropdown even before any event doc is saved.
 */
export function mergeEventsForDropdown(
  storedEvents: AdminEventListItem[],
  activeEvent: ActiveEventState,
): AdminEventListItem[] {
  const byKey = new Map<string, AdminEventListItem>();
  for (const ev of storedEvents) {
    byKey.set(ev.eventKey, ev);
  }
  if (!byKey.has(activeEvent.eventKey)) {
    byKey.set(activeEvent.eventKey, {
      eventKey: activeEvent.eventKey,
      eventName: activeEvent.eventName,
      eventDate: activeEvent.eventDate,
      regPrefix: activeEvent.regPrefix,
      registrationOpen: activeEvent.registrationOpen,
      autoCloseAtMs: activeEvent.autoCloseAtMs,
      updatedAtMs: null,
    });
  }
  return Array.from(byKey.values()).sort((a, b) => {
    const tA = a.updatedAtMs ?? 0;
    const tB = b.updatedAtMs ?? 0;
    if (tA !== tB) return tB - tA;
    return a.eventName.localeCompare(b.eventName);
  });
}

/**
 * Maps Firebase Auth error codes to concise, clear messages for the Admin Login screen.
 */
export function mapAdminAuthErrorMessage(error: unknown): string {
  const code =
    error && typeof error === 'object' && 'code' in error
      ? String((error as { code?: unknown }).code || '').toLowerCase()
      : '';
  const msg = (error instanceof Error ? error.message : String(error || '')).toLowerCase();

  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
    return 'Invalid email or password. Please check and try again.';
  }
  if (code === 'auth/invalid-email') {
    return 'Please enter a valid email address.';
  }
  if (code === 'auth/too-many-requests') {
    return 'Too many failed attempts. Please wait a few minutes and try again.';
  }
  if (code === 'auth/operation-not-allowed') {
    return 'Email/Password sign-in is not enabled yet in Firebase Console.';
  }
  if (code === 'auth/network-request-failed' || msg.includes('network')) {
    return 'Network error. Please check your internet connection and try again.';
  }
  return 'Unable to sign in right now. Please try again.';
}

export interface EventSummaryBreakdown {
  total: number;
  male: number;
  female: number;
  fresher: number;
  experienced: number;
  qualifications: Array<{ label: string; count: number }>;
  topTrades: Array<{ label: string; count: number }>;
}

/**
 * Computes compact analytics directly from already-fetched CSV rows (0 extra Firestore Reads).
 */
export function buildEventSummary(rows: AdminRegistrationRecord[]): EventSummaryBreakdown {
  let male = 0;
  let female = 0;
  let fresher = 0;
  let experienced = 0;
  const qualMap = new Map<string, number>();
  const tradeMap = new Map<string, number>();

  for (const row of rows) {
    if (row.gender === 'Male') male++;
    else if (row.gender === 'Female') female++;

    if (row.experienceStatus === 'Fresher') fresher++;
    else if (row.experienceStatus === 'Experienced') experienced++;

    const qual = row.qualification.trim();
    if (qual) qualMap.set(qual, (qualMap.get(qual) || 0) + 1);

    const trade = row.streamTrade.trim();
    if (trade) {
      const label = qual ? `${qual}: ${trade}` : trade;
      tradeMap.set(label, (tradeMap.get(label) || 0) + 1);
    }
  }

  const sortDesc = (map: Map<string, number>, maxItems?: number) => {
    const entries = Array.from(map.entries())
      .map(([label, count]) => ({ label, count }))
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
    return typeof maxItems === 'number' ? entries.slice(0, maxItems) : entries;
  };

  return {
    total: rows.length,
    male,
    female,
    fresher,
    experienced,
    qualifications: sortDesc(qualMap),
    topTrades: sortDesc(tradeMap, 5),
  };
}

/**
 * Returns an IST `datetime-local` value (YYYY-MM-DDTHH:mm) for Today 6 PM IST or Tomorrow 6 PM IST.
 */
export function buildAutoClosePresetIST(
  nowMs: number,
  preset: 'today_18' | 'tomorrow_18',
): string {
  const istNow = new Date(nowMs + IST_OFFSET_MS);
  const target = new Date(
    Date.UTC(
      istNow.getUTCFullYear(),
      istNow.getUTCMonth(),
      istNow.getUTCDate() + (preset === 'tomorrow_18' ? 1 : 0),
      18,
      0,
      0,
      0,
    ),
  );
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${target.getUTCFullYear()}-${pad(target.getUTCMonth() + 1)}-${pad(target.getUTCDate())}T${pad(target.getUTCHours())}:${pad(target.getUTCMinutes())}`;
}

