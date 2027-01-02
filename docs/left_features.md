# PatientOS — Left Features & Implementation Plan

> **Purpose:** Track features from `docs/prd.md`, `docs/tech.md`, `docs/backend.md`, and `docs/frontend.md` that have been implemented vs. those still remaining (primarily requiring external cloud credentials, production infrastructure, or phase-2 libraries), along with a concrete implementation plan for each.

---

## 1. Summary of Newly Implemented Core Features (Local Full-Stack)

The following PRD capabilities are now implemented in the repository with a local SQLite relational persistence layer (`backend/services/database.py`) matching the documented PostgreSQL entity model:

| Feature | Status | Key Files Implemented |
|---|---|---|
| **F1. Patient Management & Linking** | Implemented (Core) | `backend/routers/patients.py`, `backend/utils/auth.py`, `frontend/components/PatientsView.jsx`, `frontend/app/patients/page.js`, `frontend/app/patients/[patientId]/page.js` |
| **F2. AI Consultation Pipeline (Patient-Scoped)** | Implemented (Core) | `backend/routers/consultation.py` (`POST /api/consultation/stt` transcript-only, `POST /api/consultation/analyze` draft save, `POST /api/consultation/{id}/approve`), `backend/services/transcription_service.py` (silence-hallucination guard), `backend/services/consultation_analysis_service.py`, `frontend/components/RecordingCard.jsx` (slim recorder + editable transcript review), `frontend/components/StructuredDraft.jsx` |
| **F3. Medical Report Processing (Patient-Scoped)** | Implemented (Core) | `backend/routers/reports.py` (`/upload`, `/process-text`, `PATCH /{id}/metrics` doctor correction), `backend/services/report_extraction_service.py`, `frontend/components/OcrModule.jsx` |
| **F4. Longitudinal Patient History** | Implemented (Core) | `GET /api/patients/{patient_id}/history` in `backend/routers/patients.py`, `frontend/components/PatientHistoryView.jsx` |
| **F5. Health Metrics & Trend Analysis** | Implemented (Core) | `backend/services/metric_normalizer.py`, `backend/services/analytics_service.py`, `backend/routers/analytics.py`, `frontend/components/AnalyticsView.jsx` |
| **F6. AI Patient Assistant (User- & Patient-Scoped)** | Implemented (Core) | `backend/services/assistant_service.py` (full patient context + Groq Llama/Qwen fallback), `backend/routers/assistant.py`, `frontend/components/AssistantChat.jsx` (mounted on `/patients/[patientId]/assistant`) |
| **F7. Dual Information Views** | Backend Persisted / Doctor UI Active | Backend persists `clinical_notes`/`clinical_summary` + `patient_summary` across consultations & reports; Doctor and Patient interfaces are separated at entry (currently building Doctor workspace; separate Patient Portal planned with LF-1) |
| **F8. Attention Flags** | Implemented (Core) | Deterministic range & delta evaluation in `metric_normalizer.py` and `analytics_service.py` with explicit non-diagnostic disclaimers |
| **F9. User Preferences** | Implemented (Core) | `backend/routers/preferences.py`, `frontend/components/SettingsView.jsx` |
| **F10. Notifications** | Implemented (In-App Core) | `backend/routers/notifications.py`, `create_notification()` triggers on consultation approval & flagged reports, `frontend/components/SettingsView.jsx` |
| **F11. WhatsApp Share & Cloud API Bot** | Implemented (Core + Simulator) | `backend/routers/whatsapp.py` (`/webhook`, `/status`, `/simulate`, `/{patient_id}/share-link`), `backend/services/whatsapp_service.py`, `frontend/lib/whatsapp.js`, `ActionButtons.jsx`, `PatientHistoryView.jsx`, `SettingsView.jsx` |

---

## 2. Left Features (Not Yet Implemented / Production Gaps)

| ID | Feature / Gap | Reason Left | Priority |
|---|---|---|---|
| **LF-1** | **Clerk Authentication & JWT Verification** | Requires Clerk project keys (`NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`, `CLERK_JWKS_URL`) | P0 (Critical for Production) |
| **LF-2** | **Neon PostgreSQL + SQLAlchemy + Alembic Migrations** | Requires live `DATABASE_URL` and Postgres driver installation (`sqlalchemy`, `alembic`, `psycopg2-binary`) | P0 (Critical for Production) |
| **LF-3** | **ImageKit Persistent Report Storage & Temp Audio Staging** | Requires ImageKit API keys (`IMAGEKIT_PUBLIC_KEY`, `IMAGEKIT_PRIVATE_KEY`, `IMAGEKIT_URL_ENDPOINT`) | P0 |
| **LF-4** | **Multi-Page PDF OCR & Multimodal Vision AI** | Requires `pdf2image`/`pypdfium2` + Poppler for PDF rendering and Vision API key (Gemini/GPT-4o) | P1 |
| **LF-5** | **Recharts Interactive Trend Visualizations** | `recharts` is not installed yet (`npm install recharts`); current UI uses lightweight CSS bar sparklines | P1 |
| **LF-6** | **External Notification Channels (Email, Push, SMS)** | Requires Resend/SendGrid, Firebase Cloud Messaging / Web Push, and Twilio credentials | P2 |
| **LF-7** | **Translation API & Browser/Cloud Text-to-Speech (TTS)** | Requires Translation API key and client-side Web Speech API / cloud TTS wiring | P2 |
| **LF-8** | **LangGraph / CrewAI Multi-Step AI Orchestration** | Optional orchestration layer from `docs/tech.md`; current pipelines use direct service modules | P3 |
| **LF-9** | **Async Background Job Queue & Processing Status Polling** | Long-running OCR/STT tasks currently execute synchronously inside HTTP request handlers | P2 |
| **LF-10** | **Production Security Hardening & CORS Restriction** | Current CORS allows `*`; rate limiting, audit logging, and strict CSP/HTTPS headers needed for deployment | P1 |

---

## 3. Detailed Implementation Plan for Left Features

### LF-1: Clerk Authentication & Backend JWT Verification (P0)
**Goal:** Replace the local-dev `X-User-Id` / `X-User-Role` headers with verified Clerk sessions and JWT tokens.

1. **Dependencies:**
   - Frontend: `npm install @clerk/nextjs`
   - Backend: `pip install pyjwt[crypto] httpx`
2. **Environment Variables:**
   - Frontend (`.env.local`): `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`
   - Backend (`.env`): `CLERK_JWKS_URL`, `CLERK_ISSUER`, `CLERK_WEBHOOK_SECRET`
3. **Implementation Steps:**
   - Wrap `frontend/app/layout.js` in `<ClerkProvider>`.
   - Add `frontend/middleware.js` using `clerkMiddleware()` to protect `/patients/**` and workspace routes while leaving sign-in/sign-up public.
   - Add Clerk `<SignIn />` / `<SignUp />` pages under `frontend/app/sign-in/[[...sign-in]]/page.js` and `frontend/app/sign-up/[[...sign-up]]/page.js`.
   - Update `frontend/lib/api.js` to attach `Authorization: Bearer <clerk_session_token>` from `useAuth().getToken()`.
   - Update `backend/utils/auth.py` to fetch and cache Clerk JWKS public keys, verify `Authorization: Bearer <token>` signature/issuer/expiry, resolve `clerk_user_id` from the `sub` claim, and look up the user's `role` (`doctor` | `patient`) in the `users` table (never trusting client-supplied role headers).
   - Add `POST /api/webhooks/clerk` verified with Svix/webhook secret to sync `user.created` and `user.updated` into `users`.
4. **Verification:** Confirm unauthenticated requests return `401`, and a patient JWT attempting to read another patient's `patient_id` returns `403`.

---

### LF-2: Neon PostgreSQL + SQLAlchemy + Alembic Migrations (P0)
**Goal:** Migrate from local SQLite (`patientos.db`) to managed Neon PostgreSQL with versioned Alembic migrations and JSONB columns.

