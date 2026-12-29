import { RefreshCw, RotateCcw } from 'lucide-react';
import { useEffect, useMemo, useRef } from 'react';
import { hasMeaningfulDraftContent } from '../utils/formDraft';
import {
  ADDRESS_MAX_LENGTH,
  CATEGORY_OPTIONS,
  EMAIL_MAX_LENGTH,
  EXPERIENCE_STATUS_OPTIONS,
  EXPERIENCE_YEARS_OPTIONS,
  FormErrors,
  FormFieldKey,
  GENDER_OPTIONS,
  HARYANA_DISTRICTS,
  INSTITUTION_LABELS,
  INSTITUTION_MAX_LENGTH,
  INSTITUTION_PLACEHOLDERS,
  ITI_NAME_OPTIONS,
  NAME_MAX_LENGTH,
  OTHER_DETAILS_LABELS,
  OTHER_DETAILS_MAX_LENGTH,
  PASSOUT_YEARS,
  QUALIFICATION_OPTIONS,
  QUALIFICATION_RADIOS,
  QualificationKey,
  RegistrationFormData,
  STATE_OPTIONS,
  getMinDobISODate,
  getTodayISODate,
  normalizeMobile,
} from '../utils/registrationLogic';

interface RegistrationFormProps {
  formData: RegistrationFormData;
  errors: FormErrors;
  submitting: boolean;
  submitLabel?: string;
  bannerError: string;
  onFieldChange: (field: FormFieldKey, value: string) => void;
  onFieldBlur: (field: FormFieldKey, value: string) => void;
  onStateChange: (state: string) => void;
  onQualificationChange: (qual: QualificationKey) => void;
  onInstitutionChange: (value: string) => void;
  onStreamChange: (stream: string) => void;
  onExperienceStatusChange: (status: string) => void;
  onWebsiteChange: (val: string) => void;
  captchaRequired?: boolean;
  captchaCode?: string;
  captchaInput?: string;
  captchaError?: string;
  onCaptchaInputChange?: (value: string) => void;
  onCaptchaRefresh?: () => void;
  onClearForm?: () => void;
  onSubmit: (firstErrorFocus: (field: FormFieldKey) => void) => void;
}

// =====================================================================
// मुख्य रजिस्ट्रेशन फ़ॉर्म UI (4 सेक्शन: Personal, Contact, Education, Experience)
// सभी वैलिडेशन और स्टेट नियंत्रण App.tsx में होते हैं; यह कंपोनेंट केवल साफ़ UI दिखाता है।
// =====================================================================
const INPUT_CLASS_BASE =
  'jobfair-input w-full rounded-lg border-[1.5px] bg-white px-3 py-2.5 text-base text-[#1a1236] transition focus:border-[#3b0f8c] focus:outline-none focus:ring-[3px] focus:ring-[#3b0f8c]/20';

