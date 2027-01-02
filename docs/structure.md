# PatientOS — Project Structure

> **Status legend used in this file:** **[Verified]** = matches the current source code. **[Target]** = required design that the code does not yet satisfy (see §3.4 and `frontend.md` §14 for the gap list).

## 1. Overview

PatientOS uses a separated frontend (Next.js) and backend (FastAPI) architecture.

```text
patientos/
├── .agents/              # AI agent instructions and configuration
├── backend/              # FastAPI API, business logic, SQLite persistence, AI processing
├── design-references/    # 6 mobile design reference screens (HTML/PNG) the UI is modelled on
├── docs/                 # prd.md, tech.md, frontend.md, backend.md, structure.md, left_features.md
├── frontend/             # Next.js (App Router) web application
├── .gitignore
├── .python-version
├── AGENTS.md             # Repository-level rules for AI coding agents
├── index.html            # Legacy standalone prototype (not used by the Next.js app)
└── README.md
```

## 2. Root Directory [Verified]

| Path | Responsibility |
|---|---|
| `.agents/` | Agent-specific instructions and configuration. |
| `backend/` | Backend application, APIs, database operations and processing logic. |
| `design-references/` | Visual reference screens (`patientos_home_mobile`, `ai_consultation_mobile`, `patient_record_draft_mobile`, `report_upload_ocr_mobile`, `health_analytics_ai_mobile`, `preferences_mobile`). |
| `docs/` | Project documentation (`prd.md`, `tech.md`, `frontend.md`, `backend.md`, `structure.md`, `left_features.md`). |
| `frontend/` | Frontend application, UI, routing and client-side logic. |
| `.python-version` | Python version configuration. |
| `AGENTS.md` | Mandatory agent maintenance rules (including keeping `docs/` updated). |
| `index.html` | Legacy prototype; not part of the running app. |
| `README.md` | Project overview and setup documentation. |

## 3. Frontend (`frontend/`)

**Responsibility:** User interface, navigation, client-side state, API communication and presentation of patient information.

### 3.1 Actual source tree [Verified]

```text
frontend/
├── app/
│   ├── layout.js                            # Root layout, fonts, ExtensionErrorGuard, AppProvider
│   ├── globals.css                          # Design tokens + shared utility classes
│   ├── page.js                              # `/` — Account-scoped Dashboard (HomeView + PatientPickerModal)
│   ├── settings/page.js                     # `/settings` — Account-scoped Preferences & Notifications
│   └── patients/
│       ├── page.js                          # `/patients` — Account-scoped Patient Directory (PatientsView)
│       └── [patientId]/
│           ├── layout.js                    # Loads patient via API, mounts PatientWorkspaceProvider + PatientContextBar
│           ├── page.js                      # `/patients/[patientId]` — Overview & Longitudinal History
│           ├── consultation/page.js         # `/patients/[patientId]/consultation` — Voice Consultation & Draft Approval
│           ├── reports/page.js              # `/patients/[patientId]/reports` — Patient-Scoped Medical Report Upload/OCR
│           ├── analytics/page.js            # `/patients/[patientId]/analytics` — Health Analytics & Trends
│           └── assistant/page.js            # `/patients/[patientId]/assistant` — Dedicated Patient AI Assistant Chat
├── components/
│   ├── DesktopSidebar.jsx                   # Responsive left navigation rail for tablet & desktop (md+) with account, active-patient & recent patients list
│   ├── BottomNav.jsx                        # Mobile-only (md:hidden) floating nav (Account nav vs Patient-scoped nav)
│   ├── PatientContextBar.jsx                # Persistent patient-scoped header + route sub-nav tabs + Switch button
│   ├── PatientPickerModal.jsx               # Mandatory patient selector for account-level shortcuts & switching
│   ├── PatientWorkspaceProvider.jsx         # Fetches real patient by [patientId], keys draft state per patient_id
│   ├── HomeView.jsx                         # Account-wide dashboard: labelled aggregate counts + patient list
│   ├── PatientsView.jsx                     # Single patient directory: search, create patient, link invite code
│   ├── PatientHistoryView.jsx               # Longitudinal timeline, WhatsApp invite/record share, inline profile edit
│   ├── RecordingCard.jsx                    # Patient-scoped audio recording / upload / live transcript (no demo data)
│   ├── StructuredDraft.jsx                  # Unified 4-row SOAP Note card + separate Treatment Plan card (top-anchored medication composer & inline edit)
│   ├── ActionButtons.jsx                    # Approve / Discard draft + post-approval WhatsApp summary share
│   ├── OcrModule.jsx                        # Patient-scoped report upload / paste text / metric correction
│   ├── AnalyticsView.jsx                    # Patient-scoped metric trends & flags + link to /assistant
│   ├── AssistantChat.jsx                    # Single patient-scoped grounded AI chat (mounted on /assistant)
│   ├── SettingsView.jsx                     # Account-wide preferences, notifications, WhatsApp Cloud API status & bot simulator
│   └── ExtensionErrorGuard.jsx              # Suppresses browser-extension runtime errors
├── lib/
│   ├── api.js                               # `API_BASE_URL`, `apiRequest()`, dev auth headers (`X-User-Role`, `X-User-Id`)
│   ├── appContext.js                        # Account-level React context (`role`, `toastMessage`)
│   └── whatsapp.js                          # Zero-cost `wa.me` URL & patient-friendly WhatsApp summary/invite builders
├── public/
└── package.json                             # next, react, react-dom, lucide-react (Clerk / Recharts planned)
```

