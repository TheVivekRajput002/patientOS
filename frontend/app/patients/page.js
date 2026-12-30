'use client';

import { useRouter } from 'next/navigation';
import PatientsView from '@/components/PatientsView';

export default function PatientsDirectoryPage() {
  const router = useRouter();
  return (
    <div className="phone-container">
      <header className="sticky top-0 z-50 bg-white border-b border-slate-100 shadow-sm px-4 h-14 flex items-center justify-between">
        <h1 className="font-bold text-base text-slate-900">PatientOS — Patients</h1>
        <button
          onClick={() => router.push('/')}
          className="text-xs font-semibold text-blue-600 hover:underline"
        >
          Workspace
        </button>
      </header>
      <main className="flex-1 px-4 py-4">
        <PatientsView
          role="doctor"
          onSelectPatient={(patient) => router.push(`/patients/${encodeURIComponent(patient.id)}`)}
        />
      </main>
    </div>
  );
}
