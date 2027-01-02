'use client';

import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { useRouter, usePathname } from 'next/navigation';
import { UserX } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { useApp } from '@/lib/appContext';
import PatientContextBar from './PatientContextBar';
import PatientPickerModal from './PatientPickerModal';
import BottomNav from './BottomNav';
import DesktopSidebar from './DesktopSidebar';

const PatientWorkspaceContext = createContext(null);

export function usePatientWorkspace() {
  const ctx = useContext(PatientWorkspaceContext);
  if (!ctx) {
    throw new Error('usePatientWorkspace must be used inside PatientWorkspaceProvider');
  }
  return ctx;
}

export default function PatientWorkspaceProvider({ patientId, children }) {
  const router = useRouter();
  const pathname = usePathname();
  const { role, toastMessage, showToast, clearToast } = useApp();

  const [patient, setPatient] = useState(null);
  const [loadingPatient, setLoadingPatient] = useState(true);
  const [patientError, setPatientError] = useState(null);
  const [pickerOpen, setPickerOpen] = useState(false);

  // Draft state strictly keyed by patient_id
  const [draftsByPatient, setDraftsByPatient] = useState({});
  const [approvedByPatient, setApprovedByPatient] = useState({});
  const [consultationLoading, setConsultationLoading] = useState(false);

  const loadPatient = useCallback(async () => {
    if (!patientId) return;
    setLoadingPatient(true);
    setPatientError(null);
    setPatient(null);
    try {
      const res = await apiRequest(`/api/patients/${encodeURIComponent(patientId)}`, { role });
      if (res?.patient && res.patient.id === patientId) {
        setPatient(res.patient);
      } else {
        setPatientError('Patient record could not be verified.');
      }
    } catch (err) {
      setPatientError(err.message || `Patient ${patientId} could not be loaded.`);
    } finally {
      setLoadingPatient(false);
    }
  }, [patientId, role]);

  useEffect(() => {
    loadPatient();
  }, [loadPatient]);

  const rawDraft = draftsByPatient[patientId] || null;
  // Contract §3.3 rule 5 & 8: never render a draft whose patient_id does not match the route patient
  const draftData = rawDraft && rawDraft.patient_id === patientId ? rawDraft : null;
  const isApproved = Boolean(approvedByPatient[patientId]);

  const setDraftForPatient = useCallback(
    (data) => {
      if (!data) {
        setDraftsByPatient((prev) => ({ ...prev, [patientId]: null }));
        setApprovedByPatient((prev) => ({ ...prev, [patientId]: false }));
        return;
      }
      if (data.patient_id && data.patient_id !== patientId) {
        showToast('Ignored mismatched consultation draft for a different patient.');
        return;
      }
      setDraftsByPatient((prev) => ({
        ...prev,
        [patientId]: { ...data, patient_id: patientId },
      }));
      setApprovedByPatient((prev) => ({ ...prev, [patientId]: false }));
      showToast(`AI Clinical Draft ready for ${patient?.full_name || patientId} (awaiting approval).`);
    },
    [patientId, patient?.full_name, showToast]
  );

  const approveDraft = useCallback(async () => {
    if (!draftData || draftData.patient_id !== patientId) return;
    const consultationId = draftData.consultation_id;
    if (!consultationId) {
      showToast('Draft is missing a consultation ID.');
      return;
    }
    try {
      await apiRequest(`/api/consultation/${encodeURIComponent(consultationId)}/approve`, {
        method: 'POST',
        role,
        body: {
          patient_id: patientId,
          clinical_notes: draftData.clinical_notes || '',
          summary: draftData.summary || '',
          patient_summary: draftData.patient_summary || '',
          structured_data: {
            patient_details: draftData.patient_details,
            chief_complaints: draftData.chief_complaints,
            symptoms: draftData.symptoms,
            diagnoses: draftData.diagnoses,
            medications: draftData.medications,
            follow_up: draftData.follow_up,
          },
        },
      });
      setApprovedByPatient((prev) => ({ ...prev, [patientId]: true }));
      showToast(`Consultation approved & saved to ${patient?.full_name || patientId}.`);
    } catch (err) {
      showToast(`Approval failed: ${err.message}`);
    }
  }, [draftData, patientId, role, patient?.full_name, showToast]);

  const discardDraft = useCallback(() => {
    setDraftsByPatient((prev) => ({ ...prev, [patientId]: null }));
    setApprovedByPatient((prev) => ({ ...prev, [patientId]: false }));
    showToast('Draft discarded.');
  }, [patientId, showToast]);

  const updateDraft = useCallback(
    (patch, sectionLabel = 'SOAP note') => {
      if (!draftData) return;
      setDraftsByPatient((prev) => ({
        ...prev,
        [patientId]: {
          ...draftData,
          ...patch,
          patient_id: patientId,
        },
      }));
      showToast(`${sectionLabel} updated.`);
    },
    [draftData, patientId, showToast]
  );

  const handleSwitchPatient = (nextPatient) => {
    setPickerOpen(false);
    if (!nextPatient?.id || nextPatient.id === patientId) return;
    // Preserve current sub-section when switching patients
    const subMatch = pathname.match(/^\/patients\/[^/]+(\/.*)?$/);
    const suffix = subMatch && subMatch[1] ? subMatch[1] : '';
    router.push(`/patients/${encodeURIComponent(nextPatient.id)}${suffix}`);
  };

  if (loadingPatient) {
    return (
      <div className="app-shell">
        <DesktopSidebar role={role} onUploadAction={() => router.push('/patients')} />
        <div className="app-content">
          <div className="max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-10 pt-8 pb-28">
            <div className="card-elevated p-6 text-center space-y-2 max-w-md mx-auto">
              <p className="text-xs font-semibold text-[#191B23]">Loading patient context...</p>
              <p className="text-[11px] text-[#5C5E68] font-mono">{patientId}</p>
            </div>
          </div>
        </div>
        <BottomNav role={role} onAccountFabClick={() => router.push('/patients')} />
      </div>
    );
  }

  if (patientError || !patient) {
    return (
      <div className="app-shell">
        <DesktopSidebar role={role} onUploadAction={() => router.push('/patients')} />
        <div className="app-content">
          <div className="max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-10 pt-8 pb-28">
            <div className="card-elevated p-6 text-center space-y-3 max-w-md mx-auto">
              <UserX className="w-8 h-8 text-[#93000A] mx-auto" />
              <h1 className="text-[16px] font-bold text-[#191B23]">Patient Context Unavailable</h1>
              <p className="text-xs text-[#5C5E68]">
                {patientError || `Could not load patient ${patientId}.`}
              </p>
              <div className="flex items-center justify-center gap-2 pt-1">
                <Link
                  href="/"
                  className="px-4 py-2 rounded-full bg-[#191B23] text-white text-xs font-semibold"
                >
                  Back to Dashboard
                </Link>
                {role === 'doctor' && (
                  <Link
                    href="/patients"
                    className="px-4 py-2 rounded-full bg-[#E8F1FF] text-[#003EA8] text-xs font-semibold"
                  >
                    Select Patient
                  </Link>
                )}
              </div>
            </div>
          </div>
        </div>
        <BottomNav role={role} onAccountFabClick={() => router.push('/patients')} />
      </div>
    );
  }

  return (
    <PatientWorkspaceContext.Provider
      value={{
        patient,
        patientId: patient.id,
        role,
        draftData,
        isApproved,
        consultationLoading,
        setConsultationLoading,
        setDraftForPatient,
        approveDraft,
        discardDraft,
        updateDraft,
        refreshPatient: loadPatient,
      }}
    >
      <div className="app-shell">
        <DesktopSidebar
          role={role}
          patient={patient}
          onSwitchPatient={() => setPickerOpen(true)}
        />

        <div className="app-content">
          <PatientContextBar
            patient={patient}
            role={role}
            onSwitchPatient={() => setPickerOpen(true)}
          />

          {toastMessage && (
            <div className="max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-10 pt-3">
              <div className="px-4 py-2.5 bg-[#191B23] text-white rounded-full shadow-lg flex items-center justify-between text-[12px] font-medium z-40">
                <span>{toastMessage}</span>
                <button onClick={clearToast} className="text-[#A0A4B8] hover:text-white ml-2">
                  ×
                </button>
              </div>
            </div>
          )}

          <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-10 py-4 md:py-7 pb-28 md:pb-10 space-y-5">
            {children}
          </main>
        </div>

        <BottomNav
          patientId={patient.id}
          patientName={patient.full_name}
          role={role}
        />

        <PatientPickerModal
          open={pickerOpen}
          role={role}
          activePatientId={patient.id}
          title="Switch Active Patient"
          description="Select another patient to view their scoped records."
          onSelect={handleSwitchPatient}
          onClose={() => setPickerOpen(false)}
        />
      </div>
    </PatientWorkspaceContext.Provider>
  );
}
