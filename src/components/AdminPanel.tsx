import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Download,
  LayoutDashboard,
  LogOut,
  RefreshCw,
  Save,
  Search,
  Settings,
} from 'lucide-react';
import {
  downloadAllEventsCsv,
  downloadSingleEventCsv,
  exportCachedRowsCsv,
  fetchEventsList,
  fetchEventStats,
  saveAdminEventSettings,
  searchEventRegistrations,
  signOutAdmin,
  subscribeAdminAuth,
} from '../services/firebaseAdmin';
import { buildEventKey } from '../services/firebaseRegistrationLogic';
import {
  ActiveEventState,
  AdminEventListItem,
  AdminRegistrationRecord,
  AdminSettingsFormInput,
  buildAutoClosePresetIST,
  buildEventSummary,
  epochMsToISTInputValue,
  formatISTDisplay,
  formatRemainingTime,
  isActiveEventCurrentlyOpen,
  mergeEventsForDropdown,
  validateAdminSettingsInput,
} from '../utils/adminLogic';
import { parseAutoCloseDateTimeIST } from '../utils/autoClose';
import { downloadRegistrationSlipPng } from '../utils/slipImage';
import { AdminLogin } from './AdminLogin';

interface AdminPortalProps {
  activeEvent: ActiveEventState;
  onBack: () => void;
  onSettingsSaved: (nextEvent: ActiveEventState) => void;
}

export function AdminPortal({ activeEvent, onBack, onSettingsSaved }: AdminPortalProps) {
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

  useEffect(() => {
    const unsubscribe = subscribeAdminAuth((user) => {
      setAuthUser(user);
      setAuthReady(true);
    });
    return () => unsubscribe();
  }, []);

  if (!authReady) {
    return (
      <section className="mx-auto max-w-[440px] rounded-2xl border border-[#dfd6ec] bg-white p-8 text-center text-[15px] font-medium text-[#54466c] shadow-[0_4px_18px_rgba(36,7,91,0.06)]">
        Checking session...
      </section>
    );
  }

  if (!authUser) {
    return <AdminLogin onBack={onBack} />;
  }

  return (
    <AdminDashboard
      activeEvent={activeEvent}
      onBack={onBack}
      onSettingsSaved={onSettingsSaved}
    />
  );
}

interface AdminDashboardProps {
  activeEvent: ActiveEventState;
  onBack: () => void;
  onSettingsSaved: (nextEvent: ActiveEventState) => void;
}

type AdminTab = 'overview' | 'settings' | 'export' | 'search';

const ADMIN_TABS: Array<{ id: AdminTab; label: string; Icon: typeof LayoutDashboard }> = [
  { id: 'overview', label: 'Overview', Icon: LayoutDashboard },
  { id: 'settings', label: 'Settings', Icon: Settings },
  { id: 'export', label: 'Export', Icon: Download },
  { id: 'search', label: 'Search', Icon: Search },
];

