# PatientOS — Technical Documentation

> **Purpose:** Document the technology stack, infrastructure, external services, deployment, configuration, and technical architecture of PatientOS.
> **Audience:** Developers, DevOps engineers, and AI coding agents.

## 1. Project Overview

PatientOS is an AI-powered healthcare platform consisting of a web frontend, Python backend, relational database, and external AI/ML services.

### High-Level Architecture

```text
                USERS
                  |
                  v
          Next.js Frontend
                  |
                  | HTTP / REST APIs
                  v
            FastAPI Backend
                  |
       +----------+-----------+
       |          |           |
       v          v           v
   PostgreSQL   AI/ML      External APIs
    (Neon)     Services
       |          |
       |      +---+---------+
       |      |             |
       |      v             v
       |     OCR          LLM / Vision
       |     STT          AI Processing
       |      |             |
       +------+-------------+
                  |
                  v
           Structured Records
```

## 2. Technology Stack

### 2.1 Frontend

| Technology | Purpose |
|---|---|
| Next.js | Web application framework |
| React | UI component architecture |
| JavaScript | Frontend programming language |
| Tailwind CSS | Styling and responsive design |
| Lucide React | Icons |
| Recharts | Medical metric visualization |
| Clerk | Authentication and user identity |

### 2.2 Backend

| Technology | Purpose |
|---|---|
| Python | Backend programming language |
| FastAPI | REST API framework |
| Pydantic | Data validation and schemas |
| SQLAlchemy | Database ORM |
| Alembic | Database migrations |
| Uvicorn | ASGI application server |

### 2.3 Database and Storage

| Technology | Purpose |
|---|---|
| Neon PostgreSQL | Primary relational database |
| PostgreSQL JSONB | Flexible structured medical data |
| ImageKit | Persistent medical report (PDF/image) storage and temporary consultation audio staging |

### 2.4 AI and Document Processing

| Technology | Purpose |
|---|---|
| PaddleOCR | Medical document OCR |
| Speech-to-Text Provider | Consultation transcription |
| LLM APIs | Structured extraction and AI responses |
| Vision AI | Multimodal document understanding |
| LangGraph | Stateful AI workflow orchestration |

### 2.5 External Services

| Service | Purpose |
|---|---|
| Clerk | Authentication |
| ImageKit | File and media handling |
| Translation API | Language translation |
| Email Provider | Email notifications |
| Push Notification Provider | Push notifications |
| SMS Provider | SMS notifications |
| Meta WhatsApp Cloud API | Free-tier inbound patient Q&A, report OCR upload, and 24h service replies (+ `wa.me` Click-to-Chat sharing) |

Specific providers and versions must be verified against the source code and environment configuration.

---

## 3. System Architecture

PatientOS uses a frontend-backend architecture with external integrations.

### Frontend Layer
- Built using Next.js and React.
- Responsible for UI, user interactions, and API communication.
- Uses Clerk for authentication.
- Displays structured information returned by the backend.

### Backend Layer
- Built using Python and FastAPI.
- Responsible for business logic, API processing, AI workflows, and database operations.
- Integrates OCR, speech-to-text, LLM, and external services.

### Data Layer
- Neon PostgreSQL stores structured application data.
- SQLAlchemy handles ORM operations.
- Alembic manages schema migrations.
- JSONB supports flexible structured medical information.

### AI Processing Layer
- PaddleOCR extracts text from medical documents.
- Speech-to-text converts consultation audio into transcripts.
- LLMs extract structured information and generate responses.
- Vision AI processes document context.
- LangGraph supports stateful, deterministic multi-step workflow orchestration where implemented.

---

## 4. AI and Processing Architecture

PatientOS contains three primary AI processing pipelines, all strictly bound to an authenticated user and an authorized `patient_id`.

### 4.1 Consultation Processing

```text
Audio Recording
      |
      v
Temporary Audio Storage
      |
      v
Speech-to-Text
      |
      v
Transcript
      |
      v
LLM Extraction
      |
      v
Pydantic Validation
      |
      v
Consultation Draft
      |
      v
Doctor Approval
      |
      v
Neon PostgreSQL
```

### 4.2 Medical Document Processing