### 3.2 Module scope map [Verified]

Every module declares exactly one scope. **Account** modules never show or send a `patient_id`. **Patient** modules require a resolved `[patientId]` route param and display it via `PatientContextBar`.

| Module | Component(s) | Scope | Data source |
|---|---|---|---|
| Dashboard | `HomeView.jsx`, `app/page.js` | Account (Doctor: all linked patients; Patient: self) | `GET /api/patients`, `GET /api/patients/summary/dashboard` |
| Patient Directory | `PatientsView.jsx`, `app/patients/page.js` | Account (Doctor) | `GET/POST /api/patients`, `POST /api/patients/link` |
| Patient Overview / History | `PatientHistoryView.jsx`, `app/patients/[patientId]/page.js` | **Patient** | `GET /api/patients/{id}/history` |
| Consultation | `RecordingCard.jsx`, `StructuredDraft.jsx`, `ActionButtons.jsx` | **Patient** | `POST /api/consultation/stt` (audio → editable text), `POST /api/consultation/analyze` (reviewed text → draft), `POST /api/consultation/{id}/approve` |
| Medical Reports | `OcrModule.jsx`, `app/patients/[patientId]/reports/page.js` | **Patient** | `GET /api/reports/{patient_id}`, `POST /api/reports/upload\|process-text`, `PATCH /api/reports/{id}/metrics` |
| Analytics | `AnalyticsView.jsx`, `app/patients/[patientId]/analytics/page.js` | **Patient** | `GET /api/analytics/{patient_id}` |
| AI Assistant | `AssistantChat.jsx`, `app/patients/[patientId]/assistant/page.js` | **Patient** + user | `GET/POST /api/assistant/{patient_id}/history\|ask` |
| Preferences & Notifications | `SettingsView.jsx`, `app/settings/page.js` | Account | `GET/PUT /api/preferences`, `GET /api/notifications` |

### 3.3 Navigation & Scoping Model [Verified]

**Route map (URL is the single source of truth for scope):**

| Route | Scope | Content |
|---|---|---|
| `/` | Account | Dashboard only. Aggregate counts are labelled "Total across all patients". Shortcuts & `+` FAB open `PatientPickerModal` first. |
| `/patients` | Account (Doctor) | Single patient directory: search, create, link. |
| `/patients/[patientId]` | Patient | Overview + longitudinal history. |
| `/patients/[patientId]/consultation` | Patient | Record → draft → approve (Doctor-only). |
| `/patients/[patientId]/reports` | Patient | Upload / paste / correct reports. |
| `/patients/[patientId]/analytics` | Patient | Metric trends and flags. |
| `/patients/[patientId]/assistant` | Patient + user | Grounded chat for this patient only. |
| `/settings` | Account | Preferences, notifications, labelled dev role switch. |

**Enforced rules:**
1. Account nav (`Home`, `Patients`, `Settings`) renders on account routes; patient tabs (`Overview`, `Consult`, `Reports`, `Analytics`, `AI Chat`) render **only** inside `/patients/[patientId]/**`.
2. No `DEFAULT_PATIENT` and no hard-coded patient names/IDs as prop defaults.
3. `PatientContextBar` is rendered persistently on every patient-scoped screen; account screens display an **"Account-Wide · All Patients"** or **"Account-Wide"** badge.
4. `PatientWorkspaceProvider` fetches the active patient via `GET /api/patients/{id}` and shows a clean error/picker state if missing or unauthorized.
5. Per-patient draft state is keyed by `patient_id` and validated (`draft.patient_id === patientId`) before rendering; component state resets on `patientId` change.
6. No fabricated/demo clinical transcripts or fallback drafts are submitted to real patients.

## 4. Backend (`backend/`)

**Responsibility:** API endpoints, authentication and authorization, business logic, persistence, AI workflows and document processing.

### 4.1 Actual source tree [Verified]

