from typing import List, Optional
from pydantic import BaseModel, Field


class PatientDetails(BaseModel):
    name: Optional[str] = Field(None, description="Patient full name if mentioned")
    age: Optional[int] = Field(None, description="Patient age in years")
    gender: Optional[str] = Field(None, description="Gender (e.g., Male, Female, Other)")
    height_cm: Optional[float] = Field(None, description="Height in centimeters")
    weight_kg: Optional[float] = Field(None, description="Weight in kilograms")


class SymptomItem(BaseModel):
    name: str = Field(..., description="Name of the symptom (e.g., Fatigue, Headache)")
    duration: Optional[str] = Field(None, description="Duration (e.g., 2 weeks, 3 days)")
    frequency: Optional[str] = Field(None, description="Frequency (e.g., Intermittent, Daily)")
    severity: Optional[str] = Field(None, description="Severity level (e.g., Mild, Moderate, Severe)")
    status: Optional[str] = Field(None, description="Status (e.g., Active, Improving, Resolved)")


class DiagnosisItem(BaseModel):
    name: str = Field(..., description="Diagnosis name (e.g., Iron Deficiency Anemia)")
    diagnosis_type: str = Field(
        default="suspected",
        description="Type of diagnosis: 'suspected', 'confirmed', or 'historical'"
    )
    notes: Optional[str] = Field(None, description="Clinical notes or rationale for diagnosis")


class MedicationItem(BaseModel):
    name: str = Field(..., description="Medication name (e.g., Ferrous Sulfate, Paracetamol)")
    dosage: Optional[str] = Field(None, description="Dosage (e.g., 200mg, 500mg)")
    frequency: Optional[str] = Field(None, description="Frequency (e.g., Twice daily, Once daily)")
    duration: Optional[str] = Field(None, description="Duration of prescription (e.g., 30 days, 1 week)")
    instructions: Optional[str] = Field(None, description="Special instructions (e.g., Take with food)")
    start_date: Optional[str] = Field(None, description="Start date or relative start time")


class FollowUp(BaseModel):
    duration: Optional[str] = Field(None, description="Recommended follow-up timeframe (e.g., 2 weeks)")
    reason: Optional[str] = Field(None, description="Reason for follow-up (e.g., Repeat CBC test)")
    instructions: Optional[str] = Field(None, description="Instructions prior to follow-up")
    suggested_date: Optional[str] = Field(None, description="Estimated follow-up date")


class CompletenessPrompt(BaseModel):
    field_name: str = Field(..., description="Name of the documentation field (e.g., symptom_duration)")
    message: str = Field(..., description="Prompt message explaining missing documentation")
    severity: str = Field(default="warning", description="Severity: 'info' or 'warning'")


class TranscribeTextRequest(BaseModel):
    transcript_text: str = Field(..., description="Raw consultation transcript text to analyze")
    patient_id: Optional[str] = Field(None, description="Optional associated Patient ID")


class ApproveConsultationRequest(BaseModel):
    patient_id: str = Field(..., description="Target patient ID for approval")
    clinical_notes: Optional[str] = Field(None, description="Doctor-edited SOAP clinical notes")
    summary: Optional[str] = Field(None, description="Doctor-edited clinical summary")
    patient_summary: Optional[str] = Field(None, description="Simplified patient-friendly summary")
    structured_data: Optional[dict] = Field(None, description="Optional doctor-edited structured payload")


class ConsultationAnalysisResponse(BaseModel):
    success: bool = Field(..., description="Status of transcription and analysis request")
    consultation_id: Optional[str] = Field(None, description="Unique consultation identifier")
    patient_id: Optional[str] = Field(None, description="Associated patient identifier")
    status: str = Field(default="draft", description="Lifecycle status: pending | processing | awaiting_review | draft | approved | failed")
    audio_filename: Optional[str] = Field(None, description="Original uploaded audio filename if applicable")
    audio_duration_seconds: Optional[float] = Field(None, description="Duration of consultation audio in seconds")
    raw_transcript: str = Field(..., description="Full text transcript of consultation")
    patient_details: PatientDetails = Field(default_factory=PatientDetails)
    chief_complaints: List[str] = Field(default_factory=list, description="Primary chief complaints reported")
    symptoms: List[SymptomItem] = Field(default_factory=list, description="Structured symptom details")
    diagnoses: List[DiagnosisItem] = Field(default_factory=list, description="Structured diagnoses")
    medications: List[MedicationItem] = Field(default_factory=list, description="Prescribed medications")
    follow_up: FollowUp = Field(default_factory=FollowUp, description="Follow-up instructions")
    clinical_notes: str = Field("", description="Comprehensive SOAP-formatted clinical notes")
    summary: str = Field("", description="Concise 2-3 sentence clinical consultation summary (Doctor View)")
    patient_summary: str = Field("", description="Simplified, understandable consultation summary (Patient View)")
    uncertainties: List[str] = Field(default_factory=list, description="Unclear or ambiguous items")
    completeness_prompts: List[CompletenessPrompt] = Field(
        default_factory=list,
        description="Documentation completeness check prompts for doctor review"
    )
    processing_time_ms: float = Field(..., description="Backend processing time in milliseconds")
