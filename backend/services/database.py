import json
import os
import sqlite3
import uuid
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

DB_PATH = Path(os.getenv("PATIENTOS_DB_PATH", Path(__file__).resolve().parent.parent / "patientos.db"))


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def get_connection() -> sqlite3.Connection:
    conn = sqlite3.connect(str(DB_PATH), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    return conn


@contextmanager
def db_session():
    conn = get_connection()
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def init_db() -> None:
    """Initialize PatientOS relational schema and seed one realistic demo patient if empty."""
    with db_session() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS users (
                id TEXT PRIMARY KEY,
                clerk_user_id TEXT UNIQUE,
                email TEXT,
                full_name TEXT,
                role TEXT NOT NULL DEFAULT 'doctor' CHECK(role IN ('doctor', 'patient')),
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS patients (
                id TEXT PRIMARY KEY,
                full_name TEXT NOT NULL,
                age INTEGER,
                gender TEXT,
                height_cm REAL,
                weight_kg REAL,
                email TEXT,
                phone TEXT,
                blood_group TEXT,
                allergies TEXT,
                invite_code TEXT UNIQUE,
                linked_user_id TEXT,
                created_by TEXT NOT NULL,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS doctor_patient_access (
                id TEXT PRIMARY KEY,
                doctor_user_id TEXT NOT NULL,
                patient_id TEXT NOT NULL,
                access_role TEXT NOT NULL DEFAULT 'primary',
                granted_at TEXT NOT NULL,
                UNIQUE(doctor_user_id, patient_id),
                FOREIGN KEY(patient_id) REFERENCES patients(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS consultations (
                id TEXT PRIMARY KEY,
                patient_id TEXT NOT NULL,
                doctor_user_id TEXT NOT NULL,
                status TEXT NOT NULL DEFAULT 'draft'
                    CHECK(status IN ('pending', 'processing', 'awaiting_review', 'draft', 'approved', 'failed')),
                audio_filename TEXT,
                audio_duration_seconds REAL,
                raw_transcript TEXT NOT NULL DEFAULT '',
                structured_json TEXT NOT NULL DEFAULT '{}',
                clinical_notes TEXT NOT NULL DEFAULT '',
                clinical_summary TEXT NOT NULL DEFAULT '',
                patient_summary TEXT NOT NULL DEFAULT '',
                approved_at TEXT,
                approved_by TEXT,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                FOREIGN KEY(patient_id) REFERENCES patients(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS medical_reports (
                id TEXT PRIMARY KEY,
                patient_id TEXT NOT NULL,
                uploaded_by TEXT NOT NULL,
                uploader_role TEXT NOT NULL DEFAULT 'doctor'
                    CHECK(uploader_role IN ('doctor', 'patient-uploaded')),
                filename TEXT NOT NULL,
                document_type TEXT NOT NULL DEFAULT 'General Medical Report',
                storage_url TEXT,
                storage_file_id TEXT,
                report_date TEXT NOT NULL,
                raw_ocr_text TEXT NOT NULL DEFAULT '',
                structured_json TEXT NOT NULL DEFAULT '{}',
                clinical_summary TEXT NOT NULL DEFAULT '',
                patient_summary TEXT NOT NULL DEFAULT '',
                status TEXT NOT NULL DEFAULT 'completed'
                    CHECK(status IN ('pending', 'processing', 'awaiting_review', 'completed', 'failed')),
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                FOREIGN KEY(patient_id) REFERENCES patients(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS medical_metrics (
                id TEXT PRIMARY KEY,
                patient_id TEXT NOT NULL,
                report_id TEXT,
                consultation_id TEXT,
                original_name TEXT NOT NULL,
                normalized_name TEXT NOT NULL,
                value REAL NOT NULL,
                unit TEXT,
                reference_low REAL,
                reference_high REAL,
                flag_status TEXT NOT NULL DEFAULT 'normal'
                    CHECK(flag_status IN ('low', 'normal', 'high', 'unknown')),
                measured_at TEXT NOT NULL,
                source_type TEXT NOT NULL DEFAULT 'report',
                corrected_by TEXT,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                FOREIGN KEY(patient_id) REFERENCES patients(id) ON DELETE CASCADE,
                FOREIGN KEY(report_id) REFERENCES medical_reports(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS assistant_messages (
                id TEXT PRIMARY KEY,
                user_id TEXT NOT NULL,
                patient_id TEXT NOT NULL,
                role TEXT NOT NULL CHECK(role IN ('user', 'assistant')),
                content TEXT NOT NULL,
                intent TEXT,
                references_json TEXT NOT NULL DEFAULT '[]',
                created_at TEXT NOT NULL,
                FOREIGN KEY(patient_id) REFERENCES patients(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS user_preferences (
                user_id TEXT PRIMARY KEY,
                language TEXT NOT NULL DEFAULT 'en',
                region TEXT NOT NULL DEFAULT 'IN',
                location TEXT DEFAULT '',
                text_to_speech INTEGER NOT NULL DEFAULT 0,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS notifications (
                id TEXT PRIMARY KEY,
                user_id TEXT NOT NULL,
                patient_id TEXT,
                channel TEXT NOT NULL DEFAULT 'in_app'
                    CHECK(channel IN ('in_app', 'email', 'push', 'sms')),
                title TEXT NOT NULL,
                message TEXT NOT NULL,
                severity TEXT NOT NULL DEFAULT 'info'
                    CHECK(severity IN ('info', 'warning', 'attention')),
                is_read INTEGER NOT NULL DEFAULT 0,
                delivery_status TEXT NOT NULL DEFAULT 'sent',
                created_at TEXT NOT NULL
            );

            CREATE INDEX IF NOT EXISTS idx_consultations_patient ON consultations(patient_id);
            CREATE INDEX IF NOT EXISTS idx_reports_patient ON medical_reports(patient_id);
            CREATE INDEX IF NOT EXISTS idx_metrics_patient_name ON medical_metrics(patient_id, normalized_name);
            CREATE INDEX IF NOT EXISTS idx_assistant_user_patient ON assistant_messages(user_id, patient_id);
            CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id);
            """
        )

        # Seed default demo data only when database is brand new
        existing = conn.execute("SELECT COUNT(*) AS cnt FROM patients").fetchone()["cnt"]
        if existing == 0:
            now = utc_now_iso()
            demo_doctor = "demo_doctor"
            demo_patient_id = "PAT-84920"

            conn.execute(
                """
                INSERT OR IGNORE INTO users (id, clerk_user_id, email, full_name, role, created_at)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (demo_doctor, demo_doctor, "dr.patientos@example.com", "Dr. Demo Clinician", "doctor", now),
            )
            conn.execute(
                """
                INSERT OR IGNORE INTO users (id, clerk_user_id, email, full_name, role, created_at)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                ("demo_patient", "demo_patient", "anita.sharma@example.com", "Mrs. Anita Sharma", "patient", now),
            )
            conn.execute(
                """
                INSERT INTO patients (
                    id, full_name, age, gender, height_cm, weight_kg, email, phone,
                    blood_group, allergies, invite_code, linked_user_id, created_by, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    demo_patient_id,
                    "Mrs. Anita Sharma",
                    45,
                    "Female",
                    162.0,
                    58.0,
                    "anita.sharma@example.com",
                    "+91-9876543210",
                    "O+",
                    "None reported",
                    "ANITA-8492",
                    "demo_patient",
                    demo_doctor,
                    now,
                    now,
                ),
            )
            conn.execute(
                """
                INSERT OR IGNORE INTO doctor_patient_access (id, doctor_user_id, patient_id, access_role, granted_at)
                VALUES (?, ?, ?, ?, ?)
                """,
                (f"dpa_{uuid.uuid4().hex[:10]}", demo_doctor, demo_patient_id, "primary", now),
            )

            # Seed two historical CBC reports so Analytics & Trends work immediately
            rep1_id = "rep_seed_001"
            rep2_id = "rep_seed_002"
            conn.execute(
                """
                INSERT INTO medical_reports (
                    id, patient_id, uploaded_by, uploader_role, filename, document_type,
                    storage_url, report_date, raw_ocr_text, structured_json,
                    clinical_summary, patient_summary, status, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    rep1_id,
                    demo_patient_id,
                    demo_doctor,
                    "doctor",
                    "CBC_Report_Nov_2026.pdf",
                    "Complete Blood Count (CBC)",
                    None,
                    "2026-11-15",
                    "Hb: 9.2 g/dL\nFBS: 108 mg/dL\nPlatelets: 245000 /uL",
                    json.dumps({
                        "metrics": [
                            {"original_name": "Hb", "normalized_name": "Hemoglobin", "value": 9.2, "unit": "g/dL"},
                            {"original_name": "FBS", "normalized_name": "Fasting Blood Sugar", "value": 108, "unit": "mg/dL"},
                            {"original_name": "Platelets", "normalized_name": "Platelet Count", "value": 245000, "unit": "/uL"},
                        ]
                    }),
                    "CBC panel from 2026-11-15: Hb 9.2 g/dL (below reference), FBS 108 mg/dL (borderline elevated), Platelets 245,000 /uL (normal).",
                    "Your November blood report shows your Hemoglobin (red blood cell protein) is lower than the usual range at 9.2 g/dL, which can cause tiredness. Your fasting blood sugar is slightly high at 108 mg/dL. Please discuss these results with your doctor.",
                    "completed",
                    "2026-11-15T09:00:00+00:00",
                    "2026-11-15T09:00:00+00:00",
                ),
            )
            conn.execute(
                """
                INSERT INTO medical_reports (
                    id, patient_id, uploaded_by, uploader_role, filename, document_type,
                    storage_url, report_date, raw_ocr_text, structured_json,
                    clinical_summary, patient_summary, status, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    rep2_id,
                    demo_patient_id,
                    "demo_patient",
                    "patient-uploaded",
                    "CBC_Followup_Dec_2026.jpg",
                    "Complete Blood Count (CBC)",
                    None,
                    "2026-12-20",
                    "Hemoglobin: 10.6 g/dL\nFasting Glucose: 96 mg/dL\nPlatelets: 260000 /uL",
                    json.dumps({
                        "metrics": [
                            {"original_name": "Hemoglobin", "normalized_name": "Hemoglobin", "value": 10.6, "unit": "g/dL"},
                            {"original_name": "Fasting Glucose", "normalized_name": "Fasting Blood Sugar", "value": 96, "unit": "mg/dL"},
                            {"original_name": "Platelets", "normalized_name": "Platelet Count", "value": 260000, "unit": "/uL"},
                        ]
                    }),
                    "Follow-up CBC (2026-12-20, patient-uploaded): Hemoglobin improved to 10.6 g/dL (+1.4 vs prior), still below female reference range. Fasting Blood Sugar normalized to 96 mg/dL.",
                    "Good progress! Your December blood test shows your Hemoglobin went up from 9.2 to 10.6 g/dL, and your fasting blood sugar returned to a normal level of 96 mg/dL. Your doctor can advise on next steps.",
                    "completed",
                    "2026-12-20T10:30:00+00:00",
                    "2026-12-20T10:30:00+00:00",
                ),
            )

            seed_metrics = [
                ("m_seed_1", rep1_id, "Hb", "Hemoglobin", 9.2, "g/dL", 12.0, 16.0, "low", "2026-11-15"),
                ("m_seed_2", rep1_id, "FBS", "Fasting Blood Sugar", 108.0, "mg/dL", 70.0, 99.0, "high", "2026-11-15"),
                ("m_seed_3", rep1_id, "Platelets", "Platelet Count", 245000.0, "/uL", 150000.0, 450000.0, "normal", "2026-11-15"),
                ("m_seed_4", rep2_id, "Hemoglobin", "Hemoglobin", 10.6, "g/dL", 12.0, 16.0, "low", "2026-12-20"),
                ("m_seed_5", rep2_id, "Fasting Glucose", "Fasting Blood Sugar", 96.0, "mg/dL", 70.0, 99.0, "normal", "2026-12-20"),
                ("m_seed_6", rep2_id, "Platelets", "Platelet Count", 260000.0, "/uL", 150000.0, 450000.0, "normal", "2026-12-20"),
            ]
            for mid, rid, orig, norm, val, unit, lo, hi, flag, mdate in seed_metrics:
                conn.execute(
                    """
                    INSERT INTO medical_metrics (
                        id, patient_id, report_id, original_name, normalized_name, value, unit,
                        reference_low, reference_high, flag_status, measured_at, source_type, created_at, updated_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'report', ?, ?)
                    """,
                    (mid, demo_patient_id, rid, orig, norm, val, unit, lo, hi, flag, mdate, now, now),
                )

            conn.execute(
                """
                INSERT INTO notifications (id, user_id, patient_id, channel, title, message, severity, is_read, delivery_status, created_at)
                VALUES (?, ?, ?, 'in_app', ?, ?, 'attention', 0, 'sent', ?)
                """,
                (
                    f"not_{uuid.uuid4().hex[:8]}",
                    demo_doctor,
                    demo_patient_id,
                    "Attention Flag: Hemoglobin Still Below Range",
                    "Mrs. Anita Sharma (PAT-84920): Hemoglobin improved from 9.2 to 10.6 g/dL, still below reference range (12.0–16.0 g/dL). For clinical review only — not a diagnosis.",
                    now,
                ),
            )
            conn.execute(
                """
                INSERT INTO user_preferences (user_id, language, region, location, text_to_speech, updated_at)
                VALUES (?, 'en', 'IN', 'Jabalpur, MP', 0, ?)
                """,
                (demo_doctor, now),
            )


def create_notification(
    user_id: str,
    title: str,
    message: str,
    patient_id: Optional[str] = None,
    severity: str = "info",
    channel: str = "in_app",
) -> Dict[str, Any]:
    notif_id = f"not_{uuid.uuid4().hex[:10]}"
    now = utc_now_iso()
    with db_session() as conn:
        conn.execute(
            """
            INSERT INTO notifications (
                id, user_id, patient_id, channel, title, message, severity, is_read, delivery_status, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, 'sent', ?)
            """,
            (notif_id, user_id, patient_id, channel, title, message, severity, now),
        )
    return {
        "id": notif_id,
        "user_id": user_id,
        "patient_id": patient_id,
        "channel": channel,
        "title": title,
        "message": message,
        "severity": severity,
        "is_read": False,
        "delivery_status": "sent",
        "created_at": now,
    }


def row_to_dict(row: Optional[sqlite3.Row]) -> Optional[Dict[str, Any]]:
    if row is None:
        return None
    return dict(row)
