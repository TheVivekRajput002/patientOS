# PatientOS — Product Requirements Document

> **Purpose:** Define what PatientOS is, why it exists, who uses it, and what it must do.
> **Audience:** Developers, AI coding agents, product contributors.

## 1. Product Overview

**PatientOS** is an AI-powered doctor copilot and smart medical records platform that transforms fragmented medical information into structured, searchable, longitudinal patient records.

It combines:
- AI-powered doctor-patient consultation transcription.
- Structured consultation record generation.
- Medical PDF/image extraction.
- Centralized patient medical history.
- Health metric normalization and trend analysis.
- Natural-language patient history Q&A.

**Core philosophy:** PatientOS is a longitudinal patient intelligence platform, not merely an AI transcription application.

**Core pipeline:**

`Conversation → Structured Record → Medical History → Trends → Insights → Patient Intelligence`

## 2. Problem Statement

Doctors spend significant time on:
- Documenting consultations.
- Writing prescriptions.
- Reviewing previous reports.
- Comparing historical medical measurements.
- Finding relevant information across scattered records.

Medical information is often:
- Unstructured and fragmented across PDFs, images, and paper reports.
- Difficult to compare over time.
- Repetitive to document.
- Difficult for patients to understand.
- Missing historical context.

PatientOS reduces this administrative burden by organizing medical information and making it accessible through structured records and AI assistance.

## 3. Product Objectives

1. Automate consultation documentation.
2. Extract structured information from medical reports.
3. Maintain a unified longitudinal patient history.
4. Track and compare health metrics over time.
5. Provide natural-language access to patient history.
6. Present clinical information in doctor-friendly and patient-friendly formats.
7. Keep doctors in control of clinical documentation and approval.

## 4. Target Users

### 4.1 Doctors / Healthcare Professionals — Primary

Requirements:
- Manage patient records.
- Record consultations.
- Review and approve AI-generated notes.
- Upload and analyze medical reports.
- Access historical patient information.
- Track health metrics and trends.
- Identify potentially abnormal values.
- Ask questions about patient history.

### 4.2 Patients — Secondary

Requirements:
- Link their authenticated account to their patient record (via email, phone, or invite code).
- Upload their own medical reports (PDFs/images) to their personal profile (tagged as `patient-uploaded`).
- Access understandable medical information (simplified patient-friendly summaries).
- View relevant health history and original uploaded report documents.
- Understand medical metrics and reports.
- Ask questions about available medical records via their personal AI assistant.
- Use supported language preferences.

## 5. Features and Requirements

### F1. Patient Management & Linking
- Doctors create and manage individual patient profiles.
- Link patient profiles to a Patient's Clerk user account (via email, phone, or invite code).
- Allow authorized Doctors to share longitudinal access to a patient's medical record across visits.
- Associate consultations and reports with patients.
- Retrieve patient information and history.
- Maintain relationships between patient records, care-team doctors, and medical data.

### F2. AI Consultation Pipeline (Patient-Scoped)

**Input:** Doctor-patient audio recording associated with a specific `patient_id`.

**Workflow:**
1. Select target patient (`patient_id`).
2. Record or upload consultation audio.
3. Temporarily stage audio in ImageKit for processing and delete audio after transcription completes.
4. Convert audio to text using a speech-to-text provider.
5. Extract structured clinical information alongside a simplified patient-friendly summary using an LLM.
6. Validate output using Pydantic schemas.
7. Generate a consultation draft.
8. Allow doctor review and editing.
9. Save both clinical details and the simplified patient summary under the target patient's record only after doctor approval.

**Requirements:**
- Explicit target `patient_id` selection/association.
- Audio recording/submission.
- Speech-to-text transcription.
- Structured medical information extraction.
- Schema validation.
- Editable consultation draft.
- Explicit doctor approval.
- Patient-linked persistence.

### F3. Medical Report Processing (Patient-Scoped)

**Input:** Medical PDF or image bound to a specific `patient_id` (no un-scoped global uploads). Both Doctors (for a selected patient) and Patients (to their own profile, tagged as `patient-uploaded`) may upload reports.

