export interface OptionItem {
  label: string;
  value: string;
}

export type QualificationKey = '10th' | '12th' | 'ITI' | 'Diploma' | 'Graduation';

// =====================================================================
// 1. सभी ड्रॉपडाउन और चयन विकल्प
// =====================================================================

export const GENDER_OPTIONS: OptionItem[] = [
  { label: 'Male', value: 'Male' },
  { label: 'Female', value: 'Female' },
];

export const CATEGORY_OPTIONS: OptionItem[] = [
  { label: 'General', value: 'General' },
  { label: 'OBC', value: 'OBC' },
  { label: 'SC', value: 'SC' },
  { label: 'ST', value: 'ST' },
  { label: 'EWS', value: 'EWS' },
];

export const STATE_OPTIONS: OptionItem[] = [
  { label: 'Haryana', value: 'Haryana' },
  { label: 'Rajasthan', value: 'Rajasthan' },
  { label: 'Punjab', value: 'Punjab' },
  { label: 'Uttar Pradesh', value: 'Uttar Pradesh' },
  { label: 'Himachal Pradesh', value: 'Himachal Pradesh' },
  { label: 'Uttarakhand', value: 'Uttarakhand' },
  { label: 'Other', value: 'Other' },
];

export const HARYANA_DISTRICTS: string[] = [
  'Ambala',
  'Bhiwani',
  'Charkhi Dadri',
  'Faridabad',
  'Fatehabad',
  'Gurugram',
  'Hansi',
  'Hisar',
  'Jhajjar',
  'Jind',
  'Kaithal',
  'Karnal',
  'Kurukshetra',
  'Mahendragarh',
  'Nuh',
  'Palwal',
  'Panchkula',
  'Panipat',
  'Rewari',
  'Rohtak',
  'Sirsa',
  'Sonipat',
  'Yamunanagar',
];

export const QUALIFICATION_RADIOS: { label: string; value: QualificationKey }[] = [
  { label: '10th', value: '10th' },
  { label: '12th', value: '12th' },
  { label: 'ITI', value: 'ITI' },
  { label: 'Diploma', value: 'Diploma' },
  { label: 'Graduation', value: 'Graduation' },
];

export const OTHER_DETAILS_LABELS: Record<QualificationKey, string> = {
  '10th': 'Please specify your board',
  '12th': 'Please specify your stream',
  ITI: 'Please specify your trade',
  Diploma: 'Please specify your branch or degree',
  Graduation: 'Please specify your branch or degree',
};

export const INSTITUTION_LABELS: Record<QualificationKey, string> = {
  '10th': 'School Name',
  '12th': 'School Name',
  ITI: 'ITI Name',
  Diploma: 'Institute Name',
  Graduation: 'Institute Name',
};

export const INSTITUTION_PLACEHOLDERS: Record<QualificationKey, string> = {
  '10th': 'Enter your school name',
  '12th': 'Enter your school name',
  ITI: 'Enter your ITI name',
  Diploma: 'Enter your institute name',
  Graduation: 'Enter your institute name',
};

export const ITI_NAME_OPTIONS: string[] = [
  'Govt. ITI (Women) Adampur',
  'Govt. ITI (Women) Hansi',
  'Govt. ITI (Women) Hisar',
  'Govt. ITI Adampur',
  'Govt. ITI Baklana',
  'Govt. ITI Balsamand',
  'Govt. ITI Barwala',
  'Govt. ITI Hansi',
  'Govt. ITI Hisar',
  'Govt. ITI Nalwa',
  'Govt. ITI Piyau Majra',
  'Govt. ITI Rakhi Shahpur',
  'Govt. ITI Surewala',
  'Sainik Pariwar Bhawan ITI Hisar',
  'Shri Ram Pvt. ITI (Hansi)',
  'Other',
];

