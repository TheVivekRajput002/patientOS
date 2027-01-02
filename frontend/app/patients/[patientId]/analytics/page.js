'use client';

import { usePatientWorkspace } from '@/components/PatientWorkspaceProvider';
import AnalyticsView from '@/components/AnalyticsView';

export default function PatientAnalyticsPage() {
  const { patient, role } = usePatientWorkspace();

  return (
    <AnalyticsView
      key={patient.id}
      patientId={patient.id}
      patientName={patient.full_name}
      role={role}
    />
  );
}
