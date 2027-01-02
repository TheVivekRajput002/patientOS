import PatientWorkspaceProvider from '@/components/PatientWorkspaceProvider';

export default async function PatientScopedLayout({ children, params }) {
  const resolved = await params;
  const patientId = decodeURIComponent(resolved?.patientId || '');
  return <PatientWorkspaceProvider patientId={patientId}>{children}</PatientWorkspaceProvider>;
}
