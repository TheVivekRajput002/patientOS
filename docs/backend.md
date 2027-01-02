# PatientOS — Backend Documentation

> **Purpose:** Define backend architecture, API responsibilities, business logic, database operations, AI pipelines, and integrations.
> **Audience:** Backend developers and AI coding agents.

## 1. Overview

The backend is the core processing and data-management layer of PatientOS.

It handles authentication verification, authorization, business logic, database operations, medical document processing, consultation processing, AI integrations, and patient-history intelligence.

**Core responsibilities:**
- API development and request handling.
- Authentication and authorization.
- Patient and medical record management.
- Consultation audio processing.
- Speech-to-text integration.
- AI-powered structured extraction.
- Medical document classification and OCR.
- Structured data validation.
- Medical metric normalization.
- Health metric calculations.
- Patient history retrieval.
- AI-powered question answering.
- External service integrations.

## 2. Technology Stack

| Technology | Responsibility |
|---|---|
| Python | Backend language |
| FastAPI | REST API framework |
| Pydantic | Request and AI-output validation |
| SQLAlchemy | Database ORM |
| Alembic | Database schema migrations |
| Uvicorn | ASGI server |
| Neon PostgreSQL | Primary relational database |
| PostgreSQL JSONB | Flexible structured data |
| ImageKit | Persistent report (PDF/image) storage & temporary audio staging |
| PaddleOCR | OCR and text extraction |
| LLM APIs | AI extraction and responses |
| Vision AI | Multimodal document understanding |
| LangGraph | Stateful AI workflow orchestration |
| Clerk | Authentication provider |

Use the actual repository configuration as the source of truth for installed versions and active integrations.

## 3. Backend Architecture

The backend should separate API handling, business logic, data access, and external integrations.

### Logical Layers

| Layer | Responsibility |
|---|---|
| API / Routes | HTTP endpoints, request handling |
| Schemas | Pydantic request and response models |
| Services | Business logic and processing workflows |
| Models | SQLAlchemy database models |
| Database | Connections, sessions, queries |
| Integrations | External APIs and providers |
| AI / Processing | AI extraction, OCR, STT, orchestration |
| Utilities | Shared helpers and common operations |

These are logical architectural responsibilities. Follow the actual repository structure when implementing changes.

## 4. Request Lifecycle

Standard request:

`HTTP Request → Authentication → Authorization → Validation → Service Logic → Database / External API → Response`

Responsibilities:
1. FastAPI receives the request.
2. Authenticate the requesting user.
3. Verify access to the requested resource.
4. Validate request data through Pydantic.
5. Execute relevant service logic.
6. Access the database or external integrations.
7. Construct a structured response.
8. Return the response to the frontend.

## 5. Authentication and Authorization

**Provider:** Clerk

Clerk handles user authentication and identity management.

Backend responsibilities:
- Verify authentication tokens.
- Identify the requesting user.
- Protect private endpoints.
- Enforce patient-level access permissions.
- Validate access before retrieving or modifying medical records.

**Important:** Authentication and authorization are different. A valid authenticated user must not automatically gain access to every patient record.

The backend is the authoritative security boundary.

## 6. Patient Management Module

**Purpose:** Maintain patient records, account links, multi-doctor access, and relationships with medical information.

Responsibilities:
- Allow Doctors to create, retrieve, and update patient profiles.
- Link a `Patient` profile to a Patient's Clerk user account (via email, phone, or invite code).
- Support shared longitudinal access across authorized Doctors caring for the patient.
- Associate consultations and medical reports (both doctor-uploaded and `patient-uploaded`) with patients.
- Retrieve patient information for processing workflows.
- Maintain relationships with historical measurements.

Patient data is the central reference for consultation, document, analytics, and AI assistant modules.

## 7. Consultation Processing Pipeline

**Purpose:** Convert consultation audio into structured medical records with both clinical and patient-friendly views.

### Workflow

`Authenticated Doctor + patient_id → Authorization Check → Audio Input → Temporary Audio Staging (ImageKit) → Speech-to-Text → Delete Staged Audio → LLM Extraction (Clinical + Patient-Friendly Summary) → Pydantic Validation → Draft → Doctor Review → Approval → PostgreSQL (patient_id)`

### Processing Responsibilities

