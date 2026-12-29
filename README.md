# Government ITI Hansi — Job Fair Registration Portal

A mobile-first online candidate registration portal built with **React + Vite + TypeScript** and **Firebase (Firestore + Authentication)**, designed for static hosting on **GitHub Pages**. Each job fair event automatically gets its own isolated Firestore folder and fresh sequential Registration IDs (`R0001`, `R0002`, ...), managed live through a built-in **Admin Panel** without needing to edit or redeploy code.

> **हिंदी Operating Guide (SOP):** नए Event के सेटअप, नाम/Date बदलने, रजिस्ट्रेशन बंद/चालू करने और सावधानियों की पूरी जानकारी के लिए [`OPERATING_PROCEDURE.md`](./OPERATING_PROCEDURE.md) देखें।

## Features

### Candidate Registration Form
- **Welcome Loading Screen**: Displays a clean `Welcome` card with an animated spinner (`Please wait...`) while loading live event settings from Firebase (`settings/activeEvent`), preventing any flash of stale default event names or dates.
- **Personal Information**: Candidate Name and Father's Name (auto-formatted to Title Case), Date of Birth (ages 14–65 enforced), Category (`General`, `OBC`, `SC`, `ST`, `EWS`), and Gender (`Male`, `Female`).
- **Contact & Address**: 10-digit Indian Mobile Number, optional Email ID, State selector (`Haryana`, `Rajasthan`, `Punjab`, `Uttar Pradesh`, `Himachal Pradesh`, `Uttarakhand`, `Other`), conditional **District** dropdown with all 23 Haryana districts (including `Hansi` and `Hisar`), and Full Address.
- **Educational Qualification**: Dynamic conditional flows for `10th`, `12th`, `ITI`, `Diploma`, and `Graduation`:
  - Alphabetically sorted board, stream, trade (47 ITI trades), branch, and degree lists, each ending with an `Other` free-text option.
  - Dynamic institution label (`School Name`, `ITI Name`, or `Institute Name`).
  - Curated dropdown of 15 local ITIs (plus `Other` text input) when `ITI` is selected.
  - Dynamic Passout Year selector (`2000` through current year + 1, minimum `2027`).
- **Work Experience**: `Fresher` / `Experienced` selection with a conditional `Years of Experience` dropdown (`1 Year` through `10 Years`, plus `More than 10 Years`).
- **Smart Draft Autosave**: Saves in-progress entries per event in `sessionStorage` so page refreshes or brief interruptions never lose typed data.

### Real-Time Validation, Duplicate Protection & Slip Download
- **Live field feedback** (on input/blur) for Candidate Name, Father's Name, Date of Birth, Mobile, and Email.
- **Mobile normalization** (strips `+91`/`0` prefixes, validates Indian `[6-9]` 10-digit pattern, rejects repeated-digit numbers).
- **Event-Scoped Duplicate Check**: Warns candidates via a modal if the same Name + Mobile registers twice for the exact same Event Name and Event Date from the same browser—allowing instant slip re-download without blocking legitimate registrations in future events.
- **Atomic Registration IDs & Idempotency**: Every submission runs a 3-document Firestore transaction (`counters/main`, `registrations/{requestId}`, `receipts/{requestId}`) so retries never create duplicates or skip sequence numbers.
- **Client-Side PNG Confirmation Slip**: Renders a crisp, high-resolution PNG confirmation slip directly in the browser via Canvas (`Download Slip`) matching the navy-to-purple glowing header, institute emblem, and calendar date badge—plus a `Fill New Form` action.

### Built-In Admin Panel (Hidden 5-Tap Access)
- **Zero Visible Admin UI**: No admin icon, button, link, or `/admin` URL route exists on the public form (avoiding GitHub Pages 404 issues). Tap/click the event title heading **5 times consecutively** (within 2.5 seconds) to open the **Admin Login** screen.
- **Secure Email + Password Login**: Uses **Firebase Authentication** (no OTP, no repeated email verification loops, and no public sign-up).
- **Live Dashboard Stats (1 Read)**: Shows current Open/Closed status, remaining time until auto-close, total registrations (`lastRegNo`), and last registration timestamp with a manual `Refresh` button.
- **Live Event Settings (No Code Edits Needed)**: Update Institute Name, Event Name, Event Date, Registration ID Prefix (`A–Z`), one-click Open/Close switch, Auto-Close Date & Time (IST), and custom Closed Message. Saving atomically updates `/settings/activeEvent` and `/events/{eventKey}` so changes go live immediately and new events start fresh at `R0001`.
- **Event-Wise & All-Events CSV Export**: Select a specific event and date to download only that event's registrations (minimizing Firestore reads), or export all events combined. Generated CSV files include a UTF-8 BOM (Excel-ready) and neutralize spreadsheet formula injection.
- **Indexed Exact-Match Search**: Search the selected event by full 10-digit Mobile Number or Registration ID (`limit(20)`), using only 1 Read for 0 or 1 match.

### Security & Quota Efficiency
- **Hardened `firestore.rules`**:
  - Public reads/lists/updates/deletes on candidate PII records are strictly blocked (admin-only reads).
  - Admin writes require a verified admin UID document at `/admins/{uid}`.
  - Full field-level validation (types, lengths, regex patterns, enums, cross-field rules, and `serverTimestamp()` integrity).
  - Mandatory server-side lock against `/settings/activeEvent` enforcing exact `eventKey`, `registrationOpen == true`, non-expired `autoCloseAt`, and matching `regPrefix`.