function AdminDashboard({
  activeEvent,
  onBack,
  onSettingsSaved,
}: AdminDashboardProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const switchTab = (tab: AdminTab) => {
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Dashboard live stats (1 Read from counters/main)
  const [totalCount, setTotalCount] = useState<number | null>(null);
  const [lastRegAtMs, setLastRegAtMs] = useState<number | null>(null);
  const [statsLoading, setStatsLoading] = useState(false);
  const [statsError, setStatsError] = useState('');

  // Events dropdown list (1 Read per saved event doc)
  const [storedEvents, setStoredEvents] = useState<AdminEventListItem[]>([]);
  const [selectedEventKey, setSelectedEventKey] = useState<string>(activeEvent.eventKey);
  const [eventsError, setEventsError] = useState('');

  // Event settings editor
  const [formState, setFormState] = useState<AdminSettingsFormInput>(() => ({
    instituteName: activeEvent.instituteName,
    eventName: activeEvent.eventName,
    eventDate: activeEvent.eventDate,
    regPrefix: activeEvent.regPrefix,
    registrationOpen: activeEvent.registrationOpen,
    autoCloseInputIST: epochMsToISTInputValue(activeEvent.autoCloseAtMs),
    closedMessage: activeEvent.closedMessage,
  }));
  const [formErrors, setFormErrors] = useState<Partial<Record<keyof AdminSettingsFormInput, string>>>({});
  const [saving, setSaving] = useState(false);
  const [saveNotice, setSaveNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  // CSV Export state + in-memory cache (saves Firestore Reads on repeat downloads & powers summary)
  const [exportingMode, setExportingMode] = useState<'single' | 'all' | null>(null);
  const [exportNotice, setExportNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [confirmExportAll, setConfirmExportAll] = useState(false);
  const [cachedExports, setCachedExports] = useState<
    Record<string, { rows: AdminRegistrationRecord[]; fetchedAtMs: number }>
  >({});

  // Quick Copy Link feedback
  const [linkCopied, setLinkCopied] = useState(false);
  const [copyError, setCopyError] = useState('');
  const copyTimerRef = useRef<number | null>(null);
  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  // Exact indexed search state (limit 20)
  const [searchMode, setSearchMode] = useState<'mobile' | 'registrationId'>('mobile');
  const [searchValue, setSearchValue] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<AdminRegistrationRecord[] | null>(null);
  const [searchError, setSearchError] = useState('');
  const [expandedRowId, setExpandedRowId] = useState<string | null>(null);
  const [slipDownloadingId, setSlipDownloadingId] = useState<string | null>(null);

  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  const eventOptions = useMemo(
    () => mergeEventsForDropdown(storedEvents, activeEvent),
    [storedEvents, activeEvent],
  );

  const selectedEvent = useMemo(
    () => eventOptions.find((ev) => ev.eventKey === selectedEventKey) || eventOptions[0],
    [eventOptions, selectedEventKey],
  );

  const selectedCachedExport = selectedEvent ? cachedExports[selectedEvent.eventKey] : undefined;
  const selectedEventSummary = useMemo(
    () => (selectedCachedExport ? buildEventSummary(selectedCachedExport.rows) : null),
    [selectedCachedExport],
  );

  const loadStats = useCallback(async (eventKey: string) => {
    setStatsLoading(true);
    setStatsError('');
    try {
      const stats = await fetchEventStats(eventKey);
      setTotalCount(stats.totalCount);
      setLastRegAtMs(stats.lastUpdatedAtMs);
    } catch (err) {
      setStatsError(err instanceof Error ? err.message : 'Failed to load count.');
    } finally {
      setStatsLoading(false);
    }
  }, []);

  const loadEvents = useCallback(async () => {
    setEventsError('');
    try {
      const list = await fetchEventsList();
      setStoredEvents(list);
    } catch (err) {
      setEventsError(err instanceof Error ? err.message : 'Failed to load events list.');
    }
  }, []);

  useEffect(() => {
    void loadStats(activeEvent.eventKey);
    void loadEvents();
  }, [activeEvent.eventKey, loadStats, loadEvents]);

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaveNotice(null);

    const validation = validateAdminSettingsInput(formState);
    if (!validation.valid || !validation.normalized) {
      setFormErrors(validation.errors);
      setSaveNotice({ tone: 'error', text: 'Please fix the highlighted fields before saving.' });
      return;
    }

    setFormErrors({});
    setSaving(true);
    try {
      const eventChanged = validation.normalized.eventKey !== activeEvent.eventKey;
      const previousStored = eventChanged
        ? storedEvents.find((ev) => ev.eventKey === activeEvent.eventKey)
        : undefined;
      await saveAdminEventSettings({
        ...validation.normalized,
        previousEventToClose:
          previousStored && previousStored.registrationOpen
            ? {
                eventKey: previousStored.eventKey,
                eventName: previousStored.eventName,
                eventDate: previousStored.eventDate,
                regPrefix: previousStored.regPrefix || 'R',
                autoCloseAtMs: previousStored.autoCloseAtMs,
              }
            : undefined,
      });
      const nextActive: ActiveEventState = {
        ...validation.normalized,
        source: 'firebase',
      };
      onSettingsSaved(nextActive);
      setSelectedEventKey(nextActive.eventKey);
      setSaveNotice({
        tone: 'success',
        text: `Settings saved. Active event folder is "${nextActive.eventKey}".`,
      });
      if (!eventChanged) {
        void loadEvents();
      }
    } catch (err) {
      setSaveNotice({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Unable to save settings.',
      });
    } finally {
      setSaving(false);
    }
  };

  const loadEventIntoEditor = (ev: AdminEventListItem) => {
    setSelectedEventKey(ev.eventKey);
    setFormState({
      instituteName: activeEvent.instituteName,
      eventName: ev.eventName,
      eventDate: ev.eventDate,
      regPrefix: ev.regPrefix || 'R',
      registrationOpen: ev.registrationOpen,
      autoCloseInputIST: epochMsToISTInputValue(ev.autoCloseAtMs),
      closedMessage: activeEvent.closedMessage,
    });
    setFormErrors({});
    setSaveNotice({
      tone: 'success',
      text: `Loaded "${ev.eventName} (${ev.eventDate})" into the editor. Adjust open/close or time and press Save Settings to make it live.`,
    });
  };

  const editorEventKey =
    formState.eventName.trim() && formState.eventDate.trim()
      ? buildEventKey(formState.eventName, formState.eventDate)
      : '';
  const matchedEditorEvent = eventOptions.find((ev) => ev.eventKey === editorEventKey);
  const matchedEditorEventKey = matchedEditorEvent ? matchedEditorEvent.eventKey : '';

  const isSettingsDirty =
    formState.instituteName.trim() !== activeEvent.instituteName.trim() ||
    formState.eventName.trim() !== activeEvent.eventName.trim() ||
    formState.eventDate.trim() !== activeEvent.eventDate.trim() ||
    formState.regPrefix.trim().toUpperCase() !== (activeEvent.regPrefix || 'R').toUpperCase() ||
    formState.registrationOpen !== activeEvent.registrationOpen ||
    formState.autoCloseInputIST.trim() !== epochMsToISTInputValue(activeEvent.autoCloseAtMs) ||
    formState.closedMessage.trim() !== activeEvent.closedMessage.trim();

  const isPrefixChangedOnExistingEvent =
    Boolean(matchedEditorEvent) &&
    formState.regPrefix.trim().toUpperCase() !== (matchedEditorEvent?.regPrefix || 'R').toUpperCase();

  const parsedEditorAutoCloseMs = formState.autoCloseInputIST.trim()
    ? parseAutoCloseDateTimeIST(formState.autoCloseInputIST.trim())
    : null;
  const isAutoCloseInPast =
    formState.registrationOpen &&
    parsedEditorAutoCloseMs !== null &&
    parsedEditorAutoCloseMs <= nowMs;

  const handleExportSingle = async () => {
    if (exportingMode || !selectedEvent) return;
    setConfirmExportAll(false);
    setExportingMode('single');
    setExportNotice(null);
    try {
      const { count, rows } = await downloadSingleEventCsv(selectedEvent);
      setCachedExports((prev) => ({
        ...prev,
        [selectedEvent.eventKey]: { rows, fetchedAtMs: Date.now() },
      }));
      setExportNotice({
        tone: 'success',
        text:
          count > 0
            ? `Downloaded ${count} registrations for ${selectedEvent.eventName} (${selectedEvent.eventDate}).`
            : `No registrations found for ${selectedEvent.eventName} (${selectedEvent.eventDate}). Empty CSV downloaded.`,
      });
    } catch (err) {
      setExportNotice({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Failed to export CSV.',
      });
    } finally {
      setExportingMode(null);
    }
  };

  const handleRedownloadCached = () => {
    if (!selectedEvent || !selectedCachedExport) return;
    exportCachedRowsCsv(selectedCachedExport.rows, selectedEvent);
    setExportNotice({
      tone: 'success',
      text: `Re-downloaded ${selectedCachedExport.rows.length} cached registrations (0 extra Firestore Reads).`,
    });
  };

  const handleExportAll = async () => {
    if (exportingMode) return;
    setConfirmExportAll(false);
    setExportingMode('all');
    setExportNotice(null);
    try {
      const count = await downloadAllEventsCsv(eventOptions);
      setExportNotice({
        tone: 'success',
        text: `Downloaded ${count} total registrations across ${eventOptions.length} event(s).`,
      });
    } catch (err) {
      setExportNotice({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Failed to export all events.',
      });
    } finally {
      setExportingMode(null);
    }
  };

  const handleCopyLink = async () => {
    setCopyError('');
    try {
      const shareUrl = `${window.location.origin}${window.location.pathname}`;
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(shareUrl);
      } else {
        const temp = document.createElement('textarea');
        temp.value = shareUrl;
        temp.className = 'fixed opacity-0 pointer-events-none';
        document.body.appendChild(temp);
        temp.select();
        document.execCommand('copy');
        temp.remove();
      }
      setLinkCopied(true);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        copyTimerRef.current = null;
        setLinkCopied(false);
      }, 2000);
    } catch {
      setCopyError('Unable to copy link automatically. Copy the URL from your browser bar.');
    }
  };

  const handleSearch = async (e: FormEvent) => {
    e.preventDefault();
    if (searching || !selectedEvent) return;
    setSearching(true);
    setSearchError('');
    setSearchResults(null);
    setExpandedRowId(null);
    try {
      const results = await searchEventRegistrations({
        eventKey: selectedEvent.eventKey,
        mode: searchMode,
        value: searchValue,
        eventMeta: {
          eventName: selectedEvent.eventName,
          eventDate: selectedEvent.eventDate,
        },
      });
      setSearchResults(results);
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : 'Search failed.');
    } finally {
      setSearching(false);
    }
  };

  const handleDownloadCandidateSlip = async (row: AdminRegistrationRecord) => {
    if (slipDownloadingId) return;
    setSlipDownloadingId(row.requestId);
    setSearchError('');
    try {
      const experienceLabel =
        row.experienceStatus === 'Experienced' && row.experienceYears
          ? `${row.experienceStatus} (${row.experienceYears})`
          : row.experienceStatus;
      await downloadRegistrationSlipPng({
        instituteName: activeEvent.instituteName,
        eventName: row.eventName || selectedEvent?.eventName || activeEvent.eventName,
        eventDate: row.eventDate || selectedEvent?.eventDate || activeEvent.eventDate,
        registrationId: row.registrationId,
        details: {
          candidateName: row.candidateName,
          fatherName: row.fatherName,
          qualificationLabel: row.qualification,
          streamLabel: row.streamTrade,
          otherDetails: row.otherDetails,
          experienceLabel,
        },
      });
    } catch {
      setSearchError('Unable to generate slip right now. Please try again.');
    } finally {
      setSlipDownloadingId(null);
    }
  };

  const handleLogout = async () => {
    await signOutAdmin();
  };

  const liveOpen = isActiveEventCurrentlyOpen(activeEvent, nowMs);

  return (
    <div className="space-y-5 pb-24" data-testid="admin-dashboard">
      {/* Compact Top Gradient Title Bar */}
      <div className="relative overflow-hidden rounded-[16px] bg-gradient-to-br from-[#081f4f] via-[#2b2278] to-[#651c98] px-4 py-3 text-center text-white shadow-[0_10px_26px_rgba(20,20,82,0.24)] sm:px-6 sm:py-3.5">
        <svg
          className="no-print pointer-events-none absolute inset-0 h-full w-full"
          viewBox="0 0 780 96"
          preserveAspectRatio="xMidYMid slice"
          aria-hidden="true"
        >
          <defs>
            <radialGradient id="adm-hdr-glow-tl" cx="8%" cy="14%" r="58%">
              <stop offset="0%" stopColor="#071d56" stopOpacity="0.96" />
              <stop offset="100%" stopColor="#071d56" stopOpacity="0" />
            </radialGradient>
            <radialGradient id="adm-hdr-glow-r" cx="92%" cy="38%" r="56%">
              <stop offset="0%" stopColor="#9d34db" stopOpacity="0.68" />
              <stop offset="100%" stopColor="#9d34db" stopOpacity="0" />
            </radialGradient>
            <radialGradient id="adm-hdr-arc-right" cx="22%" cy="44%" r="70%">
              <stop offset="0%" stopColor="#f5c2ff" stopOpacity="0.24" />
              <stop offset="48%" stopColor="#a855f7" stopOpacity="0.09" />
              <stop offset="100%" stopColor="#4c1d95" stopOpacity="0" />
            </radialGradient>
          </defs>
          <rect width="780" height="96" fill="url(#adm-hdr-glow-tl)" />
          <rect width="780" height="96" fill="url(#adm-hdr-glow-r)" />
          <circle cx="718" cy="20" r="118" fill="url(#adm-hdr-arc-right)" />
        </svg>

        <h2 className="font-display relative z-10 m-0 text-[19px] font-bold tracking-[-0.015em] text-white drop-shadow-[0_1px_6px_rgba(8,10,40,0.3)] sm:text-[21px]">
          Admin Dashboard
        </h2>
      </div>

      {/* Tab 1: Overview */}
      {activeTab === 'overview' && (
        <div className="space-y-4">
          {/* Combined Status + Total Registrations Card (Uses only 1 Read from counters/main) */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1.35fr_1fr]">
            <div className="overflow-hidden rounded-2xl border border-[#dfd6ec] bg-white shadow-[0_8px_26px_rgba(36,7,91,0.08)]">
              <div
                aria-hidden="true"
                className={`h-[3px] w-full ${
                  liveOpen
                    ? 'bg-gradient-to-r from-[#15803d] via-[#3b0f8c] to-[#6d28d9]'
                    : 'bg-gradient-to-r from-[#c4121a] via-[#7f1d1d] to-[#3b0f8c]'
                }`}
              />
              <div className="grid grid-cols-2 divide-x divide-[#ece6f6]">
                {/* Left: Form Status */}
                <div
                  className={`flex min-w-0 flex-col justify-between gap-2.5 p-4 sm:p-4.5 ${
                    liveOpen
                      ? 'bg-gradient-to-br from-[#ecfdf5]/75 via-white to-white'
                      : 'bg-gradient-to-br from-[#fef2f2]/80 via-white to-white'
                  }`}
                >
                  <div className="flex min-h-[26px] items-center">
                    <span className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#6b5d82] sm:text-[11.5px]">
                      Form Status
                    </span>
                  </div>
                  <div className="flex min-h-[38px] items-center">
                    <span
                      className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-[16px] font-extrabold leading-none tracking-[-0.01em] ring-1 ring-inset sm:text-[17px] ${
                        liveOpen
                          ? 'bg-[#e7f8ee] text-[#146c37] ring-[#15803d]/20'
                          : 'bg-[#fdecec] text-[#a61b1b] ring-[#c4121a]/20'
                      }`}
                    >
                      <span
                        className={`inline-block h-2 w-2 shrink-0 rounded-full ${
                          liveOpen ? 'bg-[#16a34a]' : 'bg-[#dc2626]'
                        }`}
                        aria-hidden="true"
                      />
                      <span>{liveOpen ? 'Open' : 'Closed'}</span>
                    </span>
                  </div>
                  <div className="flex min-h-[18px] items-center gap-1.5 text-[12px] font-medium text-[#54466c] sm:text-[12.5px]">
                    <Clock className="h-3.5 w-3.5 shrink-0 text-[#7c6b96]" aria-hidden="true" />
                    <span className="truncate">{formatRemainingTime(nowMs, activeEvent.autoCloseAtMs)}</span>
                  </div>
                </div>

                {/* Right: Total Registrations */}
                <div className="flex min-w-0 flex-col justify-between gap-2.5 bg-gradient-to-br from-[#f4efff]/80 via-white to-white p-4 sm:p-4.5">
                  <div className="flex min-h-[26px] items-center justify-between gap-1.5">
                    <span className="truncate text-[11px] font-bold uppercase tracking-[0.06em] text-[#6b5d82] sm:text-[11.5px]">
                      <span className="sm:hidden">Total Reg.</span>
                      <span className="hidden sm:inline">Total Registrations</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => void loadStats(activeEvent.eventKey)}
                      disabled={statsLoading}
                      aria-label="Refresh registration count"
                      title="Refresh registration count"
                      className="inline-flex h-[26px] w-[26px] shrink-0 cursor-pointer items-center justify-center rounded-full border border-[#d6c9ea] bg-white text-[#3b0f8c] shadow-[0_1px_4px_rgba(59,15,140,0.08)] transition hover:border-[#b79ee0] hover:bg-[#f2ecfd] active:scale-95 disabled:opacity-60"
                    >
                      <RefreshCw
                        className={`h-3.5 w-3.5 ${statsLoading ? 'animate-spin' : ''}`}
                        aria-hidden="true"
                      />
                    </button>
                  </div>
                  <div className="flex min-h-[38px] items-center">
                    <span className="text-[32px] font-extrabold leading-none tracking-tight tabular-nums text-[#3b0f8c]">
                      {statsLoading ? '...' : totalCount !== null ? totalCount : '—'}
                    </span>
                  </div>
                  <p
                    className="m-0 flex min-h-[18px] items-center truncate text-[12px] font-medium text-[#54466c] sm:text-[12.5px]"
                    title={activeEvent.eventName}
                  >
                    {activeEvent.eventName}
                  </p>
                </div>
              </div>
            </div>

            <div className="flex flex-col justify-between gap-2 rounded-2xl border border-[#dfd6ec] bg-white p-4 shadow-[0_6px_22px_rgba(36,7,91,0.06)] sm:p-4.5">
              <div className="flex min-h-[26px] items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#6b5d82] sm:text-[11.5px]">
                  Last Registration
                </span>
                <span className="inline-flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-full bg-[#f4efff] text-[#3b0f8c]">
                  <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
              </div>
              <div className="text-[15px] font-bold leading-snug text-[#1a1236]">
                {lastRegAtMs ? formatISTDisplay(lastRegAtMs) : 'No entries yet'}
              </div>
              <p className="m-0 truncate text-[12px] font-medium text-[#54466c] sm:text-[12.5px]" title={activeEvent.eventKey}>
                Folder: {activeEvent.eventKey}
              </p>
            </div>
          </div>

          {statsError && (
            <div
              role="alert"
              className="rounded-lg border border-[#c4121a]/30 bg-[#fef2f2] px-4 py-2.5 text-[13.5px] font-medium text-[#991b1b]"
            >
              {statsError}
            </div>
          )}

          {/* Active Event Details Summary + Quick Tab Shortcuts */}
          <section className="rounded-xl border border-[#dfd6ec] bg-white p-5 shadow-[0_4px_18px_rgba(36,7,91,0.06)] sm:p-6">
            <h3 className="font-display m-0 border-b border-[#ece5f5] pb-3 text-[17.5px] font-bold text-[#3b0f8c]">
              Active Event Details
            </h3>
            <dl className="m-0 mt-4 grid grid-cols-1 gap-x-6 gap-y-3 text-[13.5px] sm:grid-cols-2">
              <div className="flex flex-col gap-0.5">
                <dt className="text-[12px] font-semibold uppercase tracking-wide text-[#6b5d82]">
                  Event Name
                </dt>
                <dd className="m-0 font-semibold text-[#1a1236]">{activeEvent.eventName}</dd>
              </div>
              <div className="flex flex-col gap-0.5">
                <dt className="text-[12px] font-semibold uppercase tracking-wide text-[#6b5d82]">
                  Event Date
                </dt>
                <dd className="m-0 font-semibold text-[#1a1236]">{activeEvent.eventDate}</dd>
              </div>
              <div className="flex flex-col gap-0.5">
                <dt className="text-[12px] font-semibold uppercase tracking-wide text-[#6b5d82]">
                  Institute
                </dt>
                <dd className="m-0 font-medium text-[#1a1236]">{activeEvent.instituteName}</dd>
              </div>
              <div className="flex flex-col gap-0.5">
                <dt className="text-[12px] font-semibold uppercase tracking-wide text-[#6b5d82]">
                  ID Prefix
                </dt>
                <dd className="m-0 font-semibold tabular-nums text-[#3b0f8c]">
                  {activeEvent.regPrefix || 'R'} (starts at {activeEvent.regPrefix || 'R'}0001)
                </dd>
              </div>
              <div className="flex flex-col gap-0.5">
                <dt className="text-[12px] font-semibold uppercase tracking-wide text-[#6b5d82]">
                  Auto-Close (IST)
                </dt>
                <dd className="m-0 font-medium text-[#1a1236]">
                  {activeEvent.autoCloseAtMs ? formatISTDisplay(activeEvent.autoCloseAtMs) : 'Disabled'}
                </dd>
              </div>
              <div className="flex flex-col gap-0.5">
                <dt className="text-[12px] font-semibold uppercase tracking-wide text-[#6b5d82]">
                  Folder ID
                </dt>
                <dd className="m-0 truncate font-mono text-[12.5px] text-[#54466c]" title={activeEvent.eventKey}>
                  {activeEvent.eventKey}
                </dd>
              </div>
            </dl>
          </section>

          {copyError && (
            <div
              role="alert"
              className="rounded-lg border border-[#c4121a]/30 bg-[#fef2f2] px-4 py-2.5 text-[13.5px] font-medium text-[#991b1b]"
            >
              {copyError}
            </div>
          )}

          {/* Quick Actions (moved to bottom of Overview tab) */}
          <div className="rounded-xl border border-[#dfd6ec] bg-white p-3 shadow-[0_4px_18px_rgba(36,7,91,0.05)] sm:p-3.5">
            <div className="flex w-full flex-nowrap items-center gap-1.5 sm:gap-2.5">
              <button
                type="button"
                onClick={handleCopyLink}
                className="inline-flex min-h-[38px] flex-1 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-[#cfc4e2] bg-[#f8f5fe] px-2.5 py-2 text-[12.5px] font-semibold text-[#3b0f8c] transition hover:bg-[#efe7ff] sm:text-[13.5px]"
              >
                {linkCopied ? (
                  <Check className="h-3.5 w-3.5 shrink-0 text-[#15803d] sm:h-4 sm:w-4" aria-hidden="true" />
                ) : (
                  <Copy className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" aria-hidden="true" />
                )}
                <span>{linkCopied ? 'Copied!' : 'Copy Link'}</span>
              </button>
              <button
                type="button"
                onClick={onBack}
                className="inline-flex min-h-[38px] flex-1 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-[#cfc4e2] bg-white px-2.5 py-2 text-[12.5px] font-semibold text-[#1a1236] transition hover:bg-[#f8f5fe] sm:text-[13.5px]"
              >
                <ArrowLeft className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" aria-hidden="true" />
                <span>View Form</span>
              </button>
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex min-h-[38px] flex-1 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-[#c4121a]/30 bg-[#fef2f2] px-2.5 py-2 text-[12.5px] font-semibold text-[#991b1b] transition hover:bg-[#fee2e2] sm:text-[13.5px]"
              >
                <LogOut className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" aria-hidden="true" />
                <span>Logout</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: Event Settings Card */}
      {activeTab === 'settings' && (
      <section className="rounded-xl border border-[#dfd6ec] bg-white p-5 shadow-[0_4px_18px_rgba(36,7,91,0.06)] sm:p-6">
        <h3 className="font-display m-0 border-b border-[#ece5f5] pb-3 text-[17.5px] font-bold text-[#3b0f8c]">
          Active Job Fair Settings
        </h3>
        <p className="mt-2 mb-4 text-[13.5px] leading-relaxed text-[#54466c]">
          Changing the Event Name or Event Date automatically creates a new separate folder starting from{' '}
          <strong>{formState.regPrefix.toUpperCase() || 'R'}0001</strong>. Previous event data stays safely untouched.
        </p>

        {saveNotice && (
          <div
            role="status"
            className={`mb-4 rounded-lg border px-3.5 py-2.5 text-[13.5px] font-medium ${
              saveNotice.tone === 'success'
                ? 'border-[#0f8f3a]/35 bg-[#ecfdf5] text-[#0c4f24]'
                : 'border-[#c4121a]/30 bg-[#fef2f2] text-[#991b1b]'
            }`}
          >
            {saveNotice.text}
          </div>
        )}

        <form onSubmit={handleSaveSettings} className="space-y-4" noValidate>
          {/* Saved Events Selector (0 extra Firestore Reads) */}
          <div className="rounded-lg border border-[#d6c9ea] bg-[#f6f2fd] p-3.5 sm:p-4">
            <label htmlFor="adm-settings-event" className="mb-1.5 block text-[14px] font-semibold text-[#3b0f8c]">
              Select Saved Event (Switch / Re-open)
            </label>
            <select
              id="adm-settings-event"
              value={matchedEditorEventKey}
              onChange={(e) => {
                const chosen = eventOptions.find((ev) => ev.eventKey === e.target.value);
                if (chosen) {
                  loadEventIntoEditor(chosen);
                }
              }}
              className="min-h-[44px] w-full rounded-lg border border-[#cfc4e2] bg-white px-3 text-[14.5px] text-[#1a1236] outline-none focus:border-[#3b0f8c] focus:ring-2 focus:ring-[#3b0f8c]/20"
            >
              {!matchedEditorEventKey && (
                <option value="">— New Event (unsaved) —</option>
              )}
              {eventOptions.map((ev) => {
                const evOpen = isActiveEventCurrentlyOpen(ev, nowMs);
                const isLive = ev.eventKey === activeEvent.eventKey;
                return (
                  <option key={ev.eventKey} value={ev.eventKey}>
                    {ev.eventName} — {ev.eventDate} [{evOpen ? 'Open' : 'Closed'}]
                    {isLive ? ' (Active)' : ''}
                  </option>
                );
              })}
            </select>
            {eventsError ? (
              <p className="m-0 mt-1.5 text-[12.5px] font-medium text-[#92400e]">{eventsError}</p>
            ) : (
              <p className="m-0 mt-1.5 text-[12.5px] text-[#54466c]">
                Pick any created event to load its details, toggle Open/Closed, and press <strong>Save Settings</strong>. Or change Name/Date below to create a new event.
              </p>
            )}
          </div>

          <div className="space-y-4 rounded-lg border border-[#e3dbf0] bg-[#faf8fd] p-3.5 sm:p-4">
            <div>
              <span className="mb-1.5 block text-[14px] font-semibold text-[#1a1236]">
                Registration Switch
              </span>
              <div className="flex min-h-[44px] items-center gap-3 rounded-lg border border-[#cfc4e2] bg-white px-3.5">
                <button
                  type="button"
                  role="switch"
                  aria-checked={formState.registrationOpen}
                  aria-label="Toggle registration open or closed"
                  onClick={() =>
                    setFormState((p) => ({ ...p, registrationOpen: !p.registrationOpen }))
                  }
                  className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full transition ${
                    formState.registrationOpen ? 'bg-[#15803d]' : 'bg-[#94a3b8]'
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition ${
                      formState.registrationOpen ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
                <span className="text-[14px] font-semibold text-[#1a1236]">
                  {formState.registrationOpen ? 'Open (Accepting entries)' : 'Closed (Paused)'}
                </span>
              </div>
            </div>

            <div>
              <label htmlFor="adm-closed-msg" className="mb-1.5 block text-[14px] font-semibold text-[#1a1236]">
                Closed Message *
              </label>
              <div className="grid w-full">
                <div
                  aria-hidden="true"
                  className="invisible col-start-1 row-start-1 min-h-[76px] whitespace-pre-wrap break-words rounded-lg border border-transparent px-3 py-2.5 text-[14.5px] leading-relaxed"
                >
                  {`${formState.closedMessage || ''} `}
                </div>
                <textarea
                  id="adm-closed-msg"
                  maxLength={300}
                  value={formState.closedMessage}
                  onChange={(e) => setFormState((p) => ({ ...p, closedMessage: e.target.value }))}
                  className="col-start-1 row-start-1 min-h-[76px] w-full resize-none overflow-hidden rounded-lg border border-[#cfc4e2] bg-white px-3 py-2.5 text-[14.5px] leading-relaxed text-[#1a1236] outline-none focus:border-[#3b0f8c] focus:ring-2 focus:ring-[#3b0f8c]/20"
                />
              </div>
              {formErrors.closedMessage && (
                <p className="m-0 mt-1 text-[12.5px] font-medium text-[#b91c1c]">{formErrors.closedMessage}</p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="adm-event-name" className="mb-1.5 block text-[14px] font-semibold text-[#1a1236]">
                Event Name *
              </label>
              <input
                id="adm-event-name"
                type="text"
                value={formState.eventName}
                onChange={(e) => setFormState((p) => ({ ...p, eventName: e.target.value }))}
                placeholder="e.g. Mega Job Fair"
                className="min-h-[44px] w-full rounded-lg border border-[#cfc4e2] bg-white px-3 text-[14.5px] text-[#1a1236] outline-none focus:border-[#3b0f8c] focus:ring-2 focus:ring-[#3b0f8c]/20"
              />
              {formErrors.eventName && (
                <p className="m-0 mt-1 text-[12.5px] font-medium text-[#b91c1c]">{formErrors.eventName}</p>
              )}
            </div>

            <div>
              <label htmlFor="adm-event-date" className="mb-1.5 block text-[14px] font-semibold text-[#1a1236]">
                Event Date *
              </label>
              <input
                id="adm-event-date"
                type="text"
                value={formState.eventDate}
                onChange={(e) => setFormState((p) => ({ ...p, eventDate: e.target.value }))}
                placeholder="e.g. 28 December 2026"
                className="min-h-[44px] w-full rounded-lg border border-[#cfc4e2] bg-white px-3 text-[14.5px] text-[#1a1236] outline-none focus:border-[#3b0f8c] focus:ring-2 focus:ring-[#3b0f8c]/20"
              />
              {formErrors.eventDate && (
                <p className="m-0 mt-1 text-[12.5px] font-medium text-[#b91c1c]">{formErrors.eventDate}</p>
              )}
            </div>

            <div>
              <label htmlFor="adm-institute" className="mb-1.5 block text-[14px] font-semibold text-[#1a1236]">
                Institute Name *
              </label>
              <input
                id="adm-institute"
                type="text"
                value={formState.instituteName}
                onChange={(e) => setFormState((p) => ({ ...p, instituteName: e.target.value }))}
                className="min-h-[44px] w-full rounded-lg border border-[#cfc4e2] bg-white px-3 text-[14.5px] text-[#1a1236] outline-none focus:border-[#3b0f8c] focus:ring-2 focus:ring-[#3b0f8c]/20"
              />
              {formErrors.instituteName && (
                <p className="m-0 mt-1 text-[12.5px] font-medium text-[#b91c1c]">{formErrors.instituteName}</p>
              )}
            </div>

            <div>
              <label htmlFor="adm-prefix" className="mb-1.5 block text-[14px] font-semibold text-[#1a1236]">
                Registration ID Prefix *
              </label>
              <input
                id="adm-prefix"
                type="text"
                maxLength={6}
                value={formState.regPrefix}
                onChange={(e) =>
                  setFormState((p) => ({
                    ...p,
                    regPrefix: e.target.value.toUpperCase().replace(/[^A-Z]/g, ''),
                  }))
                }
                placeholder="R"
                className="min-h-[44px] w-full rounded-lg border border-[#cfc4e2] bg-white px-3 text-[14.5px] uppercase text-[#1a1236] outline-none focus:border-[#3b0f8c] focus:ring-2 focus:ring-[#3b0f8c]/20"
              />
              {formErrors.regPrefix && (
                <p className="m-0 mt-1 text-[12.5px] font-medium text-[#b91c1c]">{formErrors.regPrefix}</p>
              )}
              {isPrefixChangedOnExistingEvent ? (
                <p className="m-0 mt-1 text-[12px] font-medium text-[#92400e]">
                  Warning: This event already uses prefix &ldquo;{matchedEditorEvent?.regPrefix || 'R'}&rdquo;. Changing it means new entries will use &ldquo;{formState.regPrefix || 'R'}&rdquo;.
                </p>
              ) : (
                <p className="m-0 mt-1 text-[12px] text-[#6b5d82]">
                  Avoid changing prefix after candidate entries have started.
                </p>
              )}
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="adm-autoclose" className="mb-1.5 block text-[14px] font-semibold text-[#1a1236]">
                Auto-Close Date &amp; Time (IST)
              </label>
              <input
                id="adm-autoclose"
                type="datetime-local"
                value={formState.autoCloseInputIST}
                onChange={(e) => setFormState((p) => ({ ...p, autoCloseInputIST: e.target.value }))}
                className="min-h-[44px] w-full rounded-lg border border-[#cfc4e2] bg-white px-3 text-[14.5px] text-[#1a1236] outline-none focus:border-[#3b0f8c] focus:ring-2 focus:ring-[#3b0f8c]/20"
              />
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setFormState((p) => ({
                      ...p,
                      autoCloseInputIST: buildAutoClosePresetIST(Date.now(), 'today_18'),
                    }))
                  }
                  className="cursor-pointer rounded border border-[#cfc4e2] bg-[#faf8fd] px-2 py-0.5 text-[12px] font-medium text-[#3b0f8c] transition hover:bg-[#efe7ff]"
                >
                  Today 6 PM
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setFormState((p) => ({
                      ...p,
                      autoCloseInputIST: buildAutoClosePresetIST(Date.now(), 'tomorrow_18'),
                    }))
                  }
                  className="cursor-pointer rounded border border-[#cfc4e2] bg-[#faf8fd] px-2 py-0.5 text-[12px] font-medium text-[#3b0f8c] transition hover:bg-[#efe7ff]"
                >
                  Tomorrow 6 PM
                </button>
                <button
                  type="button"
                  onClick={() => setFormState((p) => ({ ...p, autoCloseInputIST: '' }))}
                  className="cursor-pointer rounded border border-[#cfc4e2] bg-white px-2 py-0.5 text-[12px] font-medium text-[#54466c] transition hover:bg-[#f4effd]"
                >
                  Clear
                </button>
              </div>
              {formErrors.autoCloseInputIST && (
                <p className="m-0 mt-1 text-[12.5px] font-medium text-[#b91c1c]">
                  {formErrors.autoCloseInputIST}
                </p>
              )}
              {!formErrors.autoCloseInputIST && isAutoCloseInPast && (
                <p
                  role="alert"
                  className="m-0 mt-1.5 rounded-md border border-[#b45309]/35 bg-[#fffbeb] px-2.5 py-1.5 text-[12.5px] font-medium text-[#92400e]"
                >
                  This auto-close time has already passed. Pick a future time or click Clear so the form stays open.
                </p>
              )}
            </div>
          </div>

          {isSettingsDirty && (
            <div
              role="status"
              className="rounded-lg border border-[#b45309]/35 bg-[#fffbeb] px-3.5 py-2.5 text-[13px] font-medium text-[#92400e]"
            >
              Unsaved changes — press <strong>Save Settings</strong> to apply these changes live.
            </div>
          )}

          <button
            type="submit"
            disabled={saving}
            className="inline-flex min-h-[46px] cursor-pointer items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-[#3b0f8c] to-[#5517a6] px-5 py-2.5 text-[15px] font-bold text-white shadow-[0_4px_14px_rgba(59,15,140,0.22)] transition hover:from-[#2c0a6e] hover:to-[#431088] disabled:cursor-not-allowed disabled:opacity-70"
          >
            <Save className="h-[18px] w-[18px]" aria-hidden="true" />
            <span>{saving ? 'Saving...' : 'Save Settings'}</span>
          </button>
        </form>
      </section>
      )}

      {/* Tab 3: Event Data Export Card (On-Demand CSV by Event & Date or All Events) */}
      {activeTab === 'export' && (
      <section className="rounded-xl border border-[#dfd6ec] bg-white p-5 shadow-[0_4px_18px_rgba(36,7,91,0.06)] sm:p-6">
        <h3 className="font-display m-0 border-b border-[#ece5f5] pb-3 text-[17.5px] font-bold text-[#3b0f8c]">
          Select Event &amp; Download CSV
        </h3>
        <p className="mt-2 mb-4 text-[13.5px] text-[#54466c]">
          Choose a specific event and date to download only that event&apos;s registrations (saves Firestore Reads).
        </p>

        {eventsError && (
          <div className="mb-3 rounded-lg border border-[#b45309]/35 bg-[#fffbeb] px-3.5 py-2.5 text-[13.5px] text-[#78350f]">
            {eventsError}
          </div>
        )}

        <div>
          <label htmlFor="adm-select-event" className="mb-1.5 block text-[14px] font-semibold text-[#1a1236]">
            Event &amp; Date
          </label>
          <select
            id="adm-select-event"
            value={selectedEvent?.eventKey || ''}
            onChange={(e) => {
              setSelectedEventKey(e.target.value);
              setSearchResults(null);
              setSearchError('');
              setExpandedRowId(null);
              setConfirmExportAll(false);
            }}
            className="min-h-[44px] w-full rounded-lg border border-[#cfc4e2] bg-white px-3 text-[14.5px] text-[#1a1236] outline-none focus:border-[#3b0f8c] focus:ring-2 focus:ring-[#3b0f8c]/20"
          >
            {eventOptions.map((ev) => {
              const evOpen = isActiveEventCurrentlyOpen(ev, nowMs);
              return (
                <option key={ev.eventKey} value={ev.eventKey}>
                  {ev.eventName} — {ev.eventDate} [{evOpen ? 'Open' : 'Closed'}]
                </option>
              );
            })}
          </select>
          {selectedEvent && (
            <p className="m-0 mt-1.5 text-[12.5px] text-[#6b5d82]">
              Prefix: <strong className="text-[#1a1236]">{selectedEvent.regPrefix || 'R'}</strong>
              <span aria-hidden="true"> · </span>
              Status:{' '}
              <strong
                className={
                  isActiveEventCurrentlyOpen(selectedEvent, nowMs)
                    ? 'text-[#15803d]'
                    : 'text-[#991b1b]'
                }
              >
                {isActiveEventCurrentlyOpen(selectedEvent, nowMs) ? 'Open' : 'Closed'}
              </strong>
              <span aria-hidden="true"> · </span>
              {formatRemainingTime(nowMs, selectedEvent.autoCloseAtMs)}
            </p>
          )}
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <button
            type="button"
            onClick={handleExportSingle}
            disabled={exportingMode !== null || !selectedEvent}
            className="inline-flex min-h-[46px] cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#15803d] px-4 py-2.5 text-[14.5px] font-bold text-white transition hover:bg-[#166534] disabled:cursor-not-allowed disabled:opacity-70"
          >
            <Download className="h-[18px] w-[18px]" aria-hidden="true" />
            <span>
              {exportingMode === 'single'
                ? 'Downloading...'
                : selectedCachedExport
                  ? 'Refresh & Download CSV'
                  : 'Download Selected Event CSV'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setConfirmExportAll(true)}
            disabled={exportingMode !== null || eventOptions.length === 0}
            className="inline-flex min-h-[46px] cursor-pointer items-center justify-center gap-2 rounded-lg border-[1.5px] border-[#3b0f8c] bg-white px-4 py-2.5 text-[14.5px] font-bold text-[#3b0f8c] transition hover:bg-[#f4effd] disabled:cursor-not-allowed disabled:opacity-70"
          >
            <Download className="h-[18px] w-[18px]" aria-hidden="true" />
            <span>{exportingMode === 'all' ? 'Downloading...' : 'Download All Events CSV'}</span>
          </button>
        </div>

        {confirmExportAll && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#b45309]/35 bg-[#fffbeb] px-4 py-3 text-[13.5px] text-[#78350f]">
            <span>
              This reads registrations across all <strong>{eventOptions.length}</strong> event(s).
              Continue?
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleExportAll}
                className="min-h-[36px] cursor-pointer rounded-md bg-[#3b0f8c] px-3 text-[13px] font-bold text-white hover:bg-[#2c0a6e]"
              >
                Confirm Download
              </button>
              <button
                type="button"
                onClick={() => setConfirmExportAll(false)}
                className="min-h-[36px] cursor-pointer rounded-md border border-[#cfc4e2] bg-white px-3 text-[13px] font-semibold text-[#54466c] hover:bg-[#f8f5fe]"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {selectedCachedExport && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#dfd6ec] bg-[#faf8fd] px-3.5 py-2.5 text-[13px] text-[#54466c]">
            <span>
              Cached in memory: <strong className="text-[#1a1236]">{selectedCachedExport.rows.length}</strong>{' '}
              row(s) · fetched {formatISTDisplay(selectedCachedExport.fetchedAtMs)}
            </span>
            <button
              type="button"
              onClick={handleRedownloadCached}
              className="cursor-pointer font-semibold text-[#3b0f8c] underline underline-offset-2 hover:text-[#2c0a6e]"
            >
              Re-download CSV (0 Reads)
            </button>
          </div>
        )}

        {exportNotice && (
          <p
            role="status"
            className={`mt-3 mb-0 rounded-lg border px-3.5 py-2.5 text-[13.5px] font-medium ${
              exportNotice.tone === 'success'
                ? 'border-[#0f8f3a]/35 bg-[#ecfdf5] text-[#0c4f24]'
                : 'border-[#c4121a]/30 bg-[#fef2f2] text-[#991b1b]'
            }`}
          >
            {exportNotice.text}
          </p>
        )}

        {selectedEventSummary && selectedEventSummary.total > 0 && (
          <div className="mt-4 rounded-lg border border-[#dfd6ec] bg-[#faf8fd] p-4">
            <h4 className="m-0 text-[14px] font-bold text-[#3b0f8c]">
              Quick Summary — {selectedEvent?.eventName} (0 extra Reads)
            </h4>
            <div className="mt-2.5 grid grid-cols-2 gap-3 text-[13px] text-[#54466c] sm:grid-cols-4">
              <div>
                <div className="text-[12px] text-[#6b5d82]">Total Loaded</div>
                <div className="text-[18px] font-extrabold tabular-nums text-[#1a1236]">
                  {selectedEventSummary.total}
                </div>
              </div>
              <div>
                <div className="text-[12px] text-[#6b5d82]">Male / Female</div>
                <div className="text-[15px] font-bold tabular-nums text-[#1a1236]">
                  {selectedEventSummary.male} / {selectedEventSummary.female}
                </div>
              </div>
              <div>
                <div className="text-[12px] text-[#6b5d82]">Fresher / Exp.</div>
                <div className="text-[15px] font-bold tabular-nums text-[#1a1236]">
                  {selectedEventSummary.fresher} / {selectedEventSummary.experienced}
                </div>
              </div>
              <div>
                <div className="text-[12px] text-[#6b5d82]">Qualifications</div>
                <div className="text-[12.5px] font-semibold text-[#1a1236]">
                  {selectedEventSummary.qualifications.map((q) => `${q.label} (${q.count})`).join(', ')}
                </div>
              </div>
            </div>
            {selectedEventSummary.topTrades.length > 0 && (
              <p className="m-0 mt-3 border-t border-[#e7dff2] pt-2.5 text-[12.5px] text-[#54466c]">
                <strong className="text-[#1a1236]">Top Trades / Streams:</strong>{' '}
                {selectedEventSummary.topTrades.map((t) => `${t.label} (${t.count})`).join(' · ')}
              </p>
            )}
          </div>
        )}
      </section>
      )}

      {/* Tab 4: Indexed Exact-Match Search Card (max 20 Reads) */}
      {activeTab === 'search' && (
      <section className="rounded-xl border border-[#dfd6ec] bg-white p-5 shadow-[0_4px_18px_rgba(36,7,91,0.06)] sm:p-6">
        <h3 className="font-display m-0 border-b border-[#ece5f5] pb-3 text-[17.5px] font-bold text-[#3b0f8c]">
          Search Registration
        </h3>
        <p className="mt-2 mb-4 text-[13.5px] text-[#54466c]">
          Exact search uses Firestore indexing (1 Read for 0 or 1 match, maximum 20 results).
        </p>

        <div className="mb-4">
          <label htmlFor="adm-search-event" className="mb-1.5 block text-[13.5px] font-semibold text-[#1a1236]">
            Event &amp; Date
          </label>
          <select
            id="adm-search-event"
            value={selectedEvent?.eventKey || ''}
            onChange={(e) => {
              setSelectedEventKey(e.target.value);
              setSearchResults(null);
              setSearchError('');
              setExpandedRowId(null);
              setConfirmExportAll(false);
            }}
            className="min-h-[44px] w-full rounded-lg border border-[#cfc4e2] bg-white px-3 text-[14.5px] text-[#1a1236] outline-none focus:border-[#3b0f8c] focus:ring-2 focus:ring-[#3b0f8c]/20"
          >
            {eventOptions.map((ev) => {
              const evOpen = isActiveEventCurrentlyOpen(ev, nowMs);
              return (
                <option key={ev.eventKey} value={ev.eventKey}>
                  {ev.eventName} — {ev.eventDate} [{evOpen ? 'Open' : 'Closed'}]
                </option>
              );
            })}
          </select>
        </div>

        <form onSubmit={handleSearch} className="grid grid-cols-1 gap-3 sm:grid-cols-[170px_1fr_auto]">
          <select
            aria-label="Search type"
            value={searchMode}
            onChange={(e) => {
              setSearchMode(e.target.value as 'mobile' | 'registrationId');
              setSearchValue('');
              setSearchError('');
              setSearchResults(null);
            }}
            className="min-h-[44px] rounded-lg border border-[#cfc4e2] bg-white px-3 text-[14px] font-medium text-[#1a1236] outline-none focus:border-[#3b0f8c] focus:ring-2 focus:ring-[#3b0f8c]/20"
          >
            <option value="mobile">Mobile Number</option>
            <option value="registrationId">Registration ID</option>
          </select>

          <input
            type="text"
            aria-label={searchMode === 'mobile' ? 'Mobile number to search' : 'Registration ID to search'}
            value={searchValue}
            onChange={(e) => setSearchValue(e.target.value)}
            placeholder={
              searchMode === 'mobile'
                ? 'Enter 10-digit mobile number'
                : `e.g. ${selectedEvent?.regPrefix || 'R'}0001`
            }
            className="min-h-[44px] rounded-lg border border-[#cfc4e2] bg-white px-3.5 text-[14.5px] text-[#1a1236] outline-none focus:border-[#3b0f8c] focus:ring-2 focus:ring-[#3b0f8c]/20"
          />

          <button
            type="submit"
            disabled={searching}
            className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-[#3b0f8c] px-5 text-[14.5px] font-bold text-white transition hover:bg-[#2c0a6e] disabled:opacity-70"
          >
            <Search className="h-4 w-4" aria-hidden="true" />
            <span>{searching ? 'Searching...' : 'Search'}</span>
          </button>
        </form>

        {searchError && (
          <div
            role="alert"
            className="mt-3 rounded-lg border border-[#c4121a]/30 bg-[#fef2f2] px-3.5 py-2.5 text-[13.5px] font-medium text-[#991b1b]"
          >
            {searchError}
          </div>
        )}

        {searchResults !== null && (
          <div className="mt-4">
            {searchResults.length === 0 ? (
              <p className="m-0 rounded-lg border border-[#dfd6ec] bg-[#faf8fd] px-4 py-3 text-center text-[14px] text-[#54466c]">
                No registration found matching &ldquo;{searchValue.trim()}&rdquo; in{' '}
                {selectedEvent?.eventName}.
              </p>
            ) : (
              <>
                {/* Mobile Card Layout (no horizontal scroll needed) */}
                <div className="space-y-3 sm:hidden">
                  {searchResults.map((row) => {
                    const isExpanded = expandedRowId === row.requestId;
                    const streamDisplay =
                      row.streamTrade === 'Other' && row.otherDetails
                        ? `Other (${row.otherDetails})`
                        : row.streamTrade;
                    return (
                      <article
                        key={row.requestId}
                        className="rounded-xl border border-[#dfd6ec] bg-[#faf8fd] p-3.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <span className="inline-block rounded-md bg-[#efe7ff] px-2 py-0.5 text-[12.5px] font-extrabold text-[#3b0f8c]">
                              {row.registrationId}
                            </span>
                            <h4 className="m-0 mt-1.5 text-[15px] font-bold text-[#1a1236]">
                              {row.candidateName}
                            </h4>
                            <p className="m-0 text-[13px] text-[#54466c]">
                              S/D/o {row.fatherName}
                            </p>
                          </div>
                          <span className="shrink-0 text-[12.5px] font-semibold tabular-nums text-[#1a1236]">
                            {row.mobile}
                          </span>
                        </div>
                        <p className="m-0 mt-2 text-[12.5px] text-[#54466c]">
                          {row.qualification} ({streamDisplay})
                          {row.submittedAtText ? ` · ${row.submittedAtText}` : ''}
                        </p>
                        <div className="mt-3 flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => void handleDownloadCandidateSlip(row)}
                            disabled={slipDownloadingId === row.requestId}
                            aria-label={`Download slip for ${row.registrationId}`}
                            className="inline-flex min-h-[36px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[#cfc4e2] bg-white px-3 text-[13px] font-semibold text-[#3b0f8c] transition hover:bg-[#efe7ff] disabled:opacity-60"
                          >
                            <Download className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{slipDownloadingId === row.requestId ? '...' : 'Slip'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setExpandedRowId(isExpanded ? null : row.requestId)}
                            aria-expanded={isExpanded}
                            aria-label={`Toggle full details for ${row.registrationId}`}
                            className="inline-flex min-h-[36px] flex-1 cursor-pointer items-center justify-center gap-1 rounded-lg border border-[#cfc4e2] bg-white px-3 text-[13px] font-semibold text-[#54466c] transition hover:bg-[#f4effd]"
                          >
                            <span>Details</span>
                            {isExpanded ? (
                              <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                            ) : (
                              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                          </button>
                        </div>
                        {isExpanded && (
                          <div className="mt-3 space-y-1.5 border-t border-[#e3dbf0] pt-2.5 text-[12.5px] text-[#54466c]">
                            <div>
                              <strong className="text-[#1a1236]">DOB / Gender / Category:</strong>{' '}
                              {row.dob} · {row.gender} · {row.category}
                            </div>
                            <div>
                              <strong className="text-[#1a1236]">Email:</strong> {row.email || '—'}
                            </div>
                            <div>
                              <strong className="text-[#1a1236]">Experience:</strong>{' '}
                              {row.experienceStatus}
                              {row.experienceYears ? ` (${row.experienceYears})` : ''}
                            </div>
                            <div>
                              <strong className="text-[#1a1236]">Institution:</strong>{' '}
                              {row.institutionName} ({row.passoutYear})
                            </div>
                            <div>
                              <strong className="text-[#1a1236]">State / District:</strong>{' '}
                              {row.state}
                              {row.district ? `, ${row.district}` : ''}
                            </div>
                            <div>
                              <strong className="text-[#1a1236]">Address:</strong> {row.address}
                            </div>
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>

                {/* Desktop / Tablet Table Layout */}
                <div className="hidden overflow-x-auto rounded-lg border border-[#dfd6ec] sm:block">
                  <table className="w-full min-w-[680px] border-collapse text-left text-[13.5px]">
                    <thead className="bg-[#f4effd] text-[#3b0f8c]">
                      <tr>
                        <th className="px-3 py-2.5 font-bold">Reg ID</th>
                        <th className="px-3 py-2.5 font-bold">Candidate</th>
                        <th className="px-3 py-2.5 font-bold">Father&apos;s Name</th>
                        <th className="px-3 py-2.5 font-bold">Mobile</th>
                        <th className="px-3 py-2.5 font-bold">Qualification</th>
                        <th className="px-3 py-2.5 font-bold">Submitted</th>
                        <th className="px-3 py-2.5 text-right font-bold">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#ece5f5] bg-white">
                      {searchResults.map((row) => {
                        const isExpanded = expandedRowId === row.requestId;
                        const streamDisplay =
                          row.streamTrade === 'Other' && row.otherDetails
                            ? `Other (${row.otherDetails})`
                            : row.streamTrade;
                        return (
                          <FragmentRow
                            key={row.requestId}
                            row={row}
                            streamDisplay={streamDisplay}
                            isExpanded={isExpanded}
                            slipDownloading={slipDownloadingId === row.requestId}
                            onToggleExpand={() =>
                              setExpandedRowId(isExpanded ? null : row.requestId)
                            }
                            onDownloadSlip={() => void handleDownloadCandidateSlip(row)}
                          />
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        )}
      </section>
      )}

      {/* Fixed Bottom Navigation Bar (4 Tabs) */}
      <nav
        aria-label="Admin sections"
        className="no-print fixed inset-x-0 bottom-0 z-40 border-t border-[#dfd6ec] bg-white/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-6px_24px_rgba(26,18,54,0.08)] backdrop-blur-md"
      >
        <div className="mx-auto grid max-w-[780px] grid-cols-4">
          {ADMIN_TABS.map(({ id, label, Icon }) => {
            const isActive = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => switchTab(id)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative flex min-h-[60px] cursor-pointer flex-col items-center justify-center gap-1 px-1 py-2 text-[12px] transition focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#3b0f8c] ${
                  isActive
                    ? 'font-bold text-[#3b0f8c]'
                    : 'font-medium text-[#6b5d82] hover:bg-[#f8f5fe]/80 hover:text-[#3b0f8c]'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`absolute inset-x-4 top-0 h-[3px] rounded-b-full transition ${
                    isActive ? 'bg-[#3b0f8c]' : 'bg-transparent'
                  }`}
                />
                <span className="relative inline-flex">
                  <Icon className={`h-5 w-5 ${isActive ? 'stroke-[2.3]' : 'stroke-[1.9]'}`} aria-hidden="true" />
                  {id === 'settings' && isSettingsDirty && (
                    <span
                      aria-label="Unsaved settings changes"
                      className="absolute -top-0.5 -right-1 h-2 w-2 rounded-full bg-[#d97706] ring-2 ring-white"
                    />
                  )}
                </span>
                <span className="leading-none">{label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

function FragmentRow({
  row,
  streamDisplay,
  isExpanded,
  slipDownloading,
  onToggleExpand,
  onDownloadSlip,
}: {
  row: AdminRegistrationRecord;
  streamDisplay: string;
  isExpanded: boolean;
  slipDownloading: boolean;
  onToggleExpand: () => void;
  onDownloadSlip: () => void;
}) {
  return (
    <>
      <tr>
        <td className="px-3 py-2.5 font-bold text-[#3b0f8c]">{row.registrationId}</td>
        <td className="px-3 py-2.5 font-medium text-[#1a1236]">{row.candidateName}</td>
        <td className="px-3 py-2.5 text-[#54466c]">{row.fatherName}</td>
        <td className="px-3 py-2.5 tabular-nums text-[#1a1236]">{row.mobile}</td>
        <td className="px-3 py-2.5 text-[#54466c]">
          {row.qualification} ({streamDisplay})
        </td>
        <td className="px-3 py-2.5 text-[12.5px] text-[#6b5d82]">
          {row.submittedAtText || '—'}
        </td>
        <td className="px-3 py-2.5">
          <div className="flex items-center justify-end gap-1.5">
            <button
              type="button"
              onClick={onDownloadSlip}
              disabled={slipDownloading}
              aria-label={`Download slip for ${row.registrationId}`}
              className="inline-flex min-h-[32px] cursor-pointer items-center gap-1 whitespace-nowrap rounded border border-[#cfc4e2] bg-[#f8f5fe] px-2 text-[12px] font-semibold text-[#3b0f8c] transition hover:bg-[#efe7ff] disabled:opacity-60"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{slipDownloading ? '...' : 'Slip'}</span>
            </button>
            <button
              type="button"
              onClick={onToggleExpand}
              aria-expanded={isExpanded}
              aria-label={`Toggle full details for ${row.registrationId}`}
              className="inline-flex min-h-[32px] cursor-pointer items-center gap-0.5 whitespace-nowrap rounded border border-[#cfc4e2] bg-white px-2 text-[12px] font-semibold text-[#54466c] transition hover:bg-[#f4effd]"
            >
              <span>Details</span>
              {isExpanded ? (
                <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>
          </div>
        </td>
      </tr>
      {isExpanded && (
        <tr className="bg-[#faf8fd]">
          <td colSpan={7} className="px-4 py-3 text-[13px] text-[#54466c]">
            <div className="grid grid-cols-1 gap-x-6 gap-y-2 sm:grid-cols-3">
              <div>
                <strong className="text-[#1a1236]">DOB / Gender / Category:</strong> {row.dob} ·{' '}
                {row.gender} · {row.category}
              </div>
              <div>
                <strong className="text-[#1a1236]">Email:</strong> {row.email || '—'}
              </div>
              <div>
                <strong className="text-[#1a1236]">Experience:</strong> {row.experienceStatus}
                {row.experienceYears ? ` (${row.experienceYears})` : ''}
              </div>
              <div>
                <strong className="text-[#1a1236]">Institution:</strong> {row.institutionName} (
                {row.passoutYear})
              </div>
              <div>
                <strong className="text-[#1a1236]">State / District:</strong> {row.state}
                {row.district ? `, ${row.district}` : ''}
              </div>
              <div className="sm:col-span-3">
                <strong className="text-[#1a1236]">Address:</strong> {row.address}
              </div>
            </div>
          </td>
        </tr>
      )}
    </>
  );
}