| Stage | Responsibility |
|---|---|
| Audio Input | Receive recorded or uploaded audio |
| Storage | Temporarily stage audio and delete after transcription completes |
| STT (`POST /api/consultation/stt`) | Convert audio into raw transcript (rejects silent/hallucinated transcripts such as `"Thank you."` with `422` without saving a draft) so clinicians can review & fix typos/translations before extraction |
| AI Extraction (`POST /api/consultation/analyze`) | Extract structured clinical data plus a simplified patient-friendly summary from the reviewed transcript |
| Validation | Validate generated data using Pydantic |
| Draft | Prepare consultation record (`status = 'draft'`) |
| Review | Allow doctor editing and verification |
| Approval (`POST /api/consultation/{id}/approve`) | Confirm doctor approval |
| Persistence | Store approved clinical record and patient-friendly summary in database (SQLite locally; PostgreSQL planned) |

### Business Rules

- Consultation data must be associated with the correct patient.
- AI-generated information must be validated.
- Generated consultation records remain drafts until approval.
- Doctor approval is mandatory before finalization.
- Unapproved drafts must not be treated as approved medical records.

## 8. Medical Report Processing Pipeline

**Purpose:** Convert medical PDFs and images into structured medical information.

### Supported Inputs
- PDF documents.
- Medical report images.

### Workflow

`Authenticated User (Doctor or Self-Patient) + patient_id → Authorization Check → Upload → Persistent Storage (ImageKit) → Classification → PaddleOCR → Multimodal AI (Structured JSON + Patient-Friendly Summary) → Pydantic Validation → Metric Normalization → Auto-Save to PostgreSQL (patient_id) → Optional Doctor Edit/Correction`

### Processing Responsibilities

| Stage | Responsibility |
|---|---|
| Upload | Receive medical document with resolved `patient_id` and uploader source (`doctor` vs. `patient-uploaded`); reject un-scoped uploads |
| Storage | Persistently store original PDF/image in ImageKit and save its reference for viewing in Patient History |
| Classification | Identify document type |
| OCR | Extract document text using PaddleOCR |
| Vision AI | Understand document context |
| Extraction | Generate structured medical JSON plus a simplified patient-friendly summary |
| Validation | Validate extracted information |
| Normalization | Standardize medical metric names |
| Persistence | Immediately auto-save validated report data, dual summaries, and ImageKit reference in PostgreSQL |
| Post-Save Correction | Allow authorized Doctors to edit/correct extracted values later and trigger metric re-normalization / analytics updates |

### Processing Rules

- Allow uploads from authorized Doctors (for a selected `patient_id`) and authenticated Patients (to their own `patient_id`, tagged as `patient-uploaded`).
- Support the defined PDF and image input types.
- Retain original report documents persistently in ImageKit so they remain viewable in Patient History.
- Validate extracted information before auto-saving to PostgreSQL.
- Support later Doctor edits/corrections on extracted values so OCR errors can be fixed without corrupting Health Analytics.
- Associate extracted information with the correct patient.
- Generate and persist both clinical details (Doctor View) and simplified summaries (Patient View).
- Handle OCR and AI extraction failures.
- Make successfully processed information available to patient history and analytics.

Long-running document processing should expose processing status to the frontend.

## 9. Data Validation — Pydantic

Pydantic provides schema-based validation.

### Responsibilities
- Validate API request payloads.
- Define consultation data schemas.
- Validate AI-generated consultation output.
- Define medical report extraction schemas.
- Validate extracted health measurements.
- Enforce expected field types and structures.

**Rule:** LLM output is untrusted until it passes the required validation.

Invalid or incomplete output must be handled rather than silently persisted as valid medical information.

## 10. Database Layer

**Primary database:** Neon PostgreSQL.

**ORM:** SQLAlchemy.

**Migrations:** Alembic.

### Responsibilities

**SQLAlchemy:**
- Define database models.
- Manage database sessions.
- Execute queries.
- Insert, update, and retrieve records.
- Manage entity relationships.

**Alembic:**
- Maintain migration history.
- Generate schema migration scripts.
- Apply database schema changes.

**PostgreSQL:**
- Store structured medical records.
- Maintain relationships.
- Support historical queries.
- Support structured medical data.

**JSONB:**
- Store flexible structured information where appropriate.
- Support extracted medical data with variable structures.

### Logical Data Entities

| Entity | Responsibility |
|---|---|
| Users | Authenticated user accounts and roles (Doctor vs. Patient, mapped to Clerk) |
| Patients | Patient profiles (created/managed by Doctors and optionally linked to a Patient `User` account via email/phone/code) |
| Doctor–Patient Access | Authorized care-team relationships allowing multiple permitted Doctors to access a patient's longitudinal record |
| Consultations | Approved consultation records, clinical details, and simplified patient summaries |
| Medical Reports | Persisted ImageKit document references, uploader source (`doctor` vs. `patient-uploaded`), extracted clinical data, and simplified patient summaries |
| Medical Metrics | Normalized historical measurements (re-computed if a Doctor edits extracted report values) |
| Preferences | User preference information |
| Notifications | Persisted notification information, if implemented |

