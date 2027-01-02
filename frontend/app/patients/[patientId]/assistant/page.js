'use client';

import { usePatientWorkspace } from '@/components/PatientWorkspaceProvider';
import AssistantChat from '@/components/AssistantChat';

export default function PatientAssistantPage() {
  const { patient, role } = usePatientWorkspace();

  return (
    <AssistantChat
      key={patient.id}
      patientId={patient.id}
      patientName={patient.full_name}
      role={role}
    />
  );
}