```text
PDF / Image Upload
        |
        v
     ImageKit
        |
        v
Document Classification
        |
        v
    PaddleOCR
        |
        v
Multimodal AI Processing
        |
        v
Structured JSON
        |
        v
Pydantic Validation
        |
        v
Metric Normalization
        |
        v
Neon PostgreSQL
```

### 4.3 AI Patient Assistant

```text
Natural Language Question
          |
          v
     Intent Detection
          |
          v
Structured Data Retrieval
          |
          v
Backend Calculations
          |
          v
   Context Construction
          |
          v
        LLM
          |
          v
Grounded Response + References
```

**AI architecture rules:**
- AI-generated structured data must be validated.
- Numerical calculations must use deterministic backend logic.
- Patient-history responses must be grounded in retrieved records.
- Consultation finalization requires doctor approval.
- Missing information must never be fabricated.

---

## 5. Database Architecture

**Database:** Neon PostgreSQL  
**ORM:** SQLAlchemy  
**Migration Tool:** Alembic

### Database Responsibilities
- Store application users and patient records.
- Maintain consultation records.
- Maintain medical report information.
- Store normalized medical measurements.
- Maintain relationships between patients and medical records.
- Support historical patient queries.

### Data Storage Strategy

**Relational Data:**
Use PostgreSQL tables and relationships for structured entities and their associations.

**JSONB Data:**
Use JSONB where flexible structured medical information is appropriate, such as variable extraction results.

**File Storage:**
Use ImageKit for **persistent** storage of uploaded medical report PDFs and images (referenced by URL/ID in PostgreSQL so original documents remain viewable in Patient History), and **temporary** staging of consultation audio (deleted after transcription completes). Structured medical information and dual-view summaries remain in PostgreSQL.

Actual table definitions, relationships, constraints, and JSONB schemas are documented from the SQLAlchemy models.

---

## 6. Authentication and Security

**Authentication Provider:** Clerk

Responsibilities:
- User authentication.
- Identity management.
- Session and token management.
- Backend token verification.
- Resource authorization.

### Security Requirements
- Verify authentication on protected backend endpoints.
- Enforce patient-level authorization.
- Keep external API secrets server-side.
- Protect sensitive medical information.
- Use secure communication.
- Avoid exposing sensitive information in logs.
- Do not rely solely on frontend route protection.

Clerk handles authentication; FastAPI remains responsible for enforcing backend resource access.

---

## 7. Deployment and Infrastructure

### 7.1 Frontend Deployment

**Platform:** Vercel

Responsibilities:
- Host the Next.js application.
- Build and deploy frontend changes.
- Manage deployment environment variables.
- Provide the production web application.

**Live Application:**
https://patient-os-psi.vercel.app/

### 7.2 Backend Deployment

The backend uses FastAPI and Uvicorn.

The actual hosting provider, production URL, deployment configuration, and server resources must be verified from the deployment configuration.

### 7.3 Database Deployment

**Provider:** Neon

Responsibilities:
- Managed PostgreSQL hosting.
- Database connection management.
- Persistent structured data storage.

### 7.4 File Storage

**Provider:** ImageKit

Used for persistent medical report (PDF/image) storage and temporary consultation audio staging (deleted post-transcription).

### Infrastructure Summary

| Component | Technology / Provider |
|---|---|
| Frontend Hosting | Vercel |
| Frontend Framework | Next.js |
| Backend Framework | FastAPI |
| Backend Server | Uvicorn |
| Database Hosting | Neon |
| Database | PostgreSQL |
| ORM | SQLAlchemy |
| Database Migrations | Alembic |
| File Storage | ImageKit |
| Authentication | Clerk |

---

## 8. Environment Configuration

Sensitive configuration must be maintained through environment variables.

### Configuration Categories

