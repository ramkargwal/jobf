import { Calendar, RefreshCw, WifiOff } from 'lucide-react';
import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { AdminErrorBoundary } from './components/AdminErrorBoundary';
import { ConfirmationSlip } from './components/ConfirmationSlip';
import { DuplicateRegistrationModal } from './components/DuplicateRegistrationModal';
import { RegistrationClosed } from './components/RegistrationClosed';
import { RegistrationForm } from './components/RegistrationForm';
import { WelcomeLoader } from './components/WelcomeLoader';
import { EVENT_CONFIG, formatEventDocumentTitle, isLongEventTitle } from '../event/eventConfig';
import { fetchActiveEventSettings } from './services/firebaseEventSettings';
import { submitRegistrationToFirebase } from './services/firebaseRegistration';
import {
  ActiveEventState,
  TapSequenceState,
  buildDefaultActiveEvent,
  isActiveEventCurrentlyOpen,
  registerAdminTap,
} from './utils/adminLogic';
import {
  SavedRegistrationRecord,
  findLocalDuplicateRegistration,
  saveRegistrationToLocalStorage,
} from './utils/duplicateRegistration';
import { isAutoCloseExpired } from './utils/autoClose';
import {
  DEVICE_SUBMIT_COUNT_KEY,
  checkFormSubmitGuard,
  clearCachedActiveEvent,
  generateThreeDigitCaptcha,
  incrementDeviceSubmitCount,
  isCaptchaRequired,
  loadCachedActiveEvent,
  loadDeviceSubmitCount,
  loadLastSubmitAtMs,
  saveCachedActiveEvent,
  saveLastSubmitAtMs,
  verifyThreeDigitCaptcha,
} from './utils/clientGuards';
import { clearFormDraft, loadFormDraft, saveFormDraft } from './utils/formDraft';
import {
  ADDRESS_MAX_LENGTH,
  EMAIL_MAX_LENGTH,
  FormErrors,
  FormFieldKey,
  INSTITUTION_MAX_LENGTH,
  LiveValidatedFieldKey,
  OTHER_DETAILS_MAX_LENGTH,
  QualificationKey,
  RegistrationFormData,
  SubmissionResult,
  buildSubmissionPayload,
  computeSubmissionFingerprint,
  createEmptyFormData,
  generateRequestId,
  getLiveFieldFeedback,
  hasInvalidNameChars,
  mapApiResponseToSubmissionResult,
  sanitizeNameInput,
  toTitleCase,
  validateFormData,
} from './utils/registrationLogic';

const loadAdminPortalModule = () =>
  import('./components/AdminPanel').then((module) => ({ default: module.AdminPortal }));
const LazyAdminPortal = lazy(loadAdminPortalModule);

// =====================================================================
// मुख्य ऐप कंट्रोलर (src/App.tsx)
// यह फ़ाइल पूरे रजिस्ट्रेशन पोर्टल का दिमाग है: फ़ॉर्म स्टेट, ड्राफ़्ट सेव,
// डुप्लिकेट चेक, ऑटो-क्लोज़ लॉक और Firebase Firestore सबमिशन यहीं से कंट्रोल होते हैं।
// =====================================================================

// हर टेक्स्ट फ़ील्ड की अधिकतम लंबाई ताकि गलत/बहुत बड़ा डेटा न भेजा जा सके
const FIELD_MAX_LENGTHS: Partial<Record<FormFieldKey, number>> = {
  email: EMAIL_MAX_LENGTH,
  address: ADDRESS_MAX_LENGTH,
  otherDetails: OTHER_DETAILS_MAX_LENGTH,
  institutionName: INSTITUTION_MAX_LENGTH,
  otherInstitutionName: INSTITUTION_MAX_LENGTH,
};

// जिन फ़ील्ड्स पर टाइप करते ही लाइव वैलिडेशन (तुरंत सही/ग़लत संदेश) चलता है
const LIVE_FIELDS_SET = new Set<FormFieldKey>(['candidateName', 'fatherName', 'dob', 'mobile', 'email']);

// अधूरे या फ़ेल हुए सबमिशन की requestId याद रखने के लिए sessionStorage कुंजी
// (ताकि Retry करने पर Firebase Firestore में दोबारा डुप्लिकेट एंट्री न बने)
const PENDING_REQUEST_STORAGE_KEY = 'jobfair_pending_request_v1';

interface PendingRequestRecord {
  fingerprint: string;
  requestId: string;
}

