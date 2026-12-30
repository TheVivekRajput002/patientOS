'use client';

import { useParams } from 'next/navigation';
import Home from '../../page';

export default function PatientScopedWorkspacePage() {
  const params = useParams();
  const patientId = decodeURIComponent(params?.patientId || 'PAT-84920');
  return <Home initialPatient={{ id: patientId, full_name: `Patient ${patientId}` }} initialTab="history" />;
}