export const QUALIFICATION_OPTIONS: Record<QualificationKey, OptionItem[]> = {
  '10th': [
    { label: 'CBSE', value: 'CBSE' },
    { label: 'HBSE', value: 'HBSE' },
    { label: 'Other', value: 'Other' },
  ],
  '12th': [
    { label: 'Arts', value: 'Arts' },
    { label: 'Commerce', value: 'Commerce' },
    { label: 'Medical', value: 'Medical' },
    { label: 'Non-Medical', value: 'Non-Medical' },
    { label: 'Other', value: 'Other' },
  ],
  ITI: [
    { label: 'Arch. Draughtsman', value: 'Arch. Draughtsman' },
    { label: 'Attendant Operator', value: 'Attendant Operator' },
    { label: 'Basic Cosmetology', value: 'Basic Cosmetology' },
    { label: 'CAED', value: 'CAED' },
    { label: 'Carpenter', value: 'Carpenter' },
    { label: 'CHNM', value: 'CHNM' },
    { label: 'COPA', value: 'COPA' },
    { label: 'Dental Lab Technician', value: 'Dental Lab Technician' },
    { label: 'Draughtsman (Civil)', value: 'Draughtsman (Civil)' },
    { label: 'Draughtsman (Mech.)', value: 'Draughtsman (Mech.)' },
    { label: 'Dress Making', value: 'Dress Making' },
    { label: 'Electrician', value: 'Electrician' },
    { label: 'Electronics Mechanic', value: 'Electronics Mechanic' },
    { label: 'Fashion Design Tech.', value: 'Fashion Design Tech.' },
    { label: 'Fire Tech. & Safety', value: 'Fire Tech. & Safety' },
    { label: 'Fitter', value: 'Fitter' },
    { label: 'Food Production (Gen.)', value: 'Food Production (Gen.)' },
    { label: 'Forger & Heat Treater', value: 'Forger & Heat Treater' },
    { label: 'Foundryman', value: 'Foundryman' },
    { label: 'HSI', value: 'HSI' },
    { label: 'ICTSM', value: 'ICTSM' },
    { label: 'Instrument Mechanic', value: 'Instrument Mechanic' },
    { label: 'Lab Assistant', value: 'Lab Assistant' },
    { label: 'Machinist', value: 'Machinist' },
    { label: 'Mason', value: 'Mason' },
    { label: 'Mech. Agri. Machinery', value: 'Mech. Agri. Machinery' },
    { label: 'Mech. Auto Elec.', value: 'Mech. Auto Elec.' },
    { label: 'Mechanic (Diesel)', value: 'Mechanic (Diesel)' },
    { label: 'Mechanic (RAC)', value: 'Mechanic (RAC)' },
    { label: 'Mechanic (Tractor)', value: 'Mechanic (Tractor)' },
    { label: 'MMV', value: 'MMV' },
    { label: 'Painter (Gen.)', value: 'Painter (Gen.)' },
    { label: 'Plastic Processing Op.', value: 'Plastic Processing Op.' },
    { label: 'Plumber', value: 'Plumber' },
    { label: 'Pump Operator cum Mech.', value: 'Pump Operator cum Mech.' },
    { label: 'Sewing Technology', value: 'Sewing Technology' },
    { label: 'Sheet Metal Worker', value: 'Sheet Metal Worker' },
    { label: 'Solar Tech. (Elec.)', value: 'Solar Tech. (Elec.)' },
    { label: 'SOT (Embroidery)', value: 'SOT (Embroidery)' },
    { label: 'Steno (English)', value: 'Steno (English)' },
    { label: 'Steno (Hindi)', value: 'Steno (Hindi)' },
    { label: 'Surveyor', value: 'Surveyor' },
    { label: 'Tech. Power Electronics', value: 'Tech. Power Electronics' },
    { label: 'Tool & Die Maker', value: 'Tool & Die Maker' },
    { label: 'Turner', value: 'Turner' },
    { label: 'Welder', value: 'Welder' },
    { label: 'Wireman', value: 'Wireman' },
    { label: 'Other', value: 'Other' },
  ],
  Diploma: [
    { label: 'Automobile Engineering', value: 'Automobile Engineering' },
    { label: 'Chemical Engineering', value: 'Chemical Engineering' },
    { label: 'Civil Engineering', value: 'Civil Engineering' },
    { label: 'Computer Science / IT', value: 'Computer Science / IT' },
    { label: 'D.Pharma', value: 'D.Pharma' },
    { label: 'Electrical Engineering', value: 'Electrical Engineering' },
    { label: 'Electronics and Communication', value: 'Electronics and Communication' },
    { label: 'Hotel Management', value: 'Hotel Management' },
    { label: 'Mechanical Engineering', value: 'Mechanical Engineering' },
    { label: 'Textile Engineering', value: 'Textile Engineering' },
    { label: 'Other', value: 'Other' },
  ],
  Graduation: [
    { label: 'B.A.', value: 'B.A.' },
    { label: 'B.Arch', value: 'B.Arch' },
    { label: 'B.Com.', value: 'B.Com.' },
    { label: 'B.Ed.', value: 'B.Ed.' },
    { label: 'B.Lib', value: 'B.Lib' },
    { label: 'B.P.Ed', value: 'B.P.Ed' },
    { label: 'B.Pharm', value: 'B.Pharm' },
    { label: 'B.Sc.', value: 'B.Sc.' },
    { label: 'B.Sc. (Agriculture)', value: 'B.Sc. (Agriculture)' },
    { label: 'B.Sc. (Nursing)', value: 'B.Sc. (Nursing)' },
    { label: 'B.Tech / B.E.', value: 'B.Tech / B.E.' },
    { label: 'B.Voc', value: 'B.Voc' },
    { label: 'BAMS / BMS', value: 'BAMS / BMS' },
    { label: 'BBA', value: 'BBA' },
    { label: 'BCA', value: 'BCA' },
    { label: 'BDS', value: 'BDS' },
    { label: 'BFA', value: 'BFA' },
    { label: 'BHM', value: 'BHM' },
    { label: 'LLB', value: 'LLB' },
    { label: 'MBBS', value: 'MBBS' },
    { label: 'Other', value: 'Other' },
  ],
};

