'use client';

import { usePatientWorkspace } from '@/components/PatientWorkspaceProvider';
import OcrModule from '@/components/OcrModule';

export default function PatientReportsPage() {
  const { patient, role } = usePatientWorkspace();

  return (
    <OcrModule
      key={patient.id}
      patientId={patient.id}
      patientName={patient.full_name}
      role={role}
    />
  );
}