**Workflow:**
1. Resolve target patient (`Select Patient` for doctors, or authenticated self `patient_id` for patients).
2. Upload document with `patient_id` and uploader role metadata (`doctor` vs. `patient-uploaded`).
3. Persistently store the report PDF/image in ImageKit so the original document remains viewable in Patient History.
4. Classify document.
5. Extract text using PaddleOCR.
6. Process extracted information and visual context using multimodal AI (producing structured clinical data plus a simplified patient-friendly summary).
7. Generate structured JSON.
8. Validate using Pydantic.
9. Normalize medical metric names.
10. Auto-save validated structured data, dual summaries, and ImageKit document reference in Neon PostgreSQL linked to `patient_id`.
11. Make extracted information immediately available to that patient's history and analytics, while allowing authorized Doctors to edit/correct extracted values later (which triggers metric re-normalization and analytics recalculation).

**Requirements:**
- Mandatory `patient_id` association and uploader-source tagging (`doctor` vs. `patient-uploaded`).
- Persistent original document storage in ImageKit for historical viewing.
- PDF/image upload.
- Document classification.
- OCR extraction.
- Multimodal document understanding.
- Structured JSON and dual-view summary generation.
- Data validation and immediate auto-save upon validation.
- Doctor post-save editing/correction of extracted report values.
- Metric normalization.

### F4. Longitudinal Patient History (Patient-Scoped)
- Scoped strictly to an individual `patient_id` (selected patient for doctors; own profile for patients—never an un-scoped global record list).
- Maintain consultation history for that patient.
- Maintain uploaded medical reports for that patient.
- Maintain extracted health measurements for that patient.
- Organize medical information chronologically.
- Retrieve historical information across visits.
- Provide context for consultations and AI queries.

### F5. Health Metrics and Trend Analysis (Patient-Scoped)
- Scoped strictly to an individual `patient_id`.
- Store historical measurements with dates and units.
- Normalize equivalent metric names.
- Compare historical and current values.
- Calculate changes using deterministic backend logic.
- Identify trends.
- Highlight potentially abnormal values.
- Present data through visualizations.

**Normalization example:**

`Hb / HGB / Haemoglobin → Hemoglobin`

### F6. AI Patient Assistant (User- & Patient-Scoped)

**Purpose:** Answer natural-language questions for an authenticated user using structured records scoped strictly to a single authorized `patient_id` (never an isolated global cross-patient AI chat).
- **Doctor users:** Scoped to the currently selected patient's medical history.
- **Patient users:** Scoped strictly to their own medical records.

Example questions:
- What was the previous hemoglobin level?
- Has blood sugar improved?
- What medicines are currently active?
- When was a symptom first reported?
- What changed since the last visit?
- What trends exist across multiple reports?

**Workflow:**
1. Resolve authorized `patient_id` (selected patient for doctor, or own `patient_id` for patient) and receive question.
2. Detect intent.
3. Retrieve relevant structured data strictly for that `patient_id`.
4. Perform required factual calculations in backend.
5. Construct controlled context.
6. Generate LLM response.
7. Return grounded answer with relevant references from that patient's records.

### F7. Dual Information Views

Both clinical details (for Doctors) and simplified patient-friendly summaries (for Patients) are generated and persisted in PostgreSQL at consultation approval / report extraction time rather than generated purely on-the-fly.

| Doctor View | Patient View |
|---|---|
| Clinical details | Simplified explanations |
| Medical terminology | Understandable language |
| Detailed reports | Relevant summaries |
| Historical measurements | Accessible health trends |
| Attention flags | Easy-to-understand information |

### F8. Attention Flags
- Highlight potentially abnormal values.
- Highlight relevant changes in measurements.
- Provide historical context.
- Support doctor review.

**Restriction:** Attention flags are not diagnoses. The platform must not automatically diagnose patients.

### F9. User Preferences
Documented preference categories:
- Language.
- Region.
- Location.
- Text-to-speech.

### F10. Notifications
Supported integration channels:
- Email.
- Push notifications.
- SMS.

Exact triggers and notification rules depend on implementation.

### F11. WhatsApp Integration (Click-to-Chat Share & Inbound Cloud API Assistant)
- **Doctor → Patient Sharing (`wa.me` Click-to-Chat):** Zero-cost 1-click sharing of approved consultation patient summaries, lab report summaries, and onboarding invite codes (`LINK <INVITE_CODE>`) directly to the patient's WhatsApp number. Unapproved drafts are never shareable.
- **Patient → PatientOS Inbound Bot (Meta WhatsApp Cloud API):**
  - Strictly patient-scoped: resolves sender phone number to a single `patient_id` or binds via `LINK <INVITE_CODE>`.
  - Allows patients to ask grounded natural-language health history questions and upload lab report photos/PDFs directly in WhatsApp (saved as `patient-uploaded` reports with normalized metrics), replying within Meta's free 24-hour customer-service window.