export const PASSOUT_YEAR_MIN = 2000;
export const PASSOUT_YEAR_MAX_FLOOR = 2027;

export function getMaxPassoutYear(referenceDate: Date = new Date()): number {
  return Math.max(PASSOUT_YEAR_MAX_FLOOR, referenceDate.getFullYear() + 1);
}

export function getPassoutYears(referenceDate: Date = new Date()): string[] {
  const maxYear = getMaxPassoutYear(referenceDate);
  return Array.from({ length: maxYear - PASSOUT_YEAR_MIN + 1 }, (_, idx) =>
    String(maxYear - idx),
  );
}

export const PASSOUT_YEARS: string[] = getPassoutYears();

export const EXPERIENCE_STATUS_OPTIONS: OptionItem[] = [
  { label: 'Fresher', value: 'Fresher' },
  { label: 'Experienced', value: 'Experienced' },
];

export const EXPERIENCE_YEARS_OPTIONS: string[] = [
  '1 Year',
  '2 Years',
  '3 Years',
  '4 Years',
  '5 Years',
  '6 Years',
  '7 Years',
  '8 Years',
  '9 Years',
  '10 Years',
  'More than 10 Years',
];

export const MIN_AGE_YEARS = 14;
export const MAX_AGE_YEARS = 65;
export const NAME_MIN_LENGTH = 2;
export const NAME_MAX_LENGTH = 60;
export const ADDRESS_MIN_LENGTH = 5;
export const ADDRESS_MAX_LENGTH = 300;
export const INSTITUTION_MIN_LENGTH = 2;
export const INSTITUTION_MAX_LENGTH = 150;
export const OTHER_DETAILS_MAX_LENGTH = 100;
export const EMAIL_MAX_LENGTH = 100;