```text
backend/
├── main.py                              # FastAPI app, CORS, router registration
├── routers/
│   ├── patients.py                      # Patients CRUD, link/share, dashboard summary, history
│   ├── consultation.py                  # transcribe, analyze, get, approve
│   ├── reports.py                       # upload, process-text, list per patient, metric correction
│   ├── analytics.py                     # per-patient metrics
│   ├── assistant.py                     # per-patient ask/history
│   ├── preferences.py
│   ├── notifications.py
│   ├── whatsapp.py                      # Meta Cloud API webhook (GET/POST), status, simulator & wa.me share links
│   └── ocr.py                           # Legacy standalone OCR endpoint (/api/ocr/extract)
├── schemas/consultation.py              # Pydantic request/response models
├── services/
│   ├── database.py                      # SQLite connection, schema, helpers (patientos.db)
│   ├── transcription_service.py         # Groq/OpenAI/Gemini/SpeechRecognition STT
│   ├── consultation_analysis_service.py # Transcript → structured draft
│   ├── report_extraction_service.py     # LLM + regex fallback extraction (numeric metrics, qualitative/titre findings & summaries)
│   ├── metric_normalizer.py             # Deterministic unit/alias normalisation + flags
│   ├── analytics_service.py             # Trends and deltas
│   ├── assistant_service.py             # Patient-scoped grounded Q&A (full patient context + Groq Llama/Qwen fallback)
│   ├── whatsapp_service.py              # Phone→patient_id resolution, LINK <CODE> binding, inbound Q&A/report OCR, Cloud API sender
│   └── ocr_service.py                   # PaddleOCR wrapper
├── utils/
│   ├── auth.py                          # Header-based dev auth (X-User-Role / X-User-Id), `ensure_patient_access`
│   └── env_loader.py
├── .env.example · requirements.txt · test_ocr.py
```

Authentication is currently the local-dev header scheme; Clerk JWT verification is a documented gap (`left_features.md` LF-1).

### 4.2 Logical responsibilities

| Module | Responsibility |
|---|---|
| API / Routes | HTTP endpoints and request handling (`routers/`). |
| Schemas | Request validation and response models (`schemas/`). |
| Services | Business logic, AI workflows, OCR, STT, analytics. |
| Database | SQLite persistence in `services/database.py` (PostgreSQL planned). |
| Utilities | Auth/authorization and environment loading (`utils/`). |

## 5. Cross-Module Data Flow

### Consultation (Patient-Scoped)

```text
Frontend (Authenticated Doctor + Target patient_id)
   ↓
Backend API (Auth + Patient-Level Authorization)
   ↓
Temporary Audio Staging → Transcription → Delete Audio
   ↓
LLM Extraction (Clinical + Patient-Friendly Summary)
   ↓
Schema Validation
   ↓
Doctor Review
   ↓
Approval
   ↓
Database (Linked to patient_id)
```

### Medical Report (Patient-Scoped)

```text
Frontend Upload (Doctor or Self-Patient + Target patient_id)
   ↓
Backend (Auth + Patient-Level Authorization)
   ↓
Persistent Document Storage (ImageKit)
   ↓
OCR / Vision Extraction (Structured JSON + Patient-Friendly Summary)
   ↓
Structured Data Validation
   ↓
Metric Normalization
   ↓
Auto-Save to Database (Linked to patient_id)
   ↓
Patient History & Analytics (With Optional Doctor Post-Save Correction)
```

### AI Assistant (User- & Patient-Scoped)

```text
User Question (Authenticated User + Target patient_id)
   ↓
Backend API (Auth + Patient-Level Authorization)
   ↓
Patient Context Retrieval (Strictly scoped to patient_id)
   ↓
Relevant Medical Records
   ↓
LLM Response Generation
   ↓
Grounded Response
   ↓
Frontend (User + Patient Chat Session)
```

## 6. Module Boundaries and Rules

- Keep UI rendering separate from business logic.
- Keep backend business logic separate from API route handlers.
- Reuse shared schemas and validation instead of duplicating them.
- Keep database operations inside the established persistence layer.
- Keep AI prompts and workflows separate from unrelated application logic.
- Normalize medical metrics before comparing historical values.
- Perform medical calculations using deterministic backend logic.
- Enforce patient-level authorization on the backend.
- Do not allow AI-generated consultations to bypass doctor approval.
- **Frontend: patient scope comes from the URL, never from a hard-coded default or a shared mutable global.**
- **Frontend: every screen is explicitly Account-scoped or Patient-scoped and shows which.**
- **Frontend: never send fabricated/sample clinical data to a real `patient_id`.**

## 7. Rules for AI Coding Agents

Before modifying the codebase:

1. Inspect the existing directory structure.
2. Read the relevant module and its dependencies.
3. Identify the existing patterns for routing, state, validation and database access.
4. Reuse existing utilities and components.
5. Avoid creating duplicate services, schemas or components (e.g. patient list/create exists twice today — consolidate, don't add a third).
6. Keep changes within the appropriate frontend or backend boundary.
7. Update this document when adding, moving or removing important modules.
8. Never assume a file, endpoint, database model or environment variable exists without checking the source.

## 8. Documentation References

| Document | Purpose |
|---|---|
| `prd.md` | Product requirements and business rules. |
| `tech.md` | Technology stack and system architecture. |
| `frontend.md` | Frontend implementation guidelines, patient-context contract and gap list. |
| `backend.md` | Backend implementation guidelines. |
| `structure.md` | Repository organization and module responsibilities. |
| `left_features.md` | Implemented vs remaining features and implementation plans. |

## 9. Maintenance

This document should reflect the actual repository, not an idealized architecture. Items marked **[Target]** are requirements not yet implemented; when code catches up, re-mark them **[Verified]**.

When the codebase changes:
- Update paths and module responsibilities.
- Remove obsolete references.
- Document newly introduced shared modules.
- Keep implementation details consistent with the source code.

**Source of truth:** The current repository implementation.
