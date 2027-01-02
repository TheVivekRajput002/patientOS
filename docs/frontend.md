# PatientOS — Frontend Documentation

> **Purpose:** Define frontend architecture, UI responsibilities, components, state management, and backend communication.
> **Audience:** Frontend developers and AI coding agents.

## 1. Overview

The frontend is the presentation and interaction layer of PatientOS.

It provides interfaces for doctors and patients to manage medical information, conduct consultations, upload reports, review AI-generated records, analyze health metrics, and interact with the AI patient assistant.

**Core responsibilities:**
- Render application pages and reusable components.
- Handle user interactions and UI state.
- Integrate authentication through Clerk.
- Communicate with backend APIs.
- Display patient records and medical history.
- Handle audio and document upload interfaces.
- Display AI-generated drafts and processing results.
- Visualize historical health metrics.
- Present grounded AI responses.
- Display errors, loading states, and processing statuses.

## 2. Technology Stack

| Technology | Responsibility |
|---|---|
| Next.js (App Router) | Application framework and routing — **installed** |
| React | Component-based UI — **installed** |
| JavaScript | Frontend programming language |
| Tailwind CSS v4 | Styling and responsive layouts — **installed** |
| Lucide React (`lucide-react`) | Icons — **installed & in use** (inline SVGs, no icon-font FOUT) |
| Inline SVG / CSS charts | Data visualization — **in use**; Recharts is **planned, not installed** (`left_features.md` LF-5) |
| Dev header auth (`X-User-Role`, `X-User-Id` via `lib/api.js`) | Identity — **in use**; Clerk is **planned, not installed** (`left_features.md` LF-1) |

`frontend/package.json` currently lists `next`, `react`, `react-dom`, and `lucide-react` (plus Tailwind/ESLint dev deps). Do not assume additional state-management or UI libraries without checking the codebase.

## 3. Architecture and Scoping

The frontend follows a component-based architecture using Next.js and React, strictly separating **account-level (global)** modules from **patient-scoped** modules. There must be no un-scoped global document uploader, global medical record view, or global AI chat.

### 3.1 Scope Hierarchy

1. **Account / Global Scope (User-Level):**
   - **Authentication** — Sign-in, sign-up, and session management.
   - **Dashboard** — Role-aware overview and quick navigation.
   - **Patient Management (Doctor view)** — Patient directory, search, creation, and selection.
   - **Notifications** — User-specific alerts and delivery statuses.
   - **User Preferences** — Language, region, location, and text-to-speech settings.

2. **Patient-Scoped Workspace (`patient_id` Required):**
   - **Consultation** — Recording, draft review, and approval for a specific patient.
   - **Medical Reports (Document Uploader)** — Uploading and extracting reports tied to a specific patient.
   - **Patient History / Records** — Chronological consultations and uploaded reports for a specific patient.
   - **Health Analytics** — Normalized metric trends and flags for a specific patient.
   - **AI Patient Assistant (AI Chat)** — Grounded Q&A strictly scoped to one patient's records and the authenticated user's session.

### 3.2 How Patient Context Is Resolved

- **Doctor / Clinician Users:** Enter patient-scoped modules through a selected patient route (e.g., `/patients/[patientId]/...`). If a dashboard "Quick Upload" or "New Consultation" shortcut is provided, the UI **must** require selecting and confirming the target patient before uploading files, recording audio, or saving records.
- **Patient Users:** Automatically scoped to their own `patient_id` resolved from their authenticated identity on the backend (Clerk once LF-1 lands; dev headers today). Patients interact only with their own records, uploads (where permitted), analytics, and personal AI assistant chat.

Keep components reusable and organize functionality by feature.

### 3.3 Patient Context Contract (mandatory)

This contract exists because users could not tell whose data they were viewing or acting on. Every screen and component must obey it.

1. **Single source of truth:** the active patient is the `[patientId]` route param, resolved through `GET /api/patients/{id}`. It is not a mutable global, not a prop default, and never hard-coded. There is **no `DEFAULT_PATIENT`**.
2. **Explicit scope on every screen.** Each screen is either:
   - **Account-wide** — shows an "All patients / Account-wide" badge; aggregate numbers (e.g. "Consults", "Awaiting review") are labelled as totals across all of the user's patients; no patient actions are enabled directly.
   - **Patient-scoped** — shows the **Patient Context Bar** (full name, `patient_id`, age/gender, role of viewer, "Switch patient").