These are conceptual entities, not confirmed physical table names.

**Database documentation rule:** Actual table names, fields, foreign keys, relationships, indexes, and JSONB schemas must be derived from the SQLAlchemy models.

## 11. Medical Metric Normalization

**Purpose:** Standardize medical measurements extracted from different sources.

Example:

| Extracted Value | Standardized Metric |
|---|---|
| Hb | Hemoglobin |
| HGB | Hemoglobin |
| Haemoglobin | Hemoglobin |

### Responsibilities
- Map equivalent metric names.
- Maintain standardized identifiers.
- Handle units consistently where supported.
- Preserve original extracted values where required.
- Enable historical metric comparison.

Normalization must occur before metrics are grouped and compared.

## 12. Health Analytics

**Purpose:** Generate reliable historical medical metric comparisons.

### Workflow

`Retrieve Metrics → Normalize → Chronological Ordering → Backend Calculations → Trend Identification → Structured Results`

### Responsibilities
- Retrieve measurements from medical records.
- Group measurements by normalized metric.
- Organize measurements chronologically.
- Calculate numerical differences.
- Identify increasing or decreasing trends.
- Identify potentially abnormal values.
- Return structured analytics results.

### Calculation Rule

All authoritative numerical calculations must be performed by deterministic backend logic.

Example:

- Previous measurement: 12
- Latest measurement: 13
- Difference: +1

The LLM may explain the result but must not independently calculate authoritative medical values.

Abnormality evaluation must use appropriate metric-specific reference criteria where available. Do not assume one universal range for every patient or context. Attention flags highlight measurements for clinical review and must never be generated or returned as confirmed diagnoses.

## 13. AI Patient Assistant

**Purpose:** Answer natural-language questions for an authenticated user using structured records scoped strictly to a single authorized `patient_id` (never a global cross-patient chat).

### Workflow

`Authenticated User + patient_id + Question → Authorization Check → Intent Detection → Patient-Scoped Structured Retrieval → Backend Calculations → Context Construction → LLM → Grounded Response`

### Processing Stages