| Category | Example Configuration |
|---|---|
| Frontend | Backend API base URL |
| Authentication | Clerk publishable key |
| Backend Authentication | Clerk verification configuration |
| Database | PostgreSQL connection URL |
| File Storage | ImageKit credentials |
| AI Services | LLM API credentials |
| Speech-to-Text | Provider credentials |
| Translation | Translation API credentials |
| Notifications | Email, push, and SMS credentials |
| WhatsApp Cloud API | `WHATSAPP_VERIFY_TOKEN`, `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, optional `WHATSAPP_APP_SECRET` |

### Environment Variable Rules

1. Never hardcode API keys or secrets.
2. Never commit production `.env` files.
3. Maintain separate development and production configurations.
4. Use server-side environment variables for secret credentials.
5. Validate required configuration during application startup.
6. Maintain an `.env.example` containing variable names and placeholder values only.
7. Avoid exposing private backend credentials through frontend environment variables.

Actual environment variable names should follow the existing project configuration.

---

## 9. External API Integration Strategy

External integrations should be isolated from core business logic.

| Integration | Consumed By | Purpose |
|---|---|---|
| Clerk | Frontend / Backend | Authentication |
| ImageKit | Backend | Document and media handling |
| Speech-to-Text | Backend | Audio transcription |
| PaddleOCR | Backend | OCR |
| LLM APIs | Backend | Extraction and question answering |
| Vision AI | Backend | Document understanding |
| Translation API | Backend | Translation |
| Notification Services | Backend | Email, push, SMS |
| Meta WhatsApp Cloud API | Frontend (`wa.me`) / Backend (`/api/whatsapp/webhook`) | Zero-cost doctor summary sharing & inbound patient Q&A / report OCR |

**Integration principles:**
- Keep credentials in environment variables.
- Centralize provider configuration.
- Handle external API failures.
- Use request timeouts where appropriate.
- Validate external API responses.
- Avoid coupling core business logic directly to provider-specific implementations.

---

## 10. Performance and Scalability

Technical considerations:

### Backend
- Keep API endpoints lightweight.
- Separate long-running AI operations from ordinary request handling.
- Support asynchronous processing where appropriate.
- Avoid unnecessary database queries.
- Reuse database connections and sessions correctly.

### Database
- Index frequently queried fields where justified.
- Optimize patient-history retrieval.
- Use appropriate relational constraints.
- Avoid unnecessary duplication of medical records.

### AI Processing
- Handle OCR and LLM processing failures.
- Validate generated outputs.
- Avoid unnecessary repeated API calls.
- Separate extraction, validation, and persistence stages.

### Frontend
- Optimize page rendering.
- Avoid unnecessary component re-renders.
- Load large data sets efficiently.
- Display processing feedback for long-running operations.

---

## 11. Architectural Decisions and Constraints

| Decision | Reason |
|---|---|
| Next.js + React | Component-based web application |
| FastAPI | Python-based API and AI integration |
| PostgreSQL | Structured relational medical data |
| JSONB | Flexible extraction data |
| SQLAlchemy | Database abstraction |
| Alembic | Controlled schema evolution |
| Pydantic | Structured data validation |
| Clerk | Managed authentication |
| PaddleOCR | Document text extraction |
| LLM APIs | Medical information extraction and Q&A |
| Recharts | Health metric visualization |
| Vercel | Frontend hosting |

### Important Constraints

1. PostgreSQL is the primary structured data repository.
2. AI output must not bypass validation.
3. Medical calculations must be deterministic.
4. Doctor approval is mandatory for consultation finalization.
5. Backend authorization must protect patient records.
6. External service credentials must remain private.
7. The frontend must consume backend-generated medical results.

---

## 12. Development and Maintenance Rules

For developers and AI coding agents:

1. Inspect existing dependencies before adding new ones.
2. Follow established project conventions.
3. Reuse existing API clients and integrations.
4. Avoid introducing duplicate libraries.
5. Keep frontend and backend configurations separate.
6. Use Alembic for database schema changes.
7. Never modify production database schemas without considering migrations.
8. Keep environment secrets out of source control.
9. Validate external API responses.
10. Preserve existing authentication and authorization mechanisms.
11. Do not replace an existing service or architecture without understanding its dependencies.
12. Update technical documentation when architecture or integrations change.

---

## 13. Related Documentation

| File | Responsibility |
|---|---|
| `prd.md` | Product requirements and business rules |
| `tech.md` | Technologies, integrations, infrastructure |
| `frontend.md` | Frontend architecture and UI |
| `backend.md` | Backend architecture and processing |
| `structure.md` | Directory structure and module locations |

**End of Technical Documentation**