const ALLOWED_GENDER_SET = new Set(GENDER_OPTIONS.map((o) => o.value));
const ALLOWED_CATEGORY_SET = new Set(CATEGORY_OPTIONS.map((o) => o.value));
const ALLOWED_STATE_SET = new Set(STATE_OPTIONS.map((o) => o.value));
const HARYANA_DISTRICT_SET = new Set(HARYANA_DISTRICTS);
const ITI_NAME_SET = new Set(ITI_NAME_OPTIONS);
const ALLOWED_EXPERIENCE_STATUS_SET = new Set(EXPERIENCE_STATUS_OPTIONS.map((o) => o.value));
const EXPERIENCE_YEARS_SET = new Set(EXPERIENCE_YEARS_OPTIONS);
const ALLOWED_STREAM_SETS: Record<QualificationKey, Set<string>> = {
  '10th': new Set(QUALIFICATION_OPTIONS['10th'].map((o) => o.value)),
  '12th': new Set(QUALIFICATION_OPTIONS['12th'].map((o) => o.value)),
  ITI: new Set(QUALIFICATION_OPTIONS.ITI.map((o) => o.value)),
  Diploma: new Set(QUALIFICATION_OPTIONS.Diploma.map((o) => o.value)),
  Graduation: new Set(QUALIFICATION_OPTIONS.Graduation.map((o) => o.value)),
};