function loadPendingRequest(): PendingRequestRecord | null {
  try {
    const raw = window.sessionStorage.getItem(PENDING_REQUEST_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PendingRequestRecord>;
    if (typeof parsed.fingerprint === 'string' && typeof parsed.requestId === 'string' && parsed.requestId) {
      return { fingerprint: parsed.fingerprint, requestId: parsed.requestId };
    }
  } catch {
    // Ignore storage access errors in private/restricted browsers.
  }
  return null;
}

function savePendingRequest(record: PendingRequestRecord): void {
  try {
    window.sessionStorage.setItem(PENDING_REQUEST_STORAGE_KEY, JSON.stringify(record));
  } catch {
    // Ignore storage access errors.
  }
}

function clearPendingRequestStorage(): void {
  try {
    window.sessionStorage.removeItem(PENDING_REQUEST_STORAGE_KEY);
  } catch {
    // Ignore storage access errors.
  }
}

// बिल्ड के समय vite.config.ts द्वारा सेट किया गया सटीक ऑटो-क्लोज़ टाइमस्टैम्प (ms)
// इससे बिना सर्वर को कॉल किए ब्राउज़र में ठीक समय पर फ़ॉर्म बंद हो जाता है
const BUILD_AUTO_CLOSE_AT =
  typeof __EVENT_AUTO_CLOSE_AT__ === 'number' && Number.isFinite(__EVENT_AUTO_CLOSE_AT__)
    ? __EVENT_AUTO_CLOSE_AT__
    : null;

function isLiveField(field: FormFieldKey): field is LiveValidatedFieldKey {
  return LIVE_FIELDS_SET.has(field);
}

const FIELD_ORDER: FormFieldKey[] = [
  'candidateName',
  'fatherName',
  'dob',
  'category',
  'gender',
  'mobile',
  'email',
  'state',
  'district',
  'address',
  'qualification',
  'streamTrade',
  'otherDetails',
  'institutionName',
  'otherInstitutionName',
  'passoutYear',
  'experienceStatus',
  'experienceYears',
];

export default function App() {
  const [activeEvent, setActiveEvent] = useState<ActiveEventState>(() =>
    buildDefaultActiveEvent({
      instituteName: EVENT_CONFIG.instituteName,
      eventName: EVENT_CONFIG.eventName,
      eventDate: EVENT_CONFIG.eventDate,
      regPrefix: EVENT_CONFIG.regPrefix,
      registrationOpen: EVENT_CONFIG.registrationOpen,
      autoCloseAtMs: BUILD_AUTO_CLOSE_AT,
      closedMessage: EVENT_CONFIG.registrationClosedMessage,
    }),
  );
  const [eventLoading, setEventLoading] = useState(true);
  const [eventLoadError, setEventLoadError] = useState(false);
  const [eventReloadKey, setEventReloadKey] = useState(0);
  const [showAdmin, setShowAdmin] = useState(false);
  const [adminRetryKey, setAdminRetryKey] = useState(0);
  // ड्राफ़्ट लोड eventLoading पूरा होने के बाद सक्रिय इवेंट के नाम/तारीख़ से किया जाता है
  const [formData, setFormData] = useState<RegistrationFormData>(() => createEmptyFormData());
  const [errors, setErrors] = useState<FormErrors>({});
  const [touched, setTouched] = useState<Partial<Record<FormFieldKey, boolean>>>({});
  const [bannerError, setBannerError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitLabel, setSubmitLabel] = useState('कृपया प्रतीक्षा करें...');
  const [slipResult, setSlipResult] = useState<SubmissionResult | null>(null);
  const [duplicateMatch, setDuplicateMatch] = useState<SavedRegistrationRecord | null>(null);
  const initialDeviceCountRef = useRef<number | null>(null);
  if (initialDeviceCountRef.current === null) {
    initialDeviceCountRef.current = loadDeviceSubmitCount();
  }
  const [deviceSubmitCount, setDeviceSubmitCount] = useState<number>(initialDeviceCountRef.current);
  const [captchaCode, setCaptchaCode] = useState<string>(() =>
    isCaptchaRequired(initialDeviceCountRef.current ?? 0) ? generateThreeDigitCaptcha() : '',
  );
  const [captchaInput, setCaptchaInput] = useState('');
  const [captchaError, setCaptchaError] = useState('');
  // फ़ॉर्म खुला है या नहीं: सक्रिय इवेंट सेटिंग AND ऑटो-क्लोज़ समय — दोनों की जाँच
  const [isOpen, setIsOpen] = useState<boolean>(() =>
    isActiveEventCurrentlyOpen(
      { registrationOpen: EVENT_CONFIG.registrationOpen, autoCloseAtMs: BUILD_AUTO_CLOSE_AT },
      Date.now(),
    ),
  );
  const [closedMessage, setClosedMessage] = useState<string>(EVENT_CONFIG.registrationClosedMessage);
  // तेज़ डबल-टैप रोकने के लिए सिंक्रोनस लॉक (React state अपडेट से पहले ही काम करता है)
  const submittingRef = useRef(false);
  const pendingRequestRef = useRef<PendingRequestRecord | null>(null);
  const nameWarnTimersRef = useRef<Partial<Record<'candidateName' | 'fatherName', number>>>({});
  const captchaFocusTimerRef = useRef<number | null>(null);
  const adminTapStateRef = useRef<TapSequenceState>({ count: 0, lastTapAtMs: 0 });
  const formOpenedAtRef = useRef<number>(Date.now());
  const longTitle = isLongEventTitle(activeEvent.eventName);
  const captchaRequired = Boolean(captchaCode) && isCaptchaRequired(deviceSubmitCount);

  const clearNameWarnTimer = (field: 'candidateName' | 'fatherName') => {
    const timerId = nameWarnTimersRef.current[field];
    if (typeof timerId === 'number') {
      window.clearTimeout(timerId);
      delete nameWarnTimersRef.current[field];
    }
  };

  useEffect(() => {
    return () => {
      clearNameWarnTimer('candidateName');
      clearNameWarnTimer('fatherName');
      if (captchaFocusTimerRef.current !== null) {
        window.clearTimeout(captchaFocusTimerRef.current);
      }
    };
  }, []);

  // अन्य खुले टैब में रजिस्ट्रेशन पूरा होने पर deviceSubmitCount और 4th+ कैप्चा तुरंत सिंक रखें
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== DEVICE_SUBMIT_COUNT_KEY) return;
      const latestCount = loadDeviceSubmitCount();
      setDeviceSubmitCount(latestCount);
      if (isCaptchaRequired(latestCount)) {
        setCaptchaCode((prev) => prev || generateThreeDigitCaptcha());
      } else {
        setCaptchaCode('');
        setCaptchaInput('');
        setCaptchaError('');
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  // पेज लोड पर पहले 3-मिनट का localStorage कैश देखें (बार-बार रिफ्रेश पर 0 Read खर्च होता है)।
  // कैश न हो या एक्सपायर हो जाए तो 1 Read से लाइव सेटिंग (settings/activeEvent) लाएँ।
  useEffect(() => {
    let cancelled = false;
    let settled = false;
    if (eventReloadKey > 0) {
      setEventLoading(true);
      setEventLoadError(false);
    }

    const finish = (remote: ActiveEventState | null, fromCache = false) => {
      if (cancelled || settled) return;
      settled = true;
      if (remote) {
        if (!fromCache) {
          saveCachedActiveEvent(remote);
        }
        setActiveEvent(remote);
        setClosedMessage(remote.closedMessage);
        setIsOpen(isActiveEventCurrentlyOpen(remote, Date.now()));
        setEventLoadError(false);
        const savedDraft = loadFormDraft({
          eventName: remote.eventName,
          eventDate: remote.eventDate,
        });
        if (savedDraft) {
          setFormData(savedDraft);
        }
        formOpenedAtRef.current = Date.now();
      } else {
        setEventLoadError(true);
      }
      setEventLoading(false);
    };

    const cached = eventReloadKey === 0 ? loadCachedActiveEvent(Date.now()) : null;
    if (cached) {
      finish(cached, true);
      return () => {
        cancelled = true;
      };
    }

    const timeoutId = window.setTimeout(() => finish(null), 10000);
    fetchActiveEventSettings()
      .then((remote) => finish(remote))
      .catch(() => finish(null))
      .finally(() => window.clearTimeout(timeoutId));
    return () => {
      cancelled = true;
      window.clearTimeout(timeoutId);
    };
  }, [eventReloadKey]);

  const handleRetryEventLoad = () => {
    clearCachedActiveEvent();
    setEventReloadKey((prev) => prev + 1);
  };

  // ब्राउज़र टैब का Title और लिंक-प्रीव्यू Meta टैग्स activeEvent से सिंक रखना
  useEffect(() => {
    const title = formatEventDocumentTitle(activeEvent);
    document.title = title;
    const desc = `${title} (${activeEvent.eventDate}) online registration form.`;
    const metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc) metaDesc.setAttribute('content', desc);
    const ogTitle = document.querySelector('meta[property="og:title"]');
    if (ogTitle) ogTitle.setAttribute('content', title);
    const ogDesc = document.querySelector('meta[property="og:description"]');
    if (ogDesc) {
      ogDesc.setAttribute('content', `${activeEvent.eventDate} ${activeEvent.eventName} online registration.`);
    }
  }, [activeEvent]);

  useEffect(() => {
    pendingRequestRef.current = loadPendingRequest();
  }, []);

  // हर बदलाव पर फ़ॉर्म ड्राफ़्ट sessionStorage में सेव करें ताकि कॉल/रिफ्रेश पर डेटा न उड़े
  useEffect(() => {
    if (eventLoading || eventLoadError || !isOpen || slipResult || showAdmin) return;
    saveFormDraft({ eventName: activeEvent.eventName, eventDate: activeEvent.eventDate }, formData);
  }, [
    eventLoading,
    eventLoadError,
    formData,
    isOpen,
    slipResult,
    showAdmin,
    activeEvent.eventName,
    activeEvent.eventDate,
  ]);

  // लाइव ब्राउज़र टाइमर: ठीक ऑटो-क्लोज़ समय पर बिना किसी सर्वर कॉल के फ़ॉर्म और Duplicate पॉपअप बंद करें
  useEffect(() => {
    if (!isOpen || activeEvent.autoCloseAtMs === null) return;
    const remainingMs = activeEvent.autoCloseAtMs - Date.now();
    if (remainingMs <= 0) {
      setDuplicateMatch(null);
      setIsOpen(false);
      return;
    }
    const timerId = window.setTimeout(() => {
      setDuplicateMatch(null);
      setIsOpen(false);
    }, Math.min(remainingMs, 2147483647));
    return () => window.clearTimeout(timerId);
  }, [isOpen, activeEvent.autoCloseAtMs]);

  const handleHeaderTitleTap = () => {
    const { nextState, triggered } = registerAdminTap(adminTapStateRef.current, Date.now());
    adminTapStateRef.current = nextState;
    if (triggered) {
      setDuplicateMatch(null);
      setShowAdmin(true);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleAdminSettingsSaved = (nextEvent: ActiveEventState) => {
    const eventChanged = nextEvent.eventKey !== activeEvent.eventKey;
    saveCachedActiveEvent(nextEvent);
    setActiveEvent(nextEvent);
    setClosedMessage(nextEvent.closedMessage);
    setIsOpen(isActiveEventCurrentlyOpen(nextEvent, Date.now()));
    setEventLoadError(false);
    if (eventChanged) {
      pendingRequestRef.current = null;
      clearPendingRequestStorage();
      clearFormDraft();
      formOpenedAtRef.current = Date.now();
      setFormData(createEmptyFormData());
      setErrors({});
      setTouched({});
      setBannerError('');
      setSlipResult(null);
      setDuplicateMatch(null);
    }
  };

  const clearErrorKeys = (keys: FormFieldKey[]) => {
    setErrors((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const key of keys) {
        if (next[key]) {
          delete next[key];
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  };

  const applyLiveError = (field: LiveValidatedFieldKey, value: string, isBlur: boolean) => {
    const feedback = getLiveFieldFeedback(field, value, { isBlur });
    setErrors((prev) => {
      if (feedback?.tone === 'error') {
        if (prev[field] === feedback.message) return prev;
        return { ...prev, [field]: feedback.message };
      }
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  // इनपुट बदलते ही नाम सफ़ाई (Title Case) और लाइव त्रुटि संदेश अपडेट करना
  const handleFieldChange = (field: FormFieldKey, value: string) => {
    if (field === 'candidateName' || field === 'fatherName') {
      clearNameWarnTimer(field);
      const hadInvalidChar = hasInvalidNameChars(value);
      const nextValue = toTitleCase(sanitizeNameInput(value));
      setFormData((prev) => ({ ...prev, [field]: nextValue }));
      if (hadInvalidChar) {
        const label = field === 'fatherName' ? "father's name" : 'name';
        setErrors((prev) => ({
          ...prev,
          [field]: `Only English letters, spaces, and dot (.) are allowed in ${label}.`,
        }));
        nameWarnTimersRef.current[field] = window.setTimeout(() => {
          delete nameWarnTimersRef.current[field];
          applyLiveError(field, nextValue, false);
        }, 2500);
      } else {
        applyLiveError(field, nextValue, Boolean(touched[field]));
      }
      setBannerError('');
      return;
    }
    const maxLen = FIELD_MAX_LENGTHS[field];
    const nextValue = typeof maxLen === 'number' ? value.slice(0, maxLen) : value;
    setFormData((prev) => ({ ...prev, [field]: nextValue }));
    if (isLiveField(field)) {
      applyLiveError(field, nextValue, Boolean(touched[field]));
    } else {
      clearErrorKeys([field]);
    }
    setBannerError('');
  };

  const handleFieldBlur = (field: FormFieldKey, value: string) => {
    if (!isLiveField(field)) return;
    setTouched((prev) => (prev[field] ? prev : { ...prev, [field]: true }));
    if (field === 'candidateName' || field === 'fatherName') {
      clearNameWarnTimer(field);
      const cleaned = toTitleCase(sanitizeNameInput(value).replace(/\s+/g, ' ').trim());
      setFormData((prev) => (prev[field] === cleaned ? prev : { ...prev, [field]: cleaned }));
      applyLiveError(field, cleaned, true);
      return;
    }
    applyLiveError(field, value, true);
  };

  const handleStateChange = (state: string) => {
    setFormData((prev) => ({
      ...prev,
      state,
      district: state === 'Haryana' ? prev.district : '',
    }));
    clearErrorKeys(state !== 'Haryana' ? ['state', 'district'] : ['state']);
    setBannerError('');
  };

  const handleQualificationChange = (qual: QualificationKey) => {
    setFormData((prev) => ({
      ...prev,
      qualification: qual,
      streamTrade: '',
      otherDetails: '',
      institutionName: '',
      otherInstitutionName: '',
    }));
    clearErrorKeys([
      'qualification',
      'streamTrade',
      'otherDetails',
      'institutionName',
      'otherInstitutionName',
    ]);
    setBannerError('');
  };

  const handleInstitutionChange = (value: string) => {
    setFormData((prev) => ({
      ...prev,
      institutionName: value,
      otherInstitutionName: value === 'Other' ? prev.otherInstitutionName : '',
    }));
    clearErrorKeys(
      value !== 'Other' ? ['institutionName', 'otherInstitutionName'] : ['institutionName'],
    );
    setBannerError('');
  };

  const handleStreamChange = (stream: string) => {
    setFormData((prev) => ({
      ...prev,
      streamTrade: stream,
      otherDetails: stream === 'Other' ? prev.otherDetails : '',
    }));
    clearErrorKeys(stream !== 'Other' ? ['streamTrade', 'otherDetails'] : ['streamTrade']);
    setBannerError('');
  };

  const handleExperienceStatusChange = (status: string) => {
    setFormData((prev) => ({
      ...prev,
      experienceStatus: status,
      experienceYears: status === 'Experienced' ? prev.experienceYears : '',
    }));
    clearErrorKeys(
      status !== 'Experienced' ? ['experienceStatus', 'experienceYears'] : ['experienceStatus'],
    );
    setBannerError('');
  };

  // Firebase Firestore को डेटा भेजने वाला मुख्य फ़ंक्शन:
  // एक जैसा फ़िंगरप्रिंट होने पर पुरानी requestId दोबारा भेजता है ताकि डुप्लिकेट रिकॉर्ड न बने
  const submitRegistration = async (
    payload: Record<string, string>,
    options: { forceNew?: boolean } = {},
  ) => {
    const fingerprint = computeSubmissionFingerprint(payload);
    const currentPending = pendingRequestRef.current;
    const requestId =
      !options.forceNew && currentPending && currentPending.fingerprint === fingerprint
        ? currentPending.requestId
        : generateRequestId();
    const pendingRecord = { fingerprint, requestId };
    pendingRequestRef.current = pendingRecord;
    savePendingRequest(pendingRecord);

    submittingRef.current = true;
    setErrors({});
    setBannerError('');
    setSubmitting(true);
    setSubmitLabel('कृपया प्रतीक्षा करें...');

    try {
      const apiResponse = await submitRegistrationToFirebase({
        payload,
        requestId,
        eventName: activeEvent.eventName,
        eventDate: activeEvent.eventDate,
        regPrefix: activeEvent.regPrefix,
        closedFallbackMessage: activeEvent.closedMessage,
        onStatusLabel: setSubmitLabel,
      });
      const result = mapApiResponseToSubmissionResult(apiResponse || {}, payload);

      if (result.status === 'closed') {
        pendingRequestRef.current = null;
        clearPendingRequestStorage();
        clearCachedActiveEvent();
        setIsOpen(false);
        setClosedMessage(result.message);
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }

      if (result.status === 'error') {
        if (!result.busy) {
          pendingRequestRef.current = null;
          clearPendingRequestStorage();
        }
        setBannerError(
          result.busy
            ? 'The server is very busy right now. Your details are still here — please tap Submit again to retry safely without creating a duplicate.'
            : result.message,
        );
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }

      pendingRequestRef.current = null;
      clearPendingRequestStorage();
      clearFormDraft();
      if (!result.deduplicated) {
        saveLastSubmitAtMs(Date.now());
        const nextDeviceCount = incrementDeviceSubmitCount();
        setDeviceSubmitCount(nextDeviceCount);
        setCaptchaInput('');
        setCaptchaError('');
        if (isCaptchaRequired(nextDeviceCount)) {
          setCaptchaCode((prev) => generateThreeDigitCaptcha(prev));
        }
      }
      if (result.registrationId) {
        saveRegistrationToLocalStorage({
          eventName: activeEvent.eventName,
          eventDate: activeEvent.eventDate,
          candidateName: payload.candidateName,
          mobile: payload.mobile,
          registrationId: result.registrationId,
          summary: result.summary,
        });
      }
      setSlipResult(result);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {
      setBannerError(
        'Connection timed out or the server is busy. Your details are still here — please tap Submit again to retry safely without creating a duplicate.',
      );
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
      setSubmitLabel('कृपया प्रतीक्षा करें...');
    }
  };

  const enforceGuardsAndCaptcha = (): boolean => {
    const guard = checkFormSubmitGuard({
      nowMs: Date.now(),
      formOpenedAtMs: formOpenedAtRef.current,
      lastSubmitAtMs: loadLastSubmitAtMs(),
    });
    if (!guard.allowed) {
      setBannerError(guard.message || 'Please wait a moment before submitting.');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return false;
    }
    if (captchaRequired) {
      const captchaCheck = verifyThreeDigitCaptcha(captchaCode, captchaInput);
      if (!captchaCheck.valid) {
        setCaptchaCode((prev) => generateThreeDigitCaptcha(prev));
        setCaptchaInput('');
        setCaptchaError(captchaCheck.message || 'Wrong code. Please enter the new 3-digit code.');
        if (captchaFocusTimerRef.current !== null) {
          window.clearTimeout(captchaFocusTimerRef.current);
        }
        captchaFocusTimerRef.current = window.setTimeout(() => {
          captchaFocusTimerRef.current = null;
          const el = document.getElementById('captcha-input');
          if (el instanceof HTMLInputElement) {
            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
            el.focus();
          }
        }, 0);
        return false;
      }
      setCaptchaError('');
    }
    return true;
  };

  // सबमिट बटन हैंडलर: डबल-टैप गार्ड → ऑटो-क्लोज़ जाँच → वैलिडेशन → लोकल डुप्लिकेट चेक → टाइमिंग/कैप्चा गार्ड
  const handleSubmit = async (focusField: (field: FormFieldKey) => void) => {
    // Synchronous guard prevents rapid double-taps before React disables the button.
    if (submittingRef.current) return;

    if (
      !activeEvent.registrationOpen ||
      (activeEvent.autoCloseAtMs !== null && isAutoCloseExpired(Date.now(), activeEvent.autoCloseAtMs))
    ) {
      setDuplicateMatch(null);
      setIsOpen(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    const validationErrors = validateFormData(formData);
    const firstInvalid = FIELD_ORDER.find((key) => validationErrors[key]);
    if (firstInvalid) {
      clearNameWarnTimer('candidateName');
      clearNameWarnTimer('fatherName');
      setErrors(validationErrors);
      setTouched({
        candidateName: true,
        fatherName: true,
        dob: true,
        mobile: true,
        email: true,
      });
      focusField(firstInvalid);
      return;
    }

    const payload = buildSubmissionPayload(formData);
    const fingerprint = computeSubmissionFingerprint(payload);
    const isPendingRetry = pendingRequestRef.current?.fingerprint === fingerprint;
    if (!isPendingRetry) {
      const existing = findLocalDuplicateRegistration({
        eventName: activeEvent.eventName,
        eventDate: activeEvent.eventDate,
        candidateName: payload.candidateName,
        mobile: payload.mobile,
      });
      if (existing) {
        setDuplicateMatch(existing);
        return;
      }
      if (!enforceGuardsAndCaptcha()) {
        return;
      }
    }

    await submitRegistration(payload);
  };

  // यदि कैंडिडेट Duplicate पॉपअप से जानबूझकर नई एंट्री सबमिट करे (ऑटो-क्लोज़, कूलडाउन और 4th+ कैप्चा चेक के साथ)
  const handleForceSubmitDuplicate = async () => {
    if (submittingRef.current) return;
    if (
      !activeEvent.registrationOpen ||
      (activeEvent.autoCloseAtMs !== null && isAutoCloseExpired(Date.now(), activeEvent.autoCloseAtMs))
    ) {
      setDuplicateMatch(null);
      setIsOpen(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (!enforceGuardsAndCaptcha()) {
      setDuplicateMatch(null);
      return;
    }
    const payload = buildSubmissionPayload(formData);
    setDuplicateMatch(null);
    await submitRegistration(payload, { forceNew: true });
  };

  // नया फ़ॉर्म शुरू करते समय सभी स्टेट, पेंडिंग रिक्वेस्ट और सेव ड्राफ़्ट पूरी तरह साफ़ करें
  const handleNewForm = () => {
    submittingRef.current = false;
    pendingRequestRef.current = null;
    clearNameWarnTimer('candidateName');
    clearNameWarnTimer('fatherName');
    clearPendingRequestStorage();
    clearFormDraft();
    formOpenedAtRef.current = Date.now();
    setFormData(createEmptyFormData());
    setErrors({});
    setTouched({});
    setBannerError('');
    setCaptchaInput('');
    setCaptchaError('');
    if (isCaptchaRequired(deviceSubmitCount)) {
      setCaptchaCode((prev) => generateThreeDigitCaptcha(prev));
    }
    setDuplicateMatch(null);
    setSubmitting(false);
    setSubmitLabel('कृपया प्रतीक्षा करें...');
    setSlipResult(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (eventLoading) {
    return (
      <div className="min-h-screen px-3 py-4 sm:px-4 sm:py-7">
        <WelcomeLoader />
      </div>
    );
  }

  return (
    <div className="min-h-screen px-3 py-4 pb-10 sm:px-4 sm:py-7">
      <main className="mx-auto w-full max-w-[780px]">
        {!showAdmin && (
          <header className="print-header-card relative mb-5 overflow-hidden rounded-[20px] bg-gradient-to-br from-[#081f4f] via-[#2b2278] to-[#651c98] text-center text-white shadow-[0_14px_34px_rgba(20,20,82,0.28)]">
          {/* रेफ़रेंस के अनुसार सॉफ्ट ग्रेडिएंट ग्लो और चमकदार कर्व्ड रिंग्स */}
          <svg
            className="no-print pointer-events-none absolute inset-0 h-full w-full"
            viewBox="0 0 780 220"
            preserveAspectRatio="xMidYMid slice"
            aria-hidden="true"
          >
            <defs>
              <radialGradient id="hdr-glow-tl" cx="8%" cy="14%" r="56%">
                <stop offset="0%" stopColor="#071d56" stopOpacity="0.96" />
                <stop offset="100%" stopColor="#071d56" stopOpacity="0" />
              </radialGradient>
              <radialGradient id="hdr-glow-r" cx="92%" cy="40%" r="54%">
                <stop offset="0%" stopColor="#9d34db" stopOpacity="0.68" />
                <stop offset="100%" stopColor="#9d34db" stopOpacity="0" />
              </radialGradient>
              <radialGradient id="hdr-glow-bl" cx="18%" cy="100%" r="44%">
                <stop offset="0%" stopColor="#7c8cff" stopOpacity="0.30" />
                <stop offset="100%" stopColor="#7c8cff" stopOpacity="0" />
              </radialGradient>
              <radialGradient id="hdr-arc-left" cx="72%" cy="18%" r="72%">
                <stop offset="0%" stopColor="#e4e0ff" stopOpacity="0.24" />
                <stop offset="42%" stopColor="#8d84f8" stopOpacity="0.09" />
                <stop offset="100%" stopColor="#1b145c" stopOpacity="0" />
              </radialGradient>
              <radialGradient id="hdr-arc-right" cx="22%" cy="44%" r="70%">
                <stop offset="0%" stopColor="#f5c2ff" stopOpacity="0.28" />
                <stop offset="46%" stopColor="#a855f7" stopOpacity="0.11" />
                <stop offset="100%" stopColor="#4c1d95" stopOpacity="0" />
              </radialGradient>
              <radialGradient id="hdr-node-left" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#e0e7ff" stopOpacity="0.48" />
                <stop offset="100%" stopColor="#818cf8" stopOpacity="0" />
              </radialGradient>
              <radialGradient id="hdr-node-right" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#f5d0fe" stopOpacity="0.52" />
                <stop offset="100%" stopColor="#c084fc" stopOpacity="0" />
              </radialGradient>
              <linearGradient id="hdr-rim-left" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#c4b5fd" stopOpacity="0.04" />
                <stop offset="58%" stopColor="#e0e7ff" stopOpacity="0.40" />
                <stop offset="100%" stopColor="#c4b5fd" stopOpacity="0.04" />
              </linearGradient>
              <linearGradient id="hdr-rim-right" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#fae8ff" stopOpacity="0.42" />
                <stop offset="55%" stopColor="#c084fc" stopOpacity="0.18" />
                <stop offset="100%" stopColor="#7e22ce" stopOpacity="0.02" />
              </linearGradient>
            </defs>
            {/* सॉफ्ट रेडियल ग्लो */}
            <rect width="780" height="220" fill="url(#hdr-glow-tl)" />
            <rect width="780" height="220" fill="url(#hdr-glow-r)" />
            <rect width="780" height="220" fill="url(#hdr-glow-bl)" />
            {/* बाईं ओर के ल्यूमिनस कर्व */}
            <circle cx="14" cy="196" r="168" fill="url(#hdr-arc-left)" stroke="url(#hdr-rim-left)" strokeWidth="1.2" />
            <circle cx="72" cy="252" r="118" fill="url(#hdr-arc-left)" stroke="url(#hdr-rim-left)" strokeWidth="1" opacity="0.72" />
            <circle cx="118" cy="150" r="46" fill="url(#hdr-node-left)" opacity="0.65" />
            {/* दाईं ओर के ल्यूमिनस कर्व */}
            <circle cx="712" cy="34" r="158" fill="url(#hdr-arc-right)" stroke="url(#hdr-rim-right)" strokeWidth="1.25" />
            <circle cx="766" cy="182" r="166" fill="url(#hdr-arc-right)" stroke="url(#hdr-rim-right)" strokeWidth="1" opacity="0.62" />
            <circle cx="644" cy="10" r="98" fill="none" stroke="#e9d5ff" strokeOpacity="0.14" strokeWidth="1" />
            <circle cx="614" cy="96" r="52" fill="url(#hdr-node-right)" opacity="0.55" />
          </svg>

          <div className="relative z-10 flex flex-col items-center px-5 py-7 sm:px-8 sm:py-9">
            <div className="flex items-center justify-center gap-2 sm:gap-2.5">
              {/* संस्थान प्रतीक आइकन */}
              <svg
                className="header-emblem h-7 w-7 shrink-0 text-[#eef0ff] opacity-90 sm:h-8 sm:w-8"
                viewBox="0 0 36 36"
                fill="none"
                aria-hidden="true"
              >
                <circle cx="18" cy="18" r="14.5" stroke="currentColor" strokeWidth="1.2" strokeOpacity="0.5" strokeDasharray="2.5 2.5" />
                <circle cx="18" cy="18" r="11" stroke="currentColor" strokeWidth="1.5" />
                <circle cx="18" cy="18" r="7.5" stroke="currentColor" strokeWidth="1" strokeOpacity="0.7" />
                <path
                  d="M18 7.5v3M18 25.5v3M7.5 18h3M25.5 18h3M10.6 10.6l2.1 2.1M23.3 23.3l2.1 2.1M25.4 10.6l-2.1 2.1M12.7 23.3l-2.1 2.1"
                  stroke="currentColor"
                  strokeWidth="1.35"
                  strokeLinecap="round"
                />
                <path
                  d="M18 13.8l1.2 2.4 2.7.4-2 1.9.5 2.7-2.4-1.3-2.4 1.3.5-2.7-2-1.9 2.7-.4 1.2-2.4z"
                  fill="currentColor"
                  fillOpacity="0.92"
                />
              </svg>
              <p className="header-inst font-display m-0 text-[12px] font-medium uppercase tracking-[0.10em] text-[#f1f0ff] sm:text-[15px] sm:tracking-[0.14em]">
                {activeEvent.instituteName}
              </p>
            </div>
            <h1
              onClick={handleHeaderTitleTap}
              className={`header-title font-display mt-2 mb-0 select-none touch-manipulation font-extrabold leading-[1.12] tracking-[-0.025em] text-balance text-white drop-shadow-[0_2px_10px_rgba(8,10,40,0.32)] sm:mt-2.5 ${
                longTitle ? 'text-[26px] sm:text-[36px]' : 'text-[34px] sm:text-[48px]'
              }`}
            >
              {activeEvent.eventName}
            </h1>
            <div className="header-date-badge mt-4 inline-flex items-center gap-2 rounded-full border border-white/30 bg-white/12 px-4 py-1.5 backdrop-blur-sm sm:mt-4.5 sm:px-4.5">
              <Calendar className="h-3.5 w-3.5 shrink-0 text-white/90 sm:h-4 sm:w-4" aria-hidden="true" />
              <p className="header-date font-display m-0 text-[13.5px] font-medium tracking-[0.02em] text-white/95 tabular-nums sm:text-[15px]">
                {activeEvent.eventDate}
              </p>
            </div>
          </div>
          </header>
        )}

        {/* मुख्य स्क्रीन स्विच: 5-टैप एडमिन पैनल, स्लिप, बंद कार्ड, या रजिस्ट्रेशन फ़ॉर्म */}
        {showAdmin ? (
          <AdminErrorBoundary
            key={adminRetryKey}
            onBack={() => setShowAdmin(false)}
            onRetry={() => setAdminRetryKey((prev) => prev + 1)}
          >
            <Suspense
              fallback={
                <section
                  aria-live="polite"
                  className="mx-auto max-w-[440px] rounded-2xl border border-[#dfd6ec] bg-white p-8 text-center text-[15px] font-medium text-[#54466c] shadow-[0_8px_28px_rgba(36,7,91,0.08)]"
                >
                  Loading Admin Panel...
                </section>
              }
            >
              <LazyAdminPortal
                activeEvent={activeEvent}
                onBack={() => setShowAdmin(false)}
                onSettingsSaved={handleAdminSettingsSaved}
              />
            </Suspense>
          </AdminErrorBoundary>
        ) : slipResult ? (
          <ConfirmationSlip
            result={slipResult}
            onNewForm={handleNewForm}
            instituteName={activeEvent.instituteName}
            eventName={activeEvent.eventName}
            eventDate={activeEvent.eventDate}
          />
        ) : eventLoadError ? (
          <section
            aria-live="polite"
            className="rounded-[20px] border border-slate-200/80 bg-white px-6 py-10 text-center shadow-[0_10px_28px_rgba(15,23,42,0.06)] sm:px-10 sm:py-12"
          >
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-700">
              <WifiOff className="h-7 w-7" aria-hidden="true" />
            </div>
            <h2 className="font-display m-0 text-[20px] font-bold text-slate-900 sm:text-[22px]">
              इवेंट जानकारी लोड नहीं हो सकी
            </h2>
            <p className="mx-auto mt-2.5 max-w-[440px] text-[14.5px] leading-relaxed text-slate-600">
              कृपया अपना इंटरनेट कनेक्शन जाँचें और दोबारा कोशिश करें। लाइव सेटिंग लोड होने पर ही
              रजिस्ट्रेशन फ़ॉर्म खुलेगा।
            </p>
            <button
              type="button"
              onClick={handleRetryEventLoad}
              className="mt-6 inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#1f2c8f] to-[#5a22a6] px-6 py-3 text-[15px] font-semibold text-white shadow-[0_6px_18px_rgba(43,34,120,0.28)] transition hover:opacity-95 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 active:scale-[0.99]"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              दोबारा कोशिश करें (Retry)
            </button>
          </section>
        ) : !isOpen ? (
          <RegistrationClosed
            message={closedMessage}
            instituteName={activeEvent.instituteName}
            eventDate={activeEvent.eventDate}
          />
        ) : (
          <RegistrationForm
            formData={formData}
            errors={errors}
            submitting={submitting}
            submitLabel={submitLabel}
            bannerError={bannerError}
            onFieldChange={handleFieldChange}
            onFieldBlur={handleFieldBlur}
            onStateChange={handleStateChange}
            onQualificationChange={handleQualificationChange}
            onInstitutionChange={handleInstitutionChange}
            onStreamChange={handleStreamChange}
            onExperienceStatusChange={handleExperienceStatusChange}
            onWebsiteChange={(val) => setFormData((prev) => ({ ...prev, website: val }))}
            captchaRequired={captchaRequired}
            captchaCode={captchaCode}
            captchaInput={captchaInput}
            captchaError={captchaError}
            onCaptchaInputChange={(val) => {
              setCaptchaInput(val);
              if (captchaError) setCaptchaError('');
            }}
            onCaptchaRefresh={() => {
              setCaptchaCode((prev) => generateThreeDigitCaptcha(prev));
              setCaptchaInput('');
              setCaptchaError('');
            }}
            onClearForm={handleNewForm}
            onSubmit={handleSubmit}
          />
        )}
        {!showAdmin && duplicateMatch && (
          <DuplicateRegistrationModal
            record={duplicateMatch}
            instituteName={activeEvent.instituteName}
            onSubmitAgain={handleForceSubmitDuplicate}
            onClose={() => setDuplicateMatch(null)}
          />
        )}
      </main>
    </div>
  );
}
