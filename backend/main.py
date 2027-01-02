from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from utils.env_loader import load_env

load_env()

from services.database import init_db
from routers import (
    analytics,
    assistant,
    consultation,
    notifications,
    ocr,
    patients,
    preferences,
    reports,
    whatsapp,
)

init_db()

app = FastAPI(
    title="patientOS API",
    description="Backend API service for patientOS longitudinal medical records, OCR processing, analytics, AI assistant, and audio consultation AI.",
    version="2.0.0"
)

# Enable CORS for local development and web clients
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include Routers
app.include_router(patients.router)
app.include_router(consultation.router)
app.include_router(ocr.router)
app.include_router(reports.router)
app.include_router(analytics.router)
app.include_router(assistant.router)
app.include_router(preferences.router)
app.include_router(notifications.router)
app.include_router(whatsapp.router)


@app.get("/")
def read_root():
    return {
        "service": "patientOS Backend API",
        "version": "2.0.0",
        "status": "running",
        "docs": "/docs",
        "endpoints": {
            "patients": "/api/patients",
            "patient_history": "/api/patients/{patient_id}/history",
            "consultation_transcribe": "/api/consultation/transcribe",
            "consultation_analyze": "/api/consultation/analyze",
            "consultation_approve": "/api/consultation/{consultation_id}/approve",
            "ocr_extract": "/api/ocr/extract",
            "reports": "/api/reports",
            "analytics": "/api/analytics/{patient_id}",
            "assistant": "/api/assistant/{patient_id}/ask",
            "preferences": "/api/preferences",
            "notifications": "/api/notifications",
            "whatsapp_status": "/api/whatsapp/status",
            "whatsapp_webhook": "/api/whatsapp/webhook",
            "whatsapp_simulate": "/api/whatsapp/simulate",
            "whatsapp_share_link": "/api/whatsapp/{patient_id}/share-link",
        },
    }