1. **Dependencies:** `pip install sqlalchemy>=2.0 alembic psycopg2-binary`
2. **Environment Variables:** `DATABASE_URL=postgresql+psycopg2://...` (with `?sslmode=require` for Neon).
3. **Implementation Steps:**
   - Create `backend/db/base.py` (SQLAlchemy `DeclarativeBase`, engine with `pool_pre_ping=True`, `SessionLocal`).
   - Create `backend/models/` with ORM classes mirroring the tables in `backend/services/database.py`:
     - `User`, `Patient`, `DoctorPatientAccess`, `Consultation`, `MedicalReport`, `MedicalMetric`, `AssistantMessage`, `UserPreference`, `Notification`.
   - Use PostgreSQL `JSONB` for `structured_json` and `references_json`.
   - Run `alembic init alembic`, configure `alembic/env.py` to import `Base.metadata`, and generate initial migration `alembic revision --autogenerate -m "initial_patientos_schema"`.
   - Refactor routers/services to accept `db: Session = Depends(get_db)` instead of opening direct SQLite connections.
4. **Verification:** Run `alembic upgrade head` against a fresh Neon branch and confirm all CRUD, approval, report correction, and analytics endpoints work identically.

---

### LF-3: ImageKit Persistent Report Storage & Temp Audio Staging (P0)
**Goal:** Store original medical report PDFs/images persistently so they remain viewable in Patient History, and stage consultation audio temporarily (deleting it after transcription finishes).

1. **Dependencies:** `pip install imagekitio`
2. **Environment Variables:** `IMAGEKIT_PUBLIC_KEY`, `IMAGEKIT_PRIVATE_KEY`, `IMAGEKIT_URL_ENDPOINT`.
3. **Implementation Steps:**
   - Create `backend/services/storage_service.py` exposing:
     - `upload_report_file(file_bytes, filename, patient_id) -> {url, file_id}` (folder `/reports/{patient_id}/`).
     - `stage_temp_audio(file_bytes, filename) -> {url, file_id}` (folder `/temp-audio/`).
     - `delete_file(file_id) -> bool`.
   - In `backend/routers/reports.py` (`POST /api/reports/upload`): upload original document to ImageKit and persist `storage_url` + `storage_file_id` in `medical_reports`.
   - In `backend/routers/consultation.py` (`POST /api/consultation/transcribe`): wrap audio staging in a `try ... finally` block so `delete_file(file_id)` always executes once transcription succeeds or fails.
   - In `frontend/components/PatientHistoryView.jsx`: render a "View Original Report" link/modal when `item.storage_url` is present.
4. **Verification:** Upload a report and confirm `storage_url` opens in the browser; upload audio and verify the staged file is removed from ImageKit immediately after transcription.

---

### LF-4: Multi-Page PDF OCR & Multimodal Vision AI (P1)
**Goal:** Support multi-page PDF lab reports and improve extraction accuracy on handwritten/complex layouts using Vision AI alongside PaddleOCR.

1. **Dependencies:** `pip install pypdfium2` (no external Poppler needed) or `pdf2image` + Poppler; `google-generativeai` or `openai`.
2. **Implementation Steps:**
   - Add a `pdf_to_images(pdf_bytes)` helper in `backend/services/ocr_service.py` to render each PDF page to RGB PNG bytes and run PaddleOCR per page.
   - Enhance `backend/services/report_extraction_service.py` with a multimodal Vision AI fallback/enrichment step (sending page image + OCR text to Gemini/GPT-4o) returning strict JSON validated against a Pydantic `MedicalReportExtraction` schema before normalization.
   - Reject invalid LLM outputs rather than silently persisting malformed values.
3. **Verification:** Upload a 2-page PDF CBC/Lipid report and verify all pages' metrics are normalized and stored.

---

### LF-5: Recharts Interactive Trend Visualizations (P1)
**Goal:** Replace the lightweight CSS bar sparklines in `AnalyticsView.jsx` with interactive Recharts line/area charts featuring reference range bands (`ReferenceArea`).

1. **Dependencies:** `cd frontend && npm install recharts lucide-react`
2. **Implementation Steps:**
   - Update `frontend/components/AnalyticsView.jsx` to render `<ResponsiveContainer>`, `<LineChart>`, `<ReferenceArea y1={refLow} y2={refHigh} />`, `<Tooltip />`, and `<Line />`.
   - Keep all numerical deltas and flag statuses computed exclusively by the backend (`GET /api/analytics/{patient_id}`).
