import {
  FormFieldKey,
  QUALIFICATION_RADIOS,
  RegistrationFormData,
  createEmptyFormData,
} from './registrationLogic';

// =====================================================================
// फ़ॉर्म ड्राफ़्ट ऑटो-सेव (src/utils/formDraft.ts)
// कमज़ोर नेटवर्क, कॉल आने या पेज रिफ्रेश होने पर भरा हुआ डेटा न उड़े —
// इसके लिए डेटा को sessionStorage में सुरक्षित रखता है (हनीपॉट फ़ील्ड छोड़कर,
// और केवल उसी इवेंट/तारीख़ के लिए)। सफल सबमिट या नया फ़ॉर्म शुरू होने पर साफ़ हो जाता है।
// =====================================================================
export const FORM_DRAFT_STORAGE_KEY = 'jobfair_form_draft_v1';

const DRAFT_FIELDS: readonly FormFieldKey[] = [
  'candidateName',
  'fatherName',
  'dob',
  'gender',
  'category',
  'mobile',
  'email',
  'address',
  'state',
  'district',
  'qualification',
  'streamTrade',
  'otherDetails',
  'institutionName',
  'otherInstitutionName',
  'passoutYear',
  'experienceStatus',
  'experienceYears',
];

const VALID_QUALIFICATIONS = new Set<string>(QUALIFICATION_RADIOS.map((item) => item.value));

export interface FormDraftEventScope {
  eventName: string;
  eventDate: string;
}

interface StoredFormDraftPayload {
  eventName: string;
  eventDate: string;
  data: Partial<Record<FormFieldKey, string>>;
}

function normalizeScopeText(value: string): string {
  return String(value || '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function getDefaultSessionStorage(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.sessionStorage : null;
  } catch {
    return null;
  }
}

export function extractDraftFields(data: RegistrationFormData): Partial<Record<FormFieldKey, string>> {
  const extracted: Partial<Record<FormFieldKey, string>> = {};
  for (const key of DRAFT_FIELDS) {
    extracted[key] = typeof data[key] === 'string' ? data[key] : '';
  }
  return extracted;
}

export function hasMeaningfulDraftContent(data: RegistrationFormData): boolean {
  return DRAFT_FIELDS.some((key) => String(data[key] || '').trim().length > 0);
}

export function clearFormDraft(storage: Storage | null = getDefaultSessionStorage()): void {
  if (!storage) return;
  try {
    storage.removeItem(FORM_DRAFT_STORAGE_KEY);
  } catch {
    // Never block registration if sessionStorage is unavailable.
  }
}

export function saveFormDraft(
  scope: FormDraftEventScope,
  data: RegistrationFormData,
  storage: Storage | null = getDefaultSessionStorage(),
): void {
  if (!storage) return;
  try {
    if (!hasMeaningfulDraftContent(data)) {
      storage.removeItem(FORM_DRAFT_STORAGE_KEY);
      return;
    }
    const payload: StoredFormDraftPayload = {
      eventName: scope.eventName,
      eventDate: scope.eventDate,
      data: extractDraftFields(data),
    };
    storage.setItem(FORM_DRAFT_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Never block typing or submission if sessionStorage is full or restricted.
  }
}

export function loadFormDraft(
  scope: FormDraftEventScope,
  storage: Storage | null = getDefaultSessionStorage(),
): RegistrationFormData | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(FORM_DRAFT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredFormDraftPayload>;
    if (!parsed || typeof parsed !== 'object' || !parsed.data || typeof parsed.data !== 'object') {
      return null;
    }
    if (
      typeof parsed.eventName !== 'string' ||
      typeof parsed.eventDate !== 'string' ||
      normalizeScopeText(parsed.eventName) !== normalizeScopeText(scope.eventName) ||
      normalizeScopeText(parsed.eventDate) !== normalizeScopeText(scope.eventDate)
    ) {
      return null;
    }

    const restored = createEmptyFormData();
    const rawData = parsed.data as Record<string, unknown>;
    for (const key of DRAFT_FIELDS) {
      const value = rawData[key];
      if (typeof value === 'string') {
        restored[key] = value;
      }
    }
    // Discard invalid qualification so conditional dropdowns never enter a broken state.
    if (restored.qualification && !VALID_QUALIFICATIONS.has(restored.qualification)) {
      restored.qualification = '';
      restored.streamTrade = '';
      restored.otherDetails = '';
      restored.institutionName = '';
      restored.otherInstitutionName = '';
    }
    // Never restore honeypot field.
    restored.website = '';
    return hasMeaningfulDraftContent(restored) ? restored : null;
  } catch {
    return null;
  }
}