export function RegistrationForm({
  formData,
  errors,
  submitting,
  submitLabel,
  bannerError,
  captchaRequired = false,
  captchaCode = '',
  captchaInput = '',
  captchaError = '',
  onCaptchaInputChange,
  onCaptchaRefresh,
  onFieldChange,
  onFieldBlur,
  onStateChange,
  onQualificationChange,
  onInstitutionChange,
  onStreamChange,
  onExperienceStatusChange,
  onWebsiteChange,
  onClearForm,
  onSubmit,
}: RegistrationFormProps) {
  const formRef = useRef<HTMLFormElement>(null);
  const focusTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (focusTimerRef.current !== null) {
        window.clearTimeout(focusTimerRef.current);
      }
    };
  }, []);

  const selectedQual = formData.qualification as QualificationKey | '';
  const streamOptions = selectedQual ? QUALIFICATION_OPTIONS[selectedQual] : [];
  const otherLabel = selectedQual ? OTHER_DETAILS_LABELS[selectedQual] : 'Please specify details';
  const institutionLabel = selectedQual ? INSTITUTION_LABELS[selectedQual] : 'Institution Name';
  const institutionPlaceholder = selectedQual
    ? INSTITUTION_PLACEHOLDERS[selectedQual]
    : 'Enter institution name';

  // सबमिट पर किसी फ़ील्ड में ग़लती मिलने पर यूज़र को सीधे उसी फ़ील्ड पर स्क्रॉल व फोकस कराता है
  const focusField = (field: FormFieldKey) => {
    const root = formRef.current;
    if (!root) return;
    const selector =
      field === 'gender'
        ? 'input[name="gender"]'
        : field === 'qualification'
          ? 'input[name="qualification"]'
          : field === 'experienceStatus'
            ? 'input[name="experienceStatus"]'
            : `#${field}`;
    const el = root.querySelector<HTMLElement>(selector);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      if (focusTimerRef.current !== null) {
        window.clearTimeout(focusTimerRef.current);
      }
      focusTimerRef.current = window.setTimeout(() => {
        focusTimerRef.current = null;
        if (el.isConnected) el.focus();
      }, 160);
    }
  };

  const todayISO = useMemo(() => getTodayISODate(), []);
  const minDobISO = useMemo(() => getMinDobISODate(todayISO), [todayISO]);

  const hasFormData = useMemo(() => hasMeaningfulDraftContent(formData), [formData]);

  const inputBorderClass = (field: FormFieldKey) =>
    errors[field] ? 'border-[#b91c1c] bg-[#fef2f2]' : 'border-[#cec3e0]';

  const renderFieldError = (field: FormFieldKey) =>
    errors[field] ? (
      <p role="alert" className="m-0 text-[13.5px] font-medium text-[#b91c1c]">
        {errors[field]}
      </p>
    ) : null;

  return (
    <form
      ref={formRef}
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(focusField);
      }}
      className="space-y-4"
    >
      {bannerError && (
        <div
          role="alert"
          className="rounded-lg border-[1.5px] border-[#b91c1c] bg-[#fef2f2] px-4 py-3 text-[15px] font-semibold text-[#b91c1c]"
        >
          {bannerError}
        </div>
      )}

      {/* Section 1: Personal Information */}
      <section
        aria-labelledby="sec-personal"
        className="rounded-xl border border-[#dfd6ec] bg-white p-4 shadow-[0_4px_18px_rgba(36,7,91,0.06)] sm:p-6"
      >
        <div className="mb-4 flex items-center justify-between gap-3 border-b-2 border-[#ebe4f7] pb-2.5">
          <h2 id="sec-personal" className="m-0 text-lg font-bold text-[#3b0f8c]">
            Personal Information
          </h2>
          {hasFormData && onClearForm && (
            <button
              type="button"
              onClick={onClearForm}
              disabled={submitting}
              aria-label="Clear form"
              title="Clear form"
              className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[#dfd6ec] bg-[#faf8fd] text-[#6b5d82] transition hover:border-[#c4121a]/30 hover:bg-[#fef2f2] hover:text-[#b91c1c] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3b0f8c]/40 active:scale-95 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="candidateName" className="text-[15px] font-semibold text-[#1a1236]">
              Candidate Name <span className="text-[#b91c1c]">*</span>
            </label>
            <input
              id="candidateName"
              name="candidateName"
              type="text"
              maxLength={NAME_MAX_LENGTH}
              autoComplete="name"
              placeholder="Enter your full name"
              value={formData.candidateName}
              aria-invalid={Boolean(errors.candidateName)}
              onChange={(e) => onFieldChange('candidateName', e.target.value)}
              onBlur={(e) => onFieldBlur('candidateName', e.currentTarget.value)}
              className={`${INPUT_CLASS_BASE} ${inputBorderClass('candidateName')}`}
            />
            {renderFieldError('candidateName')}
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="fatherName" className="text-[15px] font-semibold text-[#1a1236]">
              Father&apos;s Name <span className="text-[#b91c1c]">*</span>
            </label>
            <input
              id="fatherName"
              name="fatherName"
              type="text"
              maxLength={NAME_MAX_LENGTH}
              placeholder="Enter father's full name"
              value={formData.fatherName}
              aria-invalid={Boolean(errors.fatherName)}
              onChange={(e) => onFieldChange('fatherName', e.target.value)}
              onBlur={(e) => onFieldBlur('fatherName', e.currentTarget.value)}
              className={`${INPUT_CLASS_BASE} ${inputBorderClass('fatherName')}`}
            />
            {renderFieldError('fatherName')}
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="dob" className="text-[15px] font-semibold text-[#1a1236]">
              Date of Birth <span className="text-[#b91c1c]">*</span>
            </label>
            <input
              id="dob"
              name="dob"
              type="date"
              min={minDobISO}
              max={todayISO}
              value={formData.dob}
              aria-invalid={Boolean(errors.dob)}
              onChange={(e) => onFieldChange('dob', e.target.value)}
              onBlur={(e) => onFieldBlur('dob', e.currentTarget.value)}
              className={`${INPUT_CLASS_BASE} ${inputBorderClass('dob')}`}
            />
            {renderFieldError('dob')}
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="category" className="text-[15px] font-semibold text-[#1a1236]">
              Category <span className="text-[#b91c1c]">*</span>
            </label>
            <select
              id="category"
              name="category"
              value={formData.category}
              aria-invalid={Boolean(errors.category)}
              onChange={(e) => onFieldChange('category', e.target.value)}
              className={`${INPUT_CLASS_BASE} ${inputBorderClass('category')}`}
            >
              <option value="">-- Select --</option>
              {CATEGORY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
            {renderFieldError('category')}
          </div>

          <div className="flex flex-col gap-1.5 sm:col-span-2">
            <span className="text-[15px] font-semibold text-[#1a1236]">
              Gender <span className="text-[#b91c1c]">*</span>
            </span>
            <div role="radiogroup" aria-label="Gender" className="flex flex-wrap gap-2.5">
              {GENDER_OPTIONS.map((opt) => {
                const checked = formData.gender === opt.value;
                return (
                  <label
                    key={opt.value}
                    className={`jobfair-radio-tile inline-flex cursor-pointer select-none items-center gap-2 rounded-lg border-[1.5px] px-3.5 py-2 text-[15px] transition ${
                      errors.gender
                        ? 'border-[#b91c1c] bg-[#fef2f2]'
                        : checked
                          ? 'border-[#3b0f8c] bg-[#f4effd] font-semibold text-[#2a0968]'
                          : 'border-[#cec3e0] bg-white font-medium text-[#1a1236]'
                    }`}
                  >
                    <input
                      type="radio"
                      name="gender"
                      value={opt.value}
                      checked={checked}
                      onChange={() => onFieldChange('gender', opt.value)}
                      className="h-[18px] w-[18px] accent-[#3b0f8c]"
                    />
                    <span>{opt.label}</span>
                  </label>
                );
              })}
            </div>
            {renderFieldError('gender')}
          </div>
        </div>
      </section>

      {/* Section 2: Contact and Address */}
      <section
        aria-labelledby="sec-contact"
        className="rounded-xl border border-[#dfd6ec] bg-white p-4 shadow-[0_4px_18px_rgba(36,7,91,0.06)] sm:p-6"
      >
        <h2
          id="sec-contact"
          className="mb-4 border-b-2 border-[#ebe4f7] pb-2.5 text-lg font-bold text-[#3b0f8c]"
        >
          Contact and Address
        </h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="mobile" className="text-[15px] font-semibold text-[#1a1236]">
              Mobile Number <span className="text-[#b91c1c]">*</span>
            </label>
            <input
              id="mobile"
              name="mobile"
              type="tel"
              inputMode="numeric"
              maxLength={20}
              autoComplete="tel"
              placeholder="10-digit mobile number"
              value={formData.mobile}
              aria-invalid={Boolean(errors.mobile)}
              onChange={(e) => onFieldChange('mobile', normalizeMobile(e.target.value).slice(0, 12))}
              onBlur={(e) => onFieldBlur('mobile', e.currentTarget.value)}
              className={`${INPUT_CLASS_BASE} ${inputBorderClass('mobile')}`}
            />
            {renderFieldError('mobile')}
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="email" className="text-[15px] font-semibold text-[#1a1236]">
              Email ID{' '}
              <span className="text-[13px] font-normal text-[#54466c]">(Optional)</span>
            </label>
            <input
              id="email"
              name="email"
              type="email"
              maxLength={EMAIL_MAX_LENGTH}
              autoComplete="email"
              placeholder="Enter your email ID"
              value={formData.email}
              aria-invalid={Boolean(errors.email)}
              onChange={(e) => onFieldChange('email', e.target.value)}
              onBlur={(e) => onFieldBlur('email', e.currentTarget.value)}
              className={`${INPUT_CLASS_BASE} ${inputBorderClass('email')}`}
            />
            {renderFieldError('email')}
          </div>

          <div className="flex flex-col gap-1.5 sm:col-span-2">
            <label htmlFor="state" className="text-[15px] font-semibold text-[#1a1236]">
              State <span className="text-[#b91c1c]">*</span>
            </label>
            <select
              id="state"
              name="state"
              value={formData.state}
              aria-invalid={Boolean(errors.state)}
              onChange={(e) => onStateChange(e.target.value)}
              className={`${INPUT_CLASS_BASE} ${inputBorderClass('state')}`}
            >
              <option value="">-- Select --</option>
              {STATE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
            {renderFieldError('state')}
          </div>

          {formData.state === 'Haryana' && (
            <div className="flex flex-col gap-1.5 sm:col-span-2">
              <label htmlFor="district" className="text-[15px] font-semibold text-[#1a1236]">
                District <span className="text-[#b91c1c]">*</span>
              </label>
              <select
                id="district"
                name="district"
                value={formData.district}
                aria-invalid={Boolean(errors.district)}
                onChange={(e) => onFieldChange('district', e.target.value)}
                className={`${INPUT_CLASS_BASE} ${inputBorderClass('district')}`}
              >
                <option value="">-- Select --</option>
                {HARYANA_DISTRICTS.map((dist) => (
                  <option key={dist} value={dist}>
                    {dist}
                  </option>
                ))}
              </select>
              {renderFieldError('district')}
            </div>
          )}

          <div className="flex flex-col gap-1.5 sm:col-span-2">
            <label htmlFor="address" className="text-[15px] font-semibold text-[#1a1236]">
              Full Address <span className="text-[#b91c1c]">*</span>
            </label>
            <textarea
              id="address"
              name="address"
              rows={3}
              maxLength={ADDRESS_MAX_LENGTH}
              placeholder="House number, street, village or city address"
              value={formData.address}
              aria-invalid={Boolean(errors.address)}
              onChange={(e) => onFieldChange('address', e.target.value)}
              className={`${INPUT_CLASS_BASE} min-h-[92px] resize-y ${inputBorderClass('address')}`}
            />
            {renderFieldError('address')}
          </div>
        </div>
      </section>

      {/* Section 3: Educational Qualification */}
      <section
        aria-labelledby="sec-education"
        className="rounded-xl border border-[#dfd6ec] bg-white p-4 shadow-[0_4px_18px_rgba(36,7,91,0.06)] sm:p-6"
      >
        <h2
          id="sec-education"
          className="mb-4 border-b-2 border-[#ebe4f7] pb-2.5 text-lg font-bold text-[#3b0f8c]"
        >
          Educational Qualification
        </h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5 sm:col-span-2">
            <span className="text-[15px] font-semibold text-[#1a1236]">
              Qualification <span className="text-[#b91c1c]">*</span>
            </span>
            <div role="radiogroup" aria-label="Qualification" className="flex flex-wrap gap-2.5">
              {QUALIFICATION_RADIOS.map((opt) => {
                const checked = formData.qualification === opt.value;
                return (
                  <label
                    key={opt.value}
                    className={`jobfair-radio-tile inline-flex cursor-pointer select-none items-center gap-2 rounded-lg border-[1.5px] px-3.5 py-2 text-[15px] transition ${
                      errors.qualification
                        ? 'border-[#b91c1c] bg-[#fef2f2]'
                        : checked
                          ? 'border-[#3b0f8c] bg-[#f4effd] font-semibold text-[#2a0968]'
                          : 'border-[#cec3e0] bg-white font-medium text-[#1a1236]'
                    }`}
                  >
                    <input
                      type="radio"
                      name="qualification"
                      value={opt.value}
                      checked={checked}
                      onChange={() => onQualificationChange(opt.value)}
                      className="h-[18px] w-[18px] accent-[#3b0f8c]"
                    />
                    <span>{opt.label}</span>
                  </label>
                );
              })}
            </div>
            {renderFieldError('qualification')}
          </div>

          {selectedQual && (
            <div className="flex flex-col gap-1.5 sm:col-span-2">
              <label htmlFor="streamTrade" className="text-[15px] font-semibold text-[#1a1236]">
                Stream / Trade / Degree <span className="text-[#b91c1c]">*</span>
              </label>
              <select
                id="streamTrade"
                name="streamTrade"
                value={formData.streamTrade}
                aria-invalid={Boolean(errors.streamTrade)}
                onChange={(e) => onStreamChange(e.target.value)}
                className={`${INPUT_CLASS_BASE} ${inputBorderClass('streamTrade')}`}
              >
                <option value="">-- Select --</option>
                {streamOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              {renderFieldError('streamTrade')}
            </div>
          )}

          {selectedQual && formData.streamTrade === 'Other' && (
            <div className="flex flex-col gap-1.5 sm:col-span-2">
              <label htmlFor="otherDetails" className="text-[15px] font-semibold text-[#1a1236]">
                {otherLabel} <span className="text-[#b91c1c]">*</span>
              </label>
              <input
                id="otherDetails"
                name="otherDetails"
                type="text"
                maxLength={OTHER_DETAILS_MAX_LENGTH}
                placeholder="Enter details here"
                value={formData.otherDetails}
                aria-invalid={Boolean(errors.otherDetails)}
                onChange={(e) => onFieldChange('otherDetails', e.target.value)}
                className={`${INPUT_CLASS_BASE} ${inputBorderClass('otherDetails')}`}
              />
              {renderFieldError('otherDetails')}
            </div>
          )}

          {selectedQual === 'ITI' && (
            <div className="flex flex-col gap-1.5 sm:col-span-2">
              <label htmlFor="institutionName" className="text-[15px] font-semibold text-[#1a1236]">
                {institutionLabel} <span className="text-[#b91c1c]">*</span>
              </label>
              <select
                id="institutionName"
                name="institutionName"
                value={formData.institutionName}
                aria-invalid={Boolean(errors.institutionName)}
                onChange={(e) => onInstitutionChange(e.target.value)}
                className={`${INPUT_CLASS_BASE} ${inputBorderClass('institutionName')}`}
              >
                <option value="">-- Select --</option>
                {ITI_NAME_OPTIONS.map((iti) => (
                  <option key={iti} value={iti}>
                    {iti}
                  </option>
                ))}
              </select>
              {renderFieldError('institutionName')}
            </div>
          )}

          {selectedQual === 'ITI' && formData.institutionName === 'Other' && (
            <div className="flex flex-col gap-1.5 sm:col-span-2">
              <label htmlFor="otherInstitutionName" className="text-[15px] font-semibold text-[#1a1236]">
                Please specify your ITI name <span className="text-[#b91c1c]">*</span>
              </label>
              <input
                id="otherInstitutionName"
                name="otherInstitutionName"
                type="text"
                maxLength={INSTITUTION_MAX_LENGTH}
                placeholder="Enter your ITI name"
                value={formData.otherInstitutionName}
                aria-invalid={Boolean(errors.otherInstitutionName)}
                onChange={(e) => onFieldChange('otherInstitutionName', e.target.value)}
                className={`${INPUT_CLASS_BASE} ${inputBorderClass('otherInstitutionName')}`}
              />
              {renderFieldError('otherInstitutionName')}
            </div>
          )}

          {selectedQual && selectedQual !== 'ITI' && (
            <div className="flex flex-col gap-1.5 sm:col-span-2">
              <label htmlFor="institutionName" className="text-[15px] font-semibold text-[#1a1236]">
                {institutionLabel} <span className="text-[#b91c1c]">*</span>
              </label>
              <input
                id="institutionName"
                name="institutionName"
                type="text"
                maxLength={INSTITUTION_MAX_LENGTH}
                placeholder={institutionPlaceholder}
                value={formData.institutionName}
                aria-invalid={Boolean(errors.institutionName)}
                onChange={(e) => onFieldChange('institutionName', e.target.value)}
                className={`${INPUT_CLASS_BASE} ${inputBorderClass('institutionName')}`}
              />
              {renderFieldError('institutionName')}
            </div>
          )}

          <div className="flex flex-col gap-1.5 sm:col-span-2">
            <label htmlFor="passoutYear" className="text-[15px] font-semibold text-[#1a1236]">
              Passout Year <span className="text-[#b91c1c]">*</span>
            </label>
            <select
              id="passoutYear"
              name="passoutYear"
              value={formData.passoutYear}
              aria-invalid={Boolean(errors.passoutYear)}
              onChange={(e) => onFieldChange('passoutYear', e.target.value)}
              className={`${INPUT_CLASS_BASE} ${inputBorderClass('passoutYear')}`}
            >
              <option value="">-- Select --</option>
              {PASSOUT_YEARS.map((year) => (
                <option key={year} value={year}>
                  {year}
                </option>
              ))}
            </select>
            {renderFieldError('passoutYear')}
          </div>
        </div>
      </section>

      {/* Section 4: Work Experience */}
      <section
        aria-labelledby="sec-experience"
        className="rounded-xl border border-[#dfd6ec] bg-white p-4 shadow-[0_4px_18px_rgba(36,7,91,0.06)] sm:p-6"
      >
        <h2
          id="sec-experience"
          className="mb-4 border-b-2 border-[#ebe4f7] pb-2.5 text-lg font-bold text-[#3b0f8c]"
        >
          Work Experience
        </h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5 sm:col-span-2">
            <span className="text-[15px] font-semibold text-[#1a1236]">
              Experience Status <span className="text-[#b91c1c]">*</span>
            </span>
            <div role="radiogroup" aria-label="Experience Status" className="flex flex-wrap gap-2.5">
              {EXPERIENCE_STATUS_OPTIONS.map((opt) => {
                const checked = formData.experienceStatus === opt.value;
                return (
                  <label
                    key={opt.value}
                    className={`jobfair-radio-tile inline-flex cursor-pointer select-none items-center gap-2 rounded-lg border-[1.5px] px-3.5 py-2 text-[15px] transition ${
                      errors.experienceStatus
                        ? 'border-[#b91c1c] bg-[#fef2f2]'
                        : checked
                          ? 'border-[#3b0f8c] bg-[#f4effd] font-semibold text-[#2a0968]'
                          : 'border-[#cec3e0] bg-white font-medium text-[#1a1236]'
                    }`}
                  >
                    <input
                      type="radio"
                      name="experienceStatus"
                      value={opt.value}
                      checked={checked}
                      onChange={() => onExperienceStatusChange(opt.value)}
                      className="h-[18px] w-[18px] accent-[#3b0f8c]"
                    />
                    <span>{opt.label}</span>
                  </label>
                );
              })}
            </div>
            {renderFieldError('experienceStatus')}
          </div>

          {formData.experienceStatus === 'Experienced' && (
            <div className="flex flex-col gap-1.5 sm:col-span-2">
              <label htmlFor="experienceYears" className="text-[15px] font-semibold text-[#1a1236]">
                Years of Experience <span className="text-[#b91c1c]">*</span>
              </label>
              <select
                id="experienceYears"
                name="experienceYears"
                value={formData.experienceYears}
                aria-invalid={Boolean(errors.experienceYears)}
                onChange={(e) => onFieldChange('experienceYears', e.target.value)}
                className={`${INPUT_CLASS_BASE} ${inputBorderClass('experienceYears')}`}
              >
                <option value="">-- Select --</option>
                {EXPERIENCE_YEARS_OPTIONS.map((yr) => (
                  <option key={yr} value={yr}>
                    {yr}
                  </option>
                ))}
              </select>
              {renderFieldError('experienceYears')}
            </div>
          )}
        </div>
      </section>

      {/* हनीपॉट फ़ील्ड (इंसानों से छिपा हुआ): स्पैम बॉट इसे भरते ही Backend पर ब्लॉक हो जाते हैं */}
      <input
        type="text"
        name="website"
        id="website"
        className="hidden"
        tabIndex={-1}
        autoComplete="off"
        aria-hidden="true"
        value={formData.website}
        onChange={(e) => onWebsiteChange(e.target.value)}
      />

      {captchaRequired && captchaCode && (
        <section
          aria-labelledby="sec-captcha"
          className="rounded-xl border border-[#dfd6ec] bg-white p-4 shadow-[0_4px_18px_rgba(36,7,91,0.06)] sm:p-5"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-col gap-1">
              <label
                id="sec-captcha"
                htmlFor="captcha-input"
                className="text-[15px] font-semibold text-[#1a1236]"
              >
                Security Code <span className="text-[#b91c1c]">*</span>
              </label>
              <p className="m-0 text-[13px] text-[#5c4f78]">
                Please enter the 3-digit number shown here to continue.
              </p>
            </div>
            <div className="flex items-center gap-2.5">
              <div
                aria-label={`Security code ${captchaCode.split('').join(' ')}`}
                className="relative flex h-12 min-w-[116px] select-none items-center justify-center overflow-hidden rounded-lg border border-[#cfc3e6] bg-[#f4effd] px-4"
              >
                <svg
                  className="pointer-events-none absolute inset-0 h-full w-full opacity-35"
                  viewBox="0 0 120 48"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                >
                  <line x1="0" y1="14" x2="120" y2="34" stroke="#6d28d9" strokeWidth="1" />
                  <line x1="0" y1="36" x2="120" y2="10" stroke="#7c3aed" strokeWidth="1" />
                </svg>
                <span className="relative z-10 font-mono text-[24px] font-extrabold tracking-[0.28em] text-[#2a0968] tabular-nums">
                  {captchaCode}
                </span>
              </div>
              <button
                type="button"
                onClick={onCaptchaRefresh}
                disabled={submitting}
                aria-label="New 3-digit security code"
                title="New code"
                className="inline-flex h-12 w-12 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-[#cec3e0] bg-white text-[#3b0f8c] transition hover:bg-[#f4effd] focus:outline-none focus:ring-2 focus:ring-[#3b0f8c]/30 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <RefreshCw className="h-4.5 w-4.5" aria-hidden="true" />
              </button>
            </div>
          </div>
          <div className="mt-3">
            <input
              id="captcha-input"
              name="captchaInput"
              type="text"
              inputMode="numeric"
              maxLength={3}
              autoComplete="off"
              placeholder="Enter 3-digit code"
              value={captchaInput}
              aria-invalid={Boolean(captchaError)}
              onChange={(e) => {
                const digitsOnly = e.target.value.replace(/\D+/g, '').slice(0, 3);
                onCaptchaInputChange?.(digitsOnly);
              }}
              className={`${INPUT_CLASS_BASE} max-w-[220px] text-center font-mono text-lg font-semibold tracking-[0.2em] tabular-nums placeholder:font-sans placeholder:text-[15px] placeholder:font-normal placeholder:tracking-normal ${
                captchaError
                  ? 'border-[#b91c1c] bg-[#fef2f2]'
                  : 'border-[#cec3e0]'
              }`}
            />
            {captchaError && (
              <p role="alert" className="mt-1.5 text-[13.5px] font-medium text-[#b91c1c]">
                {captchaError}
              </p>
            )}
          </div>
        </section>
      )}

      <div className="pt-1">
        <button
          type="submit"
          disabled={submitting}
          className="min-h-[48px] w-full cursor-pointer rounded-xl bg-gradient-to-r from-[#3b0f8c] to-[#5517a6] px-5 py-3 text-base font-bold text-white shadow-[0_6px_18px_rgba(59,15,140,0.28)] transition hover:from-[#2c0a6e] hover:to-[#431088] disabled:cursor-not-allowed disabled:opacity-75"
        >
          {submitting ? submitLabel || 'कृपया प्रतीक्षा करें...' : 'Submit'}
        </button>
      </div>
    </form>
  );
}