3. **Patient actions need a patient.** "Record consultation", "Upload report" (including the `+` FAB), "Ask AI" and "Analytics" are only reachable inside `/patients/[patientId]/**`. From account screens they open a patient picker first and then navigate to the patient route.
4. **Navigation is route-based.** Tabs map to URLs (see `structure.md` §3.4) so refresh, back and shared links preserve the patient. In-memory `activeTab` switching is not allowed for patient modules.
5. **State is keyed and cleared per patient.** Drafts, upload results, chat messages, selected metric and edit buffers are keyed by `patient_id` (and `consultation_id`/`report_id`) and discarded when the patient changes. A draft whose `patient_id` differs from the route patient must never render.
6. **No fabricated clinical data.** Sample/demo transcripts or fallback drafts must be clearly labelled "Sample — not saved", must not be POSTed against a real `patient_id`, and must never be shown after an API failure as if they were real results. On failure show an error state.
7. **No hard-coded identity strings** (patient names, IDs, doctor names) in components, including `SettingsView` profile header and component prop defaults.
8. **Every request carries its scope in the URL/body** (`patient_id`), and the response's `patient_id` is checked against the route patient before updating UI.
9. **Draft vs approved** status badges are shown next to every consultation, always together with the patient name.

The actual directory structure and file locations are defined in `structure.md`.

## 4. Application Modules

### 4.1 Authentication
**Technology:** Clerk

Responsibilities:
- Login and registration interfaces.
- User session management.
- Authenticated application access.
- Protected frontend routes.

Backend authorization remains mandatory. Frontend route protection is not a security boundary.

### 4.2 Dashboard

Responsibilities:
- Present relevant patient and platform information.
- Provide navigation to major modules.
- Display relevant recent activities.
- Provide access to consultation and report workflows.
- Show relevant attention flags where implemented.

### 4.3 Patient Management (Doctor Scope)