## 6. Core User Workflows

### 6.1 Consultation
`Select Patient → Record Audio → Transcribe → AI Extraction → Validate → Doctor Review → Approve → Save`

### 6.2 Medical Report
`Select / Resolve Patient → Upload (Doctor or Patient-Uploaded) → Store Document (ImageKit) → Classify → OCR → Multimodal Extraction → Validate → Normalize → Auto-Save → Optional Doctor Correction`

### 6.3 Patient History Q&A
`Select / Resolve Patient → Question → Intent Detection → Patient-Scoped Data Retrieval → Backend Calculation → Context Construction → LLM → Grounded Response`

### 6.4 Health Analytics
`Select / Resolve Patient → Retrieve Measurements → Normalize → Sort Chronologically → Calculate → Identify Trends → Visualize`

## 7. Product Differentiation

| Capability | PatientOS Approach |
|---|---|
| Patient intelligence | Longitudinal records across visits |
| Consultation | AI-generated drafts with doctor approval |
| Medical trends | Deterministic backend calculations |
| Patient Q&A | Natural-language queries over structured patient-specific records |
| Medical data | Normalized metrics |
| Safety | Attention flags, not diagnoses |
| Information presentation | Doctor and patient views |

**Key differentiator:** Conventional AI scribes primarily generate individual consultation notes. PatientOS connects conversations, reports, historical measurements, and insights into a queryable patient record.

## 8. Non-Functional Requirements

- **Security:** Authenticated and authorized access to patient records.
- **Privacy:** Secure handling of sensitive medical information.
- **Accuracy:** Validate AI-generated structured data.
- **Reliability:** Handle OCR, STT, LLM, and external API failures.
- **Performance:** Efficient patient history retrieval.
- **Scalability:** Support growing patient records and independent modules.
- **Maintainability:** Separate API, business logic, database, and integration layers.
- **Usability:** Clear processing states and doctor-review workflows.

## 9. Critical Business Rules

These rules must be preserved by all developers and AI agents:

1. AI-generated consultation records are drafts until doctor approval.
2. Never automatically finalize a consultation.
3. Never present attention flags as confirmed diagnoses.
4. Numerical medical calculations must use backend logic, not LLM arithmetic.
5. AI responses must be grounded in retrieved patient records for a single authorized `patient_id` (no un-scoped global AI chat).
6. Never fabricate missing patient information.
7. Equivalent medical metric names must be normalized before comparison.
8. Patient-level access and ownership must be enforced by the backend on all consultations, report uploads, record views, analytics, and AI queries.
9. Historical medical measurements must retain their dates, units, and context.
10. Invalid AI-generated structured data must not be treated as validated records.

## 10. Product Scope

**Core capabilities:**
- Patient management.
- Consultation recording and transcription.
- AI structured consultation extraction.
- Doctor review and approval.
- Medical document upload and processing (patient-scoped).
- OCR and multimodal extraction.
- Longitudinal patient history (patient-scoped).
- Medical metric normalization.
- Health trend analysis (patient-scoped).
- AI patient assistant (user- and patient-scoped).
- Dual information views.
- Attention flags.
- Preferences and notifications.

Future extensions must not be treated as implemented features without verification.

## 11. Success Criteria

- Structured consultation drafts can be generated and approved.
- Medical reports can be converted into validated structured information linked to the owning patient.
- Patient history connects multiple consultations and reports per patient.
- Historical health metrics can be compared per patient.
- Equivalent metric names map to standardized representations.
- Patient-history questions return grounded, patient-specific answers.
- Numerical calculations are performed deterministically.
- Unauthorized users cannot access protected patient records.

Quantitative accuracy, latency, and performance targets require testing and measurement.

## 12. Project Information

- **Project:** PatientOS
- **Team:** CureCode
- **Institution:** Jabalpur Engineering College, Jabalpur
- **GitHub:** https://github.com/TheVivekRajput002/patientOS
- **Live Demo:** https://patient-os-psi.vercel.app/

**Team Members:**
- Anshika Tiwari
- Bhavna Madankar
- Diksha Jain
- Darshan Jain
- Vivek Rajput

## 13. Documentation References

| File | Contains |
|---|---|
| `prd.md` | Product requirements and business rules |
| `tech.md` | Technology stack, integrations, deployment |
| `frontend.md` | Frontend architecture and UI |
| `backend.md` | Backend architecture and business logic |
| `structure.md` | Directory structure and module locations |

**End of PRD**
