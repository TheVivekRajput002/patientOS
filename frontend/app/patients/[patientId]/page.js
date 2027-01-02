'use client';

import { useRouter } from 'next/navigation';
import { usePatientWorkspace } from '@/components/PatientWorkspaceProvider';
import PatientHistoryView from '@/components/PatientHistoryView';

export default function PatientOverviewPage() {
  const router = useRouter();
  const { patient, role, draftData, isApproved, approveDraft, refreshPatient } =
    usePatientWorkspace();

  return (
    <PatientHistoryView
      patient={patient}
      patientId={patient.id}
      patientName={patient.full_name}
      role={role}
      pendingDraft={draftData}
      isApproved={isApproved}
      onEditDraft={() => router.push(`/patients/${encodeURIComponent(patient.id)}/consultation`)}
      onApproveDraft={approveDraft}
      onPatientUpdated={refreshPatient}
    />
  );
}