Responsibilities:
- Patient listing, search, and profile creation by Doctors.
- Patient account linking / invitation (via email, phone, or invite code so a Patient's Clerk login binds to their longitudinal record).
- Shared longitudinal record access for authorized Doctors.
- Patient details and record navigation (`/patients/[patientId]/...`).
- Access to associated consultations, reports, analytics, and AI assistant.

### 4.4 Consultation Interface (Patient-Scoped)

**Scope:** Requires an active `patient_id` (Doctor-only recording, editing, and approval; read-only approved view for Patients).

Responsibilities:
- Confirm and display the active patient identity before recording begins.
- Start and control audio recording for the selected patient.
- Submit audio with the associated `patient_id` for processing.
- Display transcription and processing status.
- Display generated consultation drafts.
- Allow editing of extracted information.
- Submit approval actions linked to the target `patient_id`.
- Display approved consultation records.

**Critical UI rule:** Clearly distinguish draft, awaiting-review, and approved consultation states. Never present an unapproved draft as a finalized medical record.

### 4.5 Medical Reports / Document Uploader (Patient-Scoped)

**Scope:** Requires an explicit `patient_id`. Must never operate as an un-scoped global uploader without patient ownership. Supported for both **Doctors** (for a selected patient) and **Patients** (uploading to their own profile, labeled as `patient-uploaded`).

Responsibilities:
- Resolve target patient ownership before upload (inherited from `/patients/[patientId]/reports` or a mandatory patient picker for Doctors; automatically bound to self `patient_id` for Patients).
- Upload PDFs and images linked to that `patient_id` (persistently stored in ImageKit).
- Display upload progress and document-processing status.
- Display auto-saved extracted medical information alongside uploader source (`doctor` vs. `patient-uploaded`) and owning patient context.
- Allow authorized Doctors to edit/correct extracted OCR values after auto-save so misread measurements can be fixed.
- Display validation and processing errors.
- Present structured report data (clinical view for Doctors; simplified summary for Patients).

### 4.6 Patient History & Records (Patient-Scoped)

**Scope:** Requires an active `patient_id` (displays a specific patient's longitudinal record, not an un-scoped global dump of mixed records).

Responsibilities:
- Display historical approved consultations for the target patient.
- Display uploaded reports (both doctor-uploaded and `patient-uploaded`) with viewing/downloading of the original ImageKit PDF/image.
- Present medical events chronologically on the patient's timeline.
- Provide access to individual records and source documents.
- Render backend-persisted dual views (clinical details for Doctors; simplified patient-friendly summaries for Patients).

### 4.7 Health Analytics (Patient-Scoped)

**Scope:** Requires an active `patient_id`.

**Visualization library:** Recharts

Responsibilities:
- Display normalized medical metrics for the target patient.
- Visualize historical measurements.
- Show changes over time.
- Compare historical and current values.
- Display potentially abnormal values.
- Show attention flags.

**Rule:** The frontend visualizes backend-calculated values. It must not become the authoritative source of medical calculations. Attention flags highlight values for review and must never be presented as confirmed diagnoses.

### 4.8 AI Patient Assistant / Chat (User- & Patient-Scoped)

**Scope:** Strictly scoped to the authenticated user and a single `patient_id`—never a global, un-scoped AI chat.
- **For a Patient:** Personal medical assistant grounded strictly in that patient's own approved consultations, reports, and metrics.
- **For a Doctor:** Patient-contextual copilot inside `/patients/[patientId]/assistant` grounded strictly in the selected patient's medical records.
- Chat sessions and message history belong to the authenticated user + target `patient_id` context and must reset or switch cleanly when a doctor navigates between patients.

Responsibilities:
- Display which patient's medical context the chat is currently grounded in.
- Accept natural-language questions scoped to that `patient_id`.
- Display conversation messages for the current user + patient session.
- Submit questions (with `patient_id` context) to backend APIs.
- Display loading and response states.
- Render grounded answers.
- Display relevant medical record references from that patient's history.
- Handle unavailable information and errors.

The frontend must not independently retrieve unrelated medical data, mix context across patients, or generate authoritative answers.

### 4.9 User Preferences

Documented preference categories:
- Language.
- Region.
- Location.
- Text-to-speech.

### 4.10 Notifications

Supported channels:
- Email.
- Push notifications.
- SMS.

Frontend responsibilities depend on implemented notification interfaces and backend capabilities.

## 5. Component Design

Components should be reusable and grouped by feature.

Current files live flat in `frontend/components/` (see `structure.md` §3.1). Logical groups and their scope:

| Component Group | Scope | Current files | Responsibilities |
|---|---|---|---|
| Shared | Account | `DesktopSidebar.jsx`, `BottomNav.jsx`, `ExtensionErrorGuard.jsx`, `lib/appContext.js` | Root state, responsive navigation (`DesktopSidebar` on `md+`, `BottomNav` on `< md`), error guard |
| Patient Context Bar | Patient | `PatientContextBar.jsx`, `PatientWorkspaceProvider.jsx` | Fetches active patient by `[patientId]`, renders persistent name/`patient_id`/age/gender/scope badge, sub-nav tabs & Switch control |
| Patient Picker | Account → Patient | `PatientPickerModal.jsx` | Choose & confirm target patient before consultation/upload shortcuts or switching |
| Dashboard / Patients | Account | `HomeView.jsx`, `PatientsView.jsx` | Labelled account-wide dashboard (`HomeView`) and single patient directory/create/link (`PatientsView`) |
| Patient History | Patient | `PatientHistoryView.jsx` | History timeline, Clinical/Patient view |
| Consultation | Patient | `RecordingCard.jsx`, `StructuredDraft.jsx`, `ActionButtons.jsx` | Audio recorder, transcript viewer, draft editor, approval controls |
| Medical Reports | Patient | `OcrModule.jsx` | File uploader, progress, extraction viewer, metric display |
| Analytics | Patient | `AnalyticsView.jsx` | Metric cards, trend charts, comparison, attention flags + link to `/assistant` |
| AI Assistant | Patient + user | `AssistantChat.jsx` | Single grounded chat interface on `/patients/[patientId]/assistant` with formatted Markdown rendering (`**bold**`, `*italic*`, nested bullets, headings) |
| Preferences / Notifications | Account | `SettingsView.jsx` | Language, region, channels, alerts, labelled dev role switch |
| Authentication | Account | — (Clerk planned, LF-1; dev role switch in `SettingsView.jsx`) | Login, registration, session-related UI |

Prefer shared components when the same UI behavior is required in multiple modules.

## 6. State Management

Manage state according to feature responsibilities.

| State Category | Example Data |
|---|---|
| Authentication | User identity, role (doctor vs. patient), session |
| Patient Context | Active `patient_id`, patient profile details |
| Consultation | Active `patient_id`, recording status, transcript, draft, approval status |
| Medical Reports | Target `patient_id`, selected file, upload status, processing result |
| Analytics | Active `patient_id`, selected metric, historical values |
| AI Assistant | Active `patient_id`, user-scoped session messages, current question, response status |
| Preferences | Language and supported settings |

Use the state-management approach already established in the repository (React `useState`/`useEffect`; no external store). Do not introduce another library without a requirement.

**Ownership rules (Verified):**
- The active patient comes from the route (`[patientId]`) and is resolved via `GET /api/patients/{id}` in `PatientWorkspaceProvider.jsx`; components do not keep their own copy or hard-coded defaults.
- Account state (dev role, app toasts) lives in `lib/appContext.js` (`AppProvider` in `app/layout.js`).
- Patient-scoped state (draft, approval status, report upload result, chat, selected metric) lives inside the patient workspace, is keyed by `patient_id`, and resets on patient change.

**State principles:**
- Keep state close to the components that use it.
- Share state only when multiple components need it.
- Avoid unnecessary duplication of server data.
- Handle loading, empty, success, and error states.
- Keep backend data authoritative.

## 7. Backend Communication

The frontend communicates with backend APIs for all authoritative data operations.

| Module | Scope | Backend Operations |
|---|---|---|
| Authentication | Account | Identity verification, role resolution, and protected access |
| Patient Management | Account (Doctor) | List, create, retrieve, and manage patient profiles |
| Consultation | `patient_id` | Submit audio, retrieve drafts, approve records for target patient |
| Medical Reports | `patient_id` | Upload documents with `patient_id`, retrieve processing results |
| Patient History | `patient_id` | Retrieve chronological consultations and reports for target patient |
| Analytics | `patient_id` | Retrieve normalized metrics and calculated trends for target patient |
| AI Assistant | User + `patient_id` | Submit patient-scoped questions and retrieve grounded responses |
| Notifications | Account | Retrieve user notification information |
| Preferences | Account | Retrieve and update user preferences |
| WhatsApp Cloud API & Share | Account / `patient_id` | Build `wa.me` share links (`lib/whatsapp.js`), check `/api/whatsapp/status`, and test inbound bot via `POST /api/whatsapp/simulate` |

### Standard Request Lifecycle

`User Action → Input Validation → API Request → Backend Processing → API Response → UI Update`

### Asynchronous Processing

Audio transcription and medical document extraction may take time.

Support appropriate processing states:

- Pending
- Uploading
- Processing
- Awaiting Review
- Completed
- Failed

Use actual backend status values rather than independently inventing status identifiers.

## 8. UI/UX Principles

1. **Clarity:** Present medical information in a structured hierarchy.
2. **Simplicity:** Avoid unnecessary interface complexity.
3. **Consistency:** Reuse components and visual patterns.
4. **Responsiveness:** Support intended screen sizes.
5. **Feedback:** Show clear processing and upload states.
6. **Safety:** Clearly identify AI-generated drafts.
7. **Accessibility:** Use understandable labels and appropriate interaction feedback.
8. **Dual Presentation:** Support clinical and simplified information views.

## 9. Error Handling

Handle and display:
- Invalid inputs.
- Authentication failures.
- Unauthorized access.
- Failed uploads.
- Processing errors.
- Backend API failures.
- Missing patient information.
- Unavailable AI responses.

Avoid exposing internal exceptions, API secrets, or sensitive patient information in error messages.

## 10. Security Boundaries

- Use Clerk for frontend authentication.
- Protect authenticated routes.
- Do not expose secret API keys in client-side code.
- Do not trust frontend authorization checks.
- Do not store sensitive credentials insecurely.
- Do not expose patient information unnecessarily.
- Let the backend enforce patient-level access.
- Use backend-generated results for clinical data and calculations.

## 11. Frontend Development Rules

AI coding agents and developers must follow these rules:

1. Follow the existing Next.js and React conventions.
2. Use JavaScript unless the repository establishes another language convention.
3. Use Tailwind CSS for styling consistently with the existing UI.
4. Prefer reusable components over duplicated implementations.
5. Keep feature-specific UI grouped logically.
6. Reuse existing API utilities and authentication patterns.
7. Never bypass backend authorization.
8. Never implement authoritative medical calculations in UI code.
9. Never treat an AI draft as an approved record.
10. Handle loading, error, and empty states.
11. Avoid adding unnecessary dependencies.
12. Check existing components before creating replacements.

## 12. Related Documentation

| File | Responsibility |
|---|---|
| `prd.md` | Product requirements and business rules |
| `tech.md` | Technology stack and infrastructure |
| `frontend.md` | Frontend implementation context |
| `backend.md` | Backend implementation context |
| `structure.md` | Source-code locations and organization |

**End of Frontend Documentation**

---

## 13. Design System Implementation (`design-references/`)

The frontend UI implements all 6 mobile reference screens from `design-references/`:
- **Color Tokens (`app/globals.css`)**: `#F5F6FA` background, `#FFFFFF` rounded-3xl elevated cards, `#191B23` ink anchor (floating bottom nav, active buttons, dark session hero card, user chat bubbles), `#2563EB` / `#004AC6` primary blue, `#F3F3FE` / `#EDEDF9` soft tint surfaces, and semantic status pills (`#E6F7EE`/`#0E5A36` Approved/Normalized, `#FEF6D8`/`#6E4B00` Review Flag, `#E8F1FF`/`#003EA8` AI Draft/Recording, `#FFDAD6`/`#93000A` Value Flagged).
- **Responsive App Shell (`globals.css`, `DesktopSidebar.jsx`, `BottomNav.jsx`)**: Mobile (`< 768px`) uses the single-column stack with the floating dark `#191B23` pill `BottomNav` (`md:hidden`). Tablet & Desktop (`md+` / `lg+`) replace the rigid `440px` phone lock with a full-viewport `.app-shell` featuring a sticky left `DesktopSidebar` (brand, Workspace links, Active Patient card + patient sub-links, and **Recent Patients** quick-switch list), a centered `max-w-6xl` workspace container, multi-column patient card grids (`1 → 2 → 3` columns), and 12-column split views on Consultation (Recorder/Transcript sticky left + SOAP/Treatment Plan right), Reports (Upload left + Extracted Report right), Overview (Draft Note left + History right), Analytics, and Settings.
- **6 Screens Mapped**:
  1. `patientos_home_mobile` → `HomeView.jsx` (greeting header, search pill, filter chips, `All Records` proportional composition bar card + `Needs Review` pending drafts/flags card, responsive patient cards grid).
  2. `ai_consultation_mobile` → `RecordingCard.jsx` (slim single-row dark recorder bar with mic/timer/audio upload + editable Transcript review textarea with clean live-caption→Whisper replacement) + `StructuredDraft.jsx` (unified **SOAP Note** card with 4 clearly separated structured rows — `S · SUBJECTIVE — SYMPTOMS` [complaints + individual symptom duration/severity], `O · OBJECTIVE — PATIENT DETAILS` [name, age, gender, height, weight grid], `A · ASSESSMENT — DIAGNOSES` [diagnoses with confirmed/provisional badge + notes], `P · PLAN SUMMARY — CLINICAL NOTES` — each independently editable inline, plus a separate **Treatment Plan** card with a top-anchored `+ Add Medication` composer, per-item inline edit/delete, and inline Follow-up editor).
  3. `patient_record_draft_mobile` → `PatientHistoryView.jsx` (Doctor clinical view: full **Patient Information** card with demographics, vitals, blood group, allergies, contact, invite/link status, 1-click WhatsApp Invite share & inline `PATCH /api/patients/{id}` editor, AI Draft card, and chronological History timeline cards with post-approval `wa.me` WhatsApp summary share; Doctor and Patient interfaces are separated at entry).
  4. `report_upload_ocr_mobile` → `OcrModule.jsx` (dashed upload card, `Choose File` pill, clinical summary, qualitative/titre findings with status badges, normalized numeric metric cards with inline edit, and collapsible Raw OCR Text viewer).
  5. `health_analytics_ai_mobile` → `AnalyticsView.jsx` (metric filter pills, SVG trend line chart with amber flagged dot, embedded Patient AI Assistant card with citation chips).
  6. `preferences_mobile` → `SettingsView.jsx` (profile header, Language & Region card, blue toggle switches for TTS/Push/Email/SMS, Meta WhatsApp Cloud API live status & interactive Inbound Patient WhatsApp Bot simulator, recent alerts).

---

## 14. Known Gaps vs This Specification

> Gaps G1–G11, G13, and G14 from the 2026-12-30 audit have been resolved in code (route-based patient scoping under `/patients/[patientId]/**`, `PatientContextBar`, `PatientPickerModal`, `PatientWorkspaceProvider`, removal of `DEFAULT_PATIENT` and fabricated demo clinical data, consolidation of `PatientsView` & `AssistantChat`, and backend silence-hallucination filtering).

| # | Remaining Gap | Where | Effect on user | Required fix |
|---|---|---|---|---|
| G12 | Doctor and Patient interfaces are separated at entry (currently building the Doctor workspace; in-page role swap & Clinical/Patient view toggle removed). Local dev still uses `X-User-Role: doctor` header until Clerk JWT auth lands | `lib/api.js`, `lib/appContext.js` | Not a real production identity boundary | Add Clerk JWT auth (`left_features.md` LF-1) and build the separate Patient Portal entry interface |
