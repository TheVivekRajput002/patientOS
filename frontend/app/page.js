'use client';

import { useState } from 'react';
import { apiRequest } from '@/lib/api';
import Header from '../components/Header';
import HomeView from '../components/HomeView';
import RecordingCard from '../components/RecordingCard';
import StructuredDraft from '../components/StructuredDraft';
import ActionButtons from '../components/ActionButtons';
import BottomNav from '../components/BottomNav';
import OcrModule from '../components/OcrModule';
import PatientHistoryView from '../components/PatientHistoryView';
import AnalyticsView from '../components/AnalyticsView';
import SettingsView from '../components/SettingsView';

const DEFAULT_PATIENT = {
  id: 'PAT-84920',
  full_name: 'Mrs. Anita Sharma',
};

export default function Home({ initialPatient = DEFAULT_PATIENT, initialTab = 'home' }) {
  const [role, setRole] = useState('doctor');
  const [activePatient, setActivePatient] = useState(initialPatient);
  const [activeTab, setActiveTab] = useState(initialTab); // 'home' | 'history' | 'copilot' | 'ocr' | 'analytics' | 'settings'
  const [loading, setLoading] = useState(false);
  const [draftData, setDraftData] = useState(null);
  const [isApproved, setIsApproved] = useState(false);
  const [toastMessage, setToastMessage] = useState(null);

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const handleRoleChange = (nextRole) => {
    setRole(nextRole);
    showToast(`Switched to ${nextRole === 'patient' ? 'Patient' : 'Doctor'} view.`);
  };

  const handleSelectPatient = (patient) => {
    setActivePatient(patient);
    setDraftData(null);
    setIsApproved(false);
    setActiveTab('history');
  };

  const handleTranscribeComplete = (data) => {
    setDraftData(data);
    setIsApproved(false);
    showToast('AI Clinical Draft generated (awaiting approval).');
  };

  const handleDemoTrigger = async () => {
    setLoading(true);
    const demoTranscript = `Doctor: Good morning ${activePatient.full_name}, 45 years old female. How are you feeling today?
Patient: Good morning doctor. I have been feeling extremely exhausted and fatigued for the past two weeks. I also get mild dizziness when standing up, and headaches.
Doctor: I see. Based on your symptoms and recent Hemoglobin report of 10.6 g/dL, let us continue monitoring Iron Deficiency Anemia. I am prescribing Ferrous Sulfate 200mg twice daily with meals and Vitamin C 500mg once daily for 30 days. Please come back in 2 weeks for follow-up and a repeat CBC.`;

    try {
      const data = await apiRequest('/api/consultation/analyze', {
        method: 'POST',
        role,
        body: { transcript_text: demoTranscript, patient_id: activePatient.id },
      });
      handleTranscribeComplete(data);
    } catch {
      handleTranscribeComplete({
        consultation_id: `con_demo_${Date.now()}`,
        patient_id: activePatient.id,
        status: 'draft',
        raw_transcript: demoTranscript,
        patient_details: { name: activePatient.full_name, age: 45, gender: 'Female' },
        symptoms: [
          { name: 'Persistent Fatigue', duration: '2 weeks', severity: 'Moderate' },
          { name: 'Postural Dizziness', duration: '2 weeks', severity: 'Moderate' },
        ],
        diagnoses: [
          { name: 'Iron Deficiency Anemia', diagnosis_type: 'confirmed', notes: 'Hemoglobin 10.6 g/dL (Low)' },
        ],
        medications: [
          { name: 'Ferrous Sulfate', dosage: '200mg', frequency: 'Twice daily', instructions: 'Take with meals' },
          { name: 'Vitamin C', dosage: '500mg', frequency: 'Once daily', instructions: 'Enhances absorption' },
        ],
        follow_up: { duration: '2 weeks', reason: 'Repeat CBC test and symptom review' },
        clinical_notes:
          'Presents with 2-week exertional fatigue. Recent CBC shows Hemoglobin 10.6 g/dL (improved from 9.2 g/dL). Recommend continuing Ferrous Sulfate 200mg and Vitamin C 500mg, with repeat CBC in 2 weeks.',
        patient_summary:
          'During your visit, you discussed feeling tired and dizzy. Your doctor noted your Hemoglobin improved from 9.2 to 10.6 g/dL and recommended continuing your iron and Vitamin C supplements with a follow-up check in 2 weeks.',
        completeness_prompts: [
          { field_name: 'allergies', message: 'Patient allergy status was not documented in this visit.', severity: 'info' },
        ],
      });
    } finally {
      setLoading(false);
    }
  };

  const handleApprove = async () => {
    if (!draftData) return;
    const consultationId = draftData.consultation_id || `con_${Date.now()}`;
    try {
      await apiRequest(`/api/consultation/${consultationId}/approve`, {
        method: 'POST',
        role,
        body: {
          patient_id: activePatient.id,
          clinical_notes: draftData.clinical_notes || '',
          summary: draftData.summary || '',
          patient_summary: draftData.patient_summary || '',
          structured_data: {
            patient_details: draftData.patient_details,
            symptoms: draftData.symptoms,
            diagnoses: draftData.diagnoses,
            medications: draftData.medications,
            follow_up: draftData.follow_up,
          },
        },
      });
      setIsApproved(true);
      showToast('Record approved & saved to longitudinal history!');
    } catch (err) {
      showToast(`Approval failed: ${err.message}`);
    }
  };

  const handleDiscard = () => {
    setDraftData(null);
    setIsApproved(false);
    showToast('Draft discarded.');
  };

  const handleEditCard = (cardType) => {
    const newVal = prompt(`Edit ${cardType} note:`);
    if (newVal && draftData) {
      setDraftData({
        ...draftData,
        clinical_notes: `${draftData.clinical_notes || ''}\n[${cardType}]: ${newVal}`,
      });
      showToast(`${cardType} updated.`);
    }
  };

  return (
    <div className="phone-container">
      <Header
        patientName={activePatient.full_name}
        patientId={activePatient.id}
        activeTab={activeTab}
        onBack={() => setActiveTab('home')}
        onUploadClick={() => setActiveTab('ocr')}
        role={role}
      />

      {toastMessage && (
        <div className="mx-5 mt-2 px-4 py-2.5 bg-[#191B23] text-white rounded-full shadow-lg flex items-center justify-between text-[12px] font-medium z-40">
          <span>{toastMessage}</span>
          <button onClick={() => setToastMessage(null)} className="text-[#A0A4B8] hover:text-white ml-2">
            ×
          </button>
        </div>
      )}

      <main className="flex-1 px-5 py-3 pb-28 space-y-4">
        {activeTab === 'home' && (
          <HomeView
            role={role}
            activePatientId={activePatient.id}
            onSelectPatient={handleSelectPatient}
            onOpenUpload={() => setActiveTab('ocr')}
            onOpenNotifications={() => setActiveTab('settings')}
            onOpenAnalytics={() => setActiveTab('analytics')}
            onOpenConsultation={() => setActiveTab('copilot')}
          />
        )}

        {activeTab === 'history' && (
          <PatientHistoryView
            patientId={activePatient.id}
            patientName={activePatient.full_name}
            role={role}
            pendingDraft={draftData}
            isApproved={isApproved}
            onEditDraft={() => setActiveTab('copilot')}
            onApproveDraft={handleApprove}
          />
        )}

        {activeTab === 'copilot' && (
          <>
            <RecordingCard
              patientId={activePatient.id}
              patientName={activePatient.full_name}
              draftTranscript={draftData?.raw_transcript || ''}
              onTranscribeComplete={handleTranscribeComplete}
              onDemoTrigger={handleDemoTrigger}
              loading={loading}
              setLoading={setLoading}
            />
            {draftData && (
              <>
                <StructuredDraft
                  draftData={draftData}
                  isApproved={isApproved}
                  onEditCard={handleEditCard}
                />
                <ActionButtons
                  onApprove={handleApprove}
                  onDiscard={handleDiscard}
                  isApproved={isApproved}
                  disabled={loading || !draftData}
                />
              </>
            )}
          </>
        )}

        {activeTab === 'ocr' && (
          <OcrModule
            patientId={activePatient.id}
            patientName={activePatient.full_name}
            role={role}
          />
        )}

        {(activeTab === 'analytics' || activeTab === 'assistant') && (
          <AnalyticsView
            patientId={activePatient.id}
            patientName={activePatient.full_name}
            role={role}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsView role={role} onRoleChange={handleRoleChange} />
        )}
      </main>

      <BottomNav
        activeSection={activeTab}
        onSelectSection={setActiveTab}
        onFabClick={() => setActiveTab('ocr')}
      />
    </div>
  );
}