1. **Question Input & Scope Resolution:** Receive natural-language question along with target `patient_id` (or resolve `patient_id` directly from the authenticated patient user's identity) and verify patient-level access.
2. **Intent Detection:** Identify the information required.
3. **Data Retrieval:** Retrieve relevant approved consultations, reports, metrics, and medication information strictly for that `patient_id`.
4. **Calculation:** Perform factual numerical calculations through backend logic.
5. **Context Construction:** Build a controlled patient-scoped context (`_build_llm_context_block`) combining the patient profile, approved consultations (clinical notes, diagnoses, medications, symptoms), reports, and normalized lab metrics.
6. **LLM Processing:** Generate a grounded response using Groq (`openai/gpt-oss-20b` → `openai/gpt-oss-120b` → `qwen/qwen3.8-27b` fallback with timeout and `<think>` stripping), falling back cleanly to deterministic backend facts if unavailable.
7. **Response:** Persist user + assistant messages in `assistant_messages` and return the answer with relevant record references.

### Example Questions
- What was the previous hemoglobin level?
- Has blood sugar improved?
- What medicines are currently active?
- When was a symptom first reported?
- What changed since the last visit?
- What trends exist across reports?

### AI Safety Rules

- Use retrieved patient records as the factual source.
- Never fabricate missing information.
- Do not invent medication status.
- Do not treat unsupported assumptions as facts.
- Use backend calculations for numerical comparisons.
- Return relevant source references where possible.
- Respect user authorization during data retrieval.

## 14. AI Workflow Orchestration

The documented technology stack uses **LangGraph** alongside direct FastAPI service pipelines:

**LangGraph**
- Organize stateful, deterministic multi-step AI workflows (e.g., `Intent Detection → Patient-Scoped Retrieval → Backend Math → Grounded Response`, validation retry loops, and human-in-the-loop pause/approval stages).
- Coordinate processing stages with explicit state schemas.
- Maintain auditable, predictable workflow execution.

**LLM APIs**
- Structured extraction and dual-view summary generation.
- Medical report understanding.
- Question processing.
- Natural-language response generation.

Do not force every simple AI call into a graph if a direct FastAPI service pipeline suffices. Follow actual service implementations and existing integrations.

## 15. External Integrations

| Integration | Purpose |
|---|---|
| Clerk | Authentication and identity |
| Speech-to-Text Provider | Audio transcription |
| ImageKit | Persistent report (PDF/image) storage and temporary audio staging |
| PaddleOCR | Document text extraction |
| LLM APIs | Structured extraction, dual-view summaries, and Q&A |
| Vision AI | Multimodal document understanding |
| Translation API | Language-related functionality |
| Email Service | Email notifications |
| Push Service | Push notifications |
| SMS Service | SMS notifications |
| Meta WhatsApp Cloud API | Inbound patient Q&A, lab report OCR upload, `LINK <CODE>` binding, and free 24h service-window replies |

The exact providers, endpoints, credentials, and integration configurations must be taken from the implementation and environment configuration.

### 15.1 WhatsApp Cloud API & Click-to-Chat Module (`routers/whatsapp.py`, `services/whatsapp_service.py`)

PatientOS supports two zero-cost WhatsApp workflows without third-party BSP fees:
1. **`wa.me` Click-to-Chat Sharing (`GET /api/whatsapp/{patient_id}/share-link`):** Builds patient-scoped `https://wa.me/<digits>?text=...` links for onboarding invite codes, approved consultation summaries (`patient_summary`), and verified report summaries. Never shares unapproved consultation drafts.
2. **Meta WhatsApp Cloud API Webhook (`GET/POST /api/whatsapp/webhook`, `GET /api/whatsapp/status`, `POST /api/whatsapp/simulate`):**
   - Verifies Meta's `hub.verify_token` challenge handshake (`GET`) and optional `X-Hub-Signature-256` HMAC-SHA256 payload signature (`POST`).
   - Deduplicates Meta webhook retries via `wamid.*` message tracking.
   - Resolves incoming sender phone numbers strictly to a single `patient_id` (refusing ambiguous matches) or binds unlinked numbers via `LINK <INVITE_CODE>`.
   - Routes inbound text questions through `assistant_service.ask_patient_assistant` (`role="patient"`) and inbound lab report images/PDFs through `ocr_service` / `pypdf` + `reports._persist_report` (`uploader_role="patient-uploaded"`), replying inside Meta's free 24-hour customer-service window.

## 16. Asynchronous Processing

Audio transcription and document processing may involve long-running external API operations.

The backend should expose a clear processing lifecycle.

Logical states:
- Pending
- Processing
- Awaiting Review
- Completed
- Failed

Use consistent actual status values between backend and frontend.

### Error Handling

Handle:
- Invalid requests.
- Authentication and authorization failures.
- Missing patient records.
- Database failures.
- File upload failures.
- OCR failures.
- Speech-to-text failures.
- LLM failures.
- Invalid AI-generated JSON.
- External API timeouts.

Return structured errors without exposing stack traces, credentials, or sensitive patient data.

## 17. Security and Data Integrity

1. Verify authentication on protected endpoints.
2. Enforce patient-level authorization.
3. Validate input and extracted data.
4. Protect sensitive patient information.
5. Keep API secrets server-side.
6. Use secure external API communication.
7. Preserve medical record relationships.
8. Maintain historical measurement context.
9. Prevent unapproved consultation drafts from being finalized.
10. Avoid logging sensitive medical information unnecessarily.

## 18. Backend Development Rules

These rules apply to developers and AI coding agents:

1. Follow the existing FastAPI project conventions.
2. Keep routes, schemas, services, and database models logically separated.
3. Use Pydantic for structured request and response validation.
4. Use SQLAlchemy for database operations.
5. Use Alembic for schema migrations.
6. Reuse existing database sessions and integration clients.
7. Do not duplicate business logic across API routes.
8. Keep external service integrations isolated.
9. Validate LLM-generated structured output.
10. Never trust LLM output without validation.
11. Perform medical metric calculations in backend logic.
12. Enforce authorization before accessing patient records.
13. Preserve the doctor-approval workflow.
14. Handle long-running processing and failures.
15. Avoid unnecessary dependencies and architectural changes.
16. Inspect existing implementations before creating new modules or endpoints.

## 19. Related Documentation

| File | Responsibility |
|---|---|
| `prd.md` | Product requirements and business rules |
| `tech.md` | Technology stack and infrastructure |
| `frontend.md` | Frontend architecture and UI |
| `backend.md` | Backend implementation context |
| `structure.md` | Source-code locations and organization |

**End of Backend Documentation**