// =====================================================================
// 2. इनपुट सफ़ाई, फ़ॉर्मेटिंग और नियम जांच (Validators)
// =====================================================================
export function toTitleCase(raw: string): string {
  return String(raw || '')
    .toLowerCase()
    .replace(/(^|[\s.'-])([a-z])/g, (_, sep: string, ch: string) => sep + ch.toUpperCase());
}

export function hasInvalidNameChars(raw: string): boolean {
  return /[^A-Za-z.\s]/.test(String(raw || ''));
}

export function sanitizeNameInput(raw: string): string {
  return String(raw || '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/[^A-Za-z. ]/g, '')
    .replace(/\.{2,}/g, '.')
    .replace(/\s{2,}/g, ' ')
    .replace(/^[. ]+/, '')
    .replace(/ \./g, ' ')
    .slice(0, NAME_MAX_LENGTH);
}

export function validateNameField(raw: string, fieldType: 'candidate' | 'father'): string | null {
  const label = fieldType === 'father' ? "father's name" : 'name';
  const capLabel = fieldType === 'father' ? "Father's name" : 'Name';
  const cleaned = String(raw || '').replace(/\s+/g, ' ').trim();

  if (!cleaned) {
    return `Please enter a valid ${label} (at least ${NAME_MIN_LENGTH} letters).`;
  }
  if (cleaned.length > NAME_MAX_LENGTH) {
    return `${capLabel} cannot exceed ${NAME_MAX_LENGTH} characters.`;
  }
  if (!/^[A-Za-z. ]+$/.test(cleaned)) {
    return `Only English letters, spaces, and dot (.) are allowed in ${label}.`;
  }
  if (!/^[A-Za-z]/.test(cleaned)) {
    return `${capLabel} must start with a letter.`;
  }
  if (/\.\./.test(cleaned)) {
    return `Double dots (..) are not allowed in ${label}.`;
  }
  if (/\s\./.test(cleaned)) {
    return `Please check the placement of dot (.) in ${label}.`;
  }
  const letterCount = (cleaned.match(/[A-Za-z]/g) || []).length;
  if (letterCount < NAME_MIN_LENGTH) {
    return `Please enter a valid ${label} with at least ${NAME_MIN_LENGTH} letters.`;
  }
  if (/([A-Za-z])\1\1/i.test(cleaned)) {
    return `Please enter a valid ${label} (repeated letters are not allowed).`;
  }
  return null;
}

export function isValidISODate(iso: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export function calculateAgeYears(dobISO: string, todayISO: string): number {
  const [by, bm, bd] = dobISO.split('-').map(Number);
  const [ty, tm, td] = todayISO.split('-').map(Number);
  let age = ty - by;
  if (tm < bm || (tm === bm && td < bd)) age -= 1;
  return age;
}

export function normalizeMobile(raw: string): string {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith('0')) {
    return digits.slice(1);
  }
  return digits;
}

export function isValidMobile(mobile: string): boolean {
  return /^[6-9][0-9]{9}$/.test(mobile) && !/^(\d)\1{9}$/.test(mobile);
}

export function isValidEmail(email: string): boolean {
  const trimmed = email.trim();
  return !trimmed.includes('..') && /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(trimmed);
}

export interface RegistrationFormData {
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
  otherInstitutionName: string;
  passoutYear: string;
  experienceStatus: string;
  experienceYears: string;
  website: string;
}

export type FormFieldKey = Exclude<keyof RegistrationFormData, 'website'>;
export type FormErrors = Partial<Record<FormFieldKey, string>>;

export function createEmptyFormData(): RegistrationFormData {
  return {
    candidateName: '',
    fatherName: '',
    dob: '',
    gender: '',
    category: '',
    mobile: '',
    email: '',
    address: '',
    state: '',
    district: '',
    qualification: '',
    streamTrade: '',
    otherDetails: '',
    institutionName: '',
    otherInstitutionName: '',
    passoutYear: '',
    experienceStatus: '',
    experienceYears: '',
    website: '',
  };
}

export function getTodayISODate(referenceDate: Date = new Date()): string {
  const y = referenceDate.getFullYear();
  const m = String(referenceDate.getMonth() + 1).padStart(2, '0');
  const d = String(referenceDate.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getMinDobISODate(todayISO: string = getTodayISODate(), maxAge: number = MAX_AGE_YEARS): string {
  if (!isValidISODate(todayISO)) return '';
  const [y, m, d] = todayISO.split('-').map(Number);
  // Oldest date whose calculated age on todayISO is still <= maxAge
  const dt = new Date(Date.UTC(y - maxAge - 1, m - 1, d + 1));
  const minY = dt.getUTCFullYear();
  const minM = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const minD = String(dt.getUTCDate()).padStart(2, '0');
  return `${minY}-${minM}-${minD}`;
}

export type LiveValidatedFieldKey = 'candidateName' | 'fatherName' | 'dob' | 'mobile' | 'email';

export interface FieldFeedback {
  tone: 'valid' | 'error';
  message: string;
}

// =====================================================================
// 3. लाइव फ़ील्ड फ़ीडबैक (टाइप करते समय तुरंत सही/ग़लत संदेश)
// =====================================================================
export function getLiveFieldFeedback(
  field: LiveValidatedFieldKey,
  value: string,
  options: { todayISO?: string; isBlur?: boolean } = {},
): FieldFeedback | null {
  const todayISO = options.todayISO ?? getTodayISODate();
  const isBlur = options.isBlur ?? false;
  const trimmed = value.trim();

  if (field === 'candidateName' || field === 'fatherName') {
    const fieldType = field === 'fatherName' ? 'father' : 'candidate';
    const label = fieldType === 'father' ? "father's name" : 'name';
    if (!trimmed) {
      return isBlur
        ? { tone: 'error', message: `Please enter a valid ${label} (at least ${NAME_MIN_LENGTH} letters).` }
        : null;
    }
    const err = validateNameField(value, fieldType);
    if (err) {
      if (!isBlur && (trimmed.match(/[A-Za-z]/g) || []).length < NAME_MIN_LENGTH && /^[A-Za-z. ]+$/.test(trimmed) && /^[A-Za-z]/.test(trimmed) && !/\.\./.test(trimmed) && !/\s\./.test(trimmed)) {
        return null;
      }
      return { tone: 'error', message: err };
    }
    return { tone: 'valid', message: fieldType === 'father' ? "Valid father's name." : 'Valid name.' };
  }

  if (field === 'dob') {
    if (!trimmed) {
      return isBlur ? { tone: 'error', message: 'Please select your date of birth.' } : null;
    }
    if (!isValidISODate(trimmed)) {
      return isBlur ? { tone: 'error', message: 'Please select a valid date of birth.' } : null;
    }
    if (trimmed > todayISO) {
      return { tone: 'error', message: 'Date of birth cannot be a future date.' };
    }
    const age = calculateAgeYears(trimmed, todayISO);
    if (age < MIN_AGE_YEARS) {
      return { tone: 'error', message: 'Minimum age not qualified (minimum 14 years required).' };
    }
    if (age > MAX_AGE_YEARS) {
      return { tone: 'error', message: `Please enter a valid date of birth (maximum age ${MAX_AGE_YEARS} years).` };
    }
    return { tone: 'valid', message: `Valid age (${age} years).` };
  }

  if (field === 'mobile') {
    const clean = normalizeMobile(value);
    if (!clean) {
      return isBlur ? { tone: 'error', message: 'Please enter your 10-digit mobile number.' } : null;
    }
    if (clean.length === 10) {
      return isValidMobile(clean)
        ? { tone: 'valid', message: 'Valid mobile number.' }
        : { tone: 'error', message: 'Wrong mobile number.' };
    }
    if (!/^[6-9]/.test(clean) || isBlur) {
      return { tone: 'error', message: 'Wrong mobile number.' };
    }
    return null;
  }

  if (field === 'email') {
    if (!trimmed) {
      return null;
    }
    if (trimmed.length > EMAIL_MAX_LENGTH) {
      return { tone: 'error', message: `Email ID cannot exceed ${EMAIL_MAX_LENGTH} characters.` };
    }
    if (isValidEmail(trimmed)) {
      return { tone: 'valid', message: 'Valid email ID.' };
    }
    return isBlur ? { tone: 'error', message: 'Wrong email ID.' } : null;
  }

  return null;
}

// =====================================================================
// 4. सबमिट से पहले पूरे फ़ॉर्म की संपूर्ण जाँच
// =====================================================================
export function validateFormData(
  data: RegistrationFormData,
  options: { todayISO?: string } = {},
): FormErrors {
  const errors: FormErrors = {};
  const todayISO = options.todayISO ?? getTodayISODate();

  const candidateNameErr = validateNameField(data.candidateName, 'candidate');
  if (candidateNameErr) {
    errors.candidateName = candidateNameErr;
  }

  const fatherNameErr = validateNameField(data.fatherName, 'father');
  if (fatherNameErr) {
    errors.fatherName = fatherNameErr;
  }

  const dobTrimmed = data.dob.trim();
  if (!dobTrimmed) {
    errors.dob = 'Please select your date of birth.';
  } else if (!isValidISODate(dobTrimmed)) {
    errors.dob = 'Please select a valid date of birth.';
  } else if (dobTrimmed > todayISO) {
    errors.dob = 'Date of birth cannot be a future date.';
  } else if (calculateAgeYears(dobTrimmed, todayISO) < MIN_AGE_YEARS) {
    errors.dob = 'Minimum age not qualified (minimum 14 years required).';
  } else if (calculateAgeYears(dobTrimmed, todayISO) > MAX_AGE_YEARS) {
    errors.dob = `Please enter a valid date of birth (maximum age ${MAX_AGE_YEARS} years).`;
  }

  if (!ALLOWED_GENDER_SET.has(data.gender)) {
    errors.gender = 'Please select your gender.';
  }

  if (!ALLOWED_CATEGORY_SET.has(data.category)) {
    errors.category = 'Please select your category.';
  }

  const cleanMobile = normalizeMobile(data.mobile);
  if (!cleanMobile) {
    errors.mobile = 'Please enter your 10-digit mobile number.';
  } else if (!isValidMobile(cleanMobile)) {
    errors.mobile = 'Wrong mobile number.';
  }

  const emailTrimmed = data.email.trim();
  if (emailTrimmed) {
    if (emailTrimmed.length > EMAIL_MAX_LENGTH) {
      errors.email = `Email ID cannot exceed ${EMAIL_MAX_LENGTH} characters.`;
    } else if (!isValidEmail(emailTrimmed)) {
      errors.email = 'Wrong email ID.';
    }
  }

  const addressTrimmed = data.address.trim();
  if (!addressTrimmed) {
    errors.address = 'Please enter your full address.';
  } else if (addressTrimmed.length < ADDRESS_MIN_LENGTH) {
    errors.address = `Please enter a valid address (at least ${ADDRESS_MIN_LENGTH} characters).`;
  } else if (addressTrimmed.length > ADDRESS_MAX_LENGTH) {
    errors.address = `Address cannot exceed ${ADDRESS_MAX_LENGTH} characters.`;
  }

  if (!data.state || !ALLOWED_STATE_SET.has(data.state)) {
    errors.state = 'Please select your state.';
  } else if (data.state === 'Haryana') {
    if (!data.district || !HARYANA_DISTRICT_SET.has(data.district)) {
      errors.district = 'Please select your district.';
    }
  }

  const streamSet = ALLOWED_STREAM_SETS[data.qualification as QualificationKey];
  if (!streamSet) {
    errors.qualification = 'Please select your qualification.';
  } else {
    const qualKey = data.qualification as QualificationKey;
    if (!data.streamTrade || !streamSet.has(data.streamTrade)) {
      errors.streamTrade = 'Please select your stream / trade / degree.';
    } else if (data.streamTrade === 'Other') {
      const otherDetailsTrimmed = data.otherDetails.trim();
      if (!otherDetailsTrimmed) {
        errors.otherDetails = `${OTHER_DETAILS_LABELS[qualKey]}.`;
      } else if (otherDetailsTrimmed.length > OTHER_DETAILS_MAX_LENGTH) {
        errors.otherDetails = `Details cannot exceed ${OTHER_DETAILS_MAX_LENGTH} characters.`;
      }
    }
    if (qualKey === 'ITI') {
      if (!data.institutionName || !ITI_NAME_SET.has(data.institutionName)) {
        errors.institutionName = 'Please select your ITI name.';
      } else if (data.institutionName === 'Other') {
        const otherInstTrimmed = data.otherInstitutionName.trim();
        if (otherInstTrimmed.length < INSTITUTION_MIN_LENGTH) {
          errors.otherInstitutionName = 'Please enter your ITI name.';
        } else if (otherInstTrimmed.length > INSTITUTION_MAX_LENGTH) {
          errors.otherInstitutionName = `ITI name cannot exceed ${INSTITUTION_MAX_LENGTH} characters.`;
        }
      }
    } else {
      const instTrimmed = data.institutionName.trim();
      if (instTrimmed.length < INSTITUTION_MIN_LENGTH) {
        const labelText = INSTITUTION_LABELS[qualKey].toLowerCase().replace(/\biti\b/, 'ITI');
        errors.institutionName = `Please enter your ${labelText}.`;
      } else if (instTrimmed.length > INSTITUTION_MAX_LENGTH) {
        errors.institutionName = `${INSTITUTION_LABELS[qualKey]} cannot exceed ${INSTITUTION_MAX_LENGTH} characters.`;
      }
    }
  }

  const yearNum = Number(data.passoutYear);
  const maxPassoutYear = getMaxPassoutYear(
    isValidISODate(todayISO) ? new Date(Number(todayISO.slice(0, 4)), 0, 1) : new Date(),
  );
  if (
    !data.passoutYear ||
    !/^\d{4}$/.test(data.passoutYear) ||
    yearNum < PASSOUT_YEAR_MIN ||
    yearNum > maxPassoutYear
  ) {
    errors.passoutYear = 'Please select your passout year.';
  }

  if (!ALLOWED_EXPERIENCE_STATUS_SET.has(data.experienceStatus)) {
    errors.experienceStatus = 'Please select your experience status.';
  } else if (data.experienceStatus === 'Experienced' && !EXPERIENCE_YEARS_SET.has(data.experienceYears)) {
    errors.experienceYears = 'Please select your years of experience.';
  }

  return errors;
}

export function getQualificationLabel(value: string): string {
  const found = QUALIFICATION_RADIOS.find((item) => item.value === value);
  return found ? found.label : '';
}

export function getStreamLabel(qualification: string, streamValue: string): string {
  const options = QUALIFICATION_OPTIONS[qualification as QualificationKey];
  if (!options) return '';
  const found = options.find((item) => item.value === streamValue);
  return found ? found.label : '';
}

export interface SubmissionResult {
  status: 'success' | 'closed' | 'error';
  registrationId?: string;
  serialNo?: number;
  message: string;
  busy?: boolean;
  deduplicated?: boolean;
  summary?: {
    candidateName: string;
    fatherName: string;
    qualificationLabel: string;
    streamLabel: string;
    otherDetails: string;
    experienceLabel: string;
  };
}

// =====================================================================
// 5. Firebase API, टाइमआउट, Retry और requestId (Idempotency) हेल्पर्स
// =====================================================================
export const REQUEST_TIMEOUT_MS = 35000;
export const MAX_SUBMIT_RETRIES = 3;

export interface RegistrationApiResponse {
  status?: 'success' | 'closed' | 'error';
  registrationId?: string;
  serialNo?: number | string;
  submittedAt?: string;
  busy?: boolean;
  deduplicated?: boolean;
  message?: string;
}

export function generateRequestId(): string {
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  const timePart = Date.now().toString(36);
  const randA = Math.random().toString(36).slice(2, 10);
  const randB = Math.random().toString(36).slice(2, 10);
  return `req_${timePart}_${randA}${randB}`;
}

export function computeSubmissionFingerprint(payload: Record<string, string>): string {
  const keys = Object.keys(payload)
    .filter((k) => k !== 'requestId' && k !== 'website')
    .sort();
  return keys.map((k) => `${k}=${payload[k] ?? ''}`).join('&');
}

export function computeRetryDelayMs(retryIndex: number, random: () => number = Math.random): number {
  const clamped = Math.max(1, Math.min(retryIndex, 5));
  const baseMs = Math.min(1500 * Math.pow(2, clamped - 1), 8000);
  const jitterWindowMs = Math.min(1000 + (clamped - 1) * 500, 2000);
  const r = Math.min(1, Math.max(0, random()));
  return Math.round(baseMs + r * jitterWindowMs);
}

export function buildSubmissionPayload(formData: RegistrationFormData): Record<string, string> {
  const qualification = formData.qualification.trim();
  const state = formData.state.trim();
  const streamTrade = formData.streamTrade.trim();
  const experienceStatus = formData.experienceStatus.trim();
  const institutionName = formData.institutionName.trim();

  return {
    candidateName: toTitleCase(formData.candidateName.replace(/\s+/g, ' ').trim()),
    fatherName: toTitleCase(formData.fatherName.replace(/\s+/g, ' ').trim()),
    dob: formData.dob.trim(),
    gender: formData.gender.trim(),
    category: formData.category.trim(),
    mobile: normalizeMobile(formData.mobile),
    email: formData.email.trim(),
    address: formData.address.trim(),
    state,
    district: state === 'Haryana' ? formData.district.trim() : '',
    qualification,
    streamTrade,
    otherDetails: streamTrade === 'Other' ? formData.otherDetails.trim() : '',
    institutionName,
    otherInstitutionName:
      qualification === 'ITI' && institutionName === 'Other'
        ? formData.otherInstitutionName.trim()
        : '',
    passoutYear: formData.passoutYear.trim(),
    experienceStatus,
    experienceYears: experienceStatus === 'Experienced' ? formData.experienceYears.trim() : '',
    website: formData.website,
  };
}

export function mapApiResponseToSubmissionResult(
  api: RegistrationApiResponse,
  payload: Record<string, string>,
): SubmissionResult {
  if (api.status === 'closed') {
    return {
      status: 'closed',
      message:
        api.message ||
        'Online registration for this event is now closed. Please check back for upcoming events.',
    };
  }

  if (api.status === 'success') {
    const parsedSerial = Number(api.serialNo);
    const experienceLabel =
      payload.experienceStatus === 'Experienced'
        ? `Experienced (${payload.experienceYears})`
        : payload.experienceStatus;

    return {
      status: 'success',
      registrationId: String(api.registrationId || ''),
      serialNo: Number.isFinite(parsedSerial) ? parsedSerial : undefined,
      deduplicated: Boolean(api.deduplicated),
      message: api.message || 'Registration Successful!',
      summary: {
        candidateName: payload.candidateName,
        fatherName: payload.fatherName,
        qualificationLabel: getQualificationLabel(payload.qualification),
        streamLabel: getStreamLabel(payload.qualification, payload.streamTrade),
        otherDetails: payload.streamTrade === 'Other' ? payload.otherDetails : '',
        experienceLabel,
      },
    };
  }

  return {
    status: 'error',
    busy: Boolean(api.busy),
    message: api.message || 'Unable to submit your registration. Please try again.',
  };
}