3. **Verification:** Verify hover tooltips, reference band shading, and responsive mobile container fit (`max-w-[440px]`).

---

### LF-6: External Notification Channels — Email, Push, SMS (P2)
**Goal:** Extend the existing in-app `notifications` table and `create_notification()` helper to dispatch Email, Web Push, and SMS alerts.

1. **Dependencies / Providers:**
   - Email: `resend` or `sendgrid` (`RESEND_API_KEY`)
   - Push: `pywebpush` or `firebase-admin` (`VAPID_PRIVATE_KEY` / `FIREBASE_CREDENTIALS_JSON`)
   - SMS: `twilio` (`TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER`)
2. **Implementation Steps:**
   - Create `backend/services/notification_dispatcher.py` with channel adapters isolated from business logic.
   - Add user channel preference columns (`notify_email`, `notify_push`, `notify_sms`) via Alembic migration.
   - Dispatch asynchronously (FastAPI `BackgroundTasks` or queue worker) when consultations are approved or attention flags trigger, updating `delivery_status` (`pending` → `sent` | `failed`).
3. **Verification:** Trigger a flagged lab report and verify delivery records and graceful failure handling when a provider key is missing.

---

### LF-7: Translation API & Text-to-Speech (TTS) (P2)
**Goal:** Honor the persisted `language` and `text_to_speech` preferences in `PatientHistoryView` and `AssistantChat`.

1. **Implementation Steps:**
   - Wire browser `window.speechSynthesis` in `frontend/components/PatientHistoryView.jsx` and `frontend/components/AssistantChat.jsx` when `prefs.text_to_speech` is enabled ("Listen" button on Patient View summaries and AI answers).
   - Add `backend/services/translation_service.py` (using Gemini/Google Translate/DeepL) to translate `patient_summary` when a user requests a non-English language, caching translations in DB or JSONB.
4. **Verification:** Switch language to `hi` in Settings and confirm Patient View summary translates cleanly and plays via TTS.

---

### LF-8: LangGraph / CrewAI Multi-Step AI Orchestration (P3)
**Goal:** Optionally formalize consultation and report AI pipelines as stateful graphs with retries and explicit human-in-the-loop checkpoints.

1. **Dependencies:** `pip install langgraph` (and optionally `crewai`).
2. **Implementation Steps:**
   - Wrap consultation flow (`transcribe → extract → validate → human_review_interrupt → persist_approved`) in a LangGraph `StateGraph`.
   - Wrap medical report flow (`store → classify → ocr → vision_extract → validate → normalize → save`) with retry edges for transient LLM/OCR failures.
3. **Verification:** Confirm pipeline state transitions and failed-node recovery produce structured error responses.

---

### LF-9: Async Background Job Queue & Processing Status Polling (P2)
**Goal:** Offload slow STT/OCR/Vision calls from synchronous HTTP request threads.

1. **Implementation Steps:**
   - Return `202 Accepted` with `{job_id, status: "pending"}` on heavy uploads.
   - Use FastAPI `BackgroundTasks` (MVP) or Celery/Redis/Cloud Tasks (production) to transition status: `pending → processing → awaiting_review | completed | failed`.
   - Add `GET /api/jobs/{job_id}` and update `RecordingCard.jsx` / `OcrModule.jsx` to poll status cleanly.
2. **Verification:** Upload large audio/PDF files and confirm UI shows live processing stages without HTTP timeouts.

---

### LF-10: Production Security Hardening (P1)
**Goal:** Lock down the API and frontend for real patient data.

1. **Implementation Steps:**
   - Restrict `CORSMiddleware` `allow_origins` in `backend/main.py` to an explicit `ALLOWED_ORIGINS` env var (e.g., `https://patient-os-psi.vercel.app`).
   - Add startup env validation so production refuses to boot if Clerk/DB secrets are missing.
   - Ensure sensitive transcripts, PII, and API keys are never logged.
   - Add rate limiting (e.g., `slowapi`) on auth, AI, OCR, and upload routes.
   - Add an audit log table tracking record reads, edits, report corrections, and consultation approvals.
2. **Verification:** Run security checklist and confirm disallowed origins, missing tokens, and oversized uploads are rejected cleanly.