- **Zero-Quota Client Protection & Caching**:
  - 3-minute `localStorage` cache for `settings/activeEvent` saves Firestore reads on refreshes and repeat visits.
  - Safe Retry card on load failure/timeout (10s) so stale `eventConfig.ts` defaults never open a form against the wrong event.
  - Minimum form fill time (6s), post-submit cooldown (30s), and a fail-open simple 3-digit captcha starting on the **4th+ registration** from the same device (with auto-next on wrong input).
- **Low Read Overhead**:
  - Opening the portal uses **0 Reads** (within cache TTL) or **1 Read** (`settings/activeEvent`).
  - Submitting a form uses **3 Writes** (and ~6–7 Reads including rules checks)—easily supporting **~6,500 registrations/day** on the free tier.
  - Admin total registration count uses **1 Read** regardless of total entries, and repeated CSV exports/summaries reuse an in-memory cache (**0 extra Reads**).

## Tech Stack
- **React 19** + **TypeScript**
- **Vite 8** (`base: './'` for GitHub Pages subpath hosting)
- **Tailwind CSS 4**
- **Firebase 13** (Firestore + Email/Password Authentication)
- **Lucide React** icons
- **Node built-in test runner** (`node:test` + `tsx`)

## Project Structure
```text
├── .github/workflows/
│   ├── deploy.yml                       # GitHub Pages CI/CD (npm install --legacy-peer-deps)
│   └── auto-close.yml                   # Optional fallback IST auto-close workflow
├── event/
│   └── eventConfig.ts                   # Default fallback event config & HTML preview metadata
├── firebase-applet-config.json          # Firebase web app configuration
├── firebase-blueprint.json              # Firestore schema blueprint
├── firestore.rules                      # Hardened Firestore security rules
├── eslint.config.mjs                    # Firestore security rules ESLint config
├── src/
│   ├── App.tsx                          # Main controller, WelcomeLoader, 5-tap Admin trigger
│   ├── firebase.ts                      # Firebase initialization & structured error helper
│   ├── index.css                        # Tailwind CSS & print styles
│   ├── components/
│   │   ├── WelcomeLoader.tsx            # Loading screen while live event settings fetch
│   │   ├── RegistrationForm.tsx         # Responsive 4-section candidate form
│   │   ├── RegistrationClosed.tsx       # Closed registration notice screen
│   │   ├── DuplicateRegistrationModal.tsx # Local duplicate warning & slip re-download
│   │   ├── ConfirmationSlip.tsx         # Downloadable PNG confirmation slip
│   │   ├── AdminLogin.tsx               # Firebase Email/Password admin login
│   │   ├── AdminPanel.tsx               # Dashboard, settings editor, CSV export & search
│   │   └── ErrorBoundary.tsx            # React error boundary
│   ├── services/
│   │   ├── firebaseRegistration.ts      # Atomic 3-document registration transaction
│   │   ├── firebaseRegistrationLogic.ts # Pure eventKey, ID & payload helpers
│   │   ├── firebaseAdmin.ts             # Auth, settings, stats, search & CSV export service
│   │   └── firebaseRegistrationLogic.test.ts
│   └── utils/
│       ├── adminLogic.ts                # 5-tap detector, validation, IST helpers, summary & CSV builder
│       ├── autoClose.ts                 # IST auto-close cutoff parser & fallback logic
│       ├── clientGuards.ts              # 3-min cache, timing/cooldown guards & fail-open 4th+ 3-digit captcha
│       ├── duplicateRegistration.ts     # Local browser duplicate check helpers
│       ├── formDraft.ts                 # sessionStorage draft autosave helper
│       ├── slipImage.ts                 # Client-side Canvas PNG slip renderer
│       ├── registrationLogic.ts         # Validation, formatting & payload helpers
│       └── *.test.ts                    # Unit tests
└── vite.config.ts                       # Vite config with base: './' & meta tag sync
```

## One-Time Admin Setup (Firebase Console)
1. Open your Firebase Console → **Authentication → Sign-in method** → enable **Email/Password** (keep public sign-up disabled).
2. Under **Authentication → Users**, click **Add user** to create your admin email & password, then copy the generated **User UID**.
3. Open **Firestore Database** (your named database) → create a top-level collection named `admins` → add a document whose **Document ID** is that **User UID**, with fields `email` (`string`) and `createdAt` (`timestamp`).
4. Open the live web app, tap/click the event heading **5 times**, log in, verify your event details, and click **Save Settings**.

## GitHub Pages Deployment
1. Push the repository to the `main` branch on GitHub.
2. In your repository settings, go to **Settings → Pages → Build and deployment** and set **Source** to **GitHub Actions**.
3. The workflow at `.github/workflows/deploy.yml` runs type-checking, all unit tests, `vite build`, and deploys `./dist` using `actions/deploy-pages@v4`.
   - `vite.config.ts` sets `base: './'` to prevent blank-screen path errors on GitHub Pages subpaths.
   - `actions/setup-node` omits `cache: 'npm'` so builds never fail when `package-lock.json` is absent.
   - Dependencies install via `npm install --legacy-peer-deps`.

## Local Development

```bash
# Install dependencies
npm install --legacy-peer-deps

# Start development server
npm run dev

# Run all unit tests
npx --no-install tsx --test src/utils/registrationLogic.test.ts src/utils/duplicateRegistration.test.ts src/utils/autoClose.test.ts src/utils/formDraft.test.ts src/utils/adminLogic.test.ts src/utils/clientGuards.test.ts src/services/firebaseRegistrationLogic.test.ts

# Type-check
npm run lint

# Lint Firestore security rules
npx eslint firestore.rules

# Build for production (outputs to dist/)
npm run build
```
