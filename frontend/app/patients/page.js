'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { useApp } from '@/lib/appContext';
import PatientsView from '@/components/PatientsView';
import BottomNav from '@/components/BottomNav';
import DesktopSidebar from '@/components/DesktopSidebar';
import PatientPickerModal from '@/components/PatientPickerModal';

export default function PatientsDirectoryPage() {
  const router = useRouter();
  const { role } = useApp();
  const [pickerOpen, setPickerOpen] = useState(false);

  return (
    <div className="app-shell">
      <DesktopSidebar
        role={role}
        onUploadAction={() => setPickerOpen(true)}
      />

      <div className="app-content">
        <header className="sticky top-0 z-40 bg-[#F5F6FA]/95 backdrop-blur-md border-b border-[#E2E4EF]/70">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-10 pt-4 pb-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <Link
                href="/"
                aria-label="Back to Dashboard"
                className="md:hidden w-9 h-9 rounded-full bg-white shadow-[0_3px_12px_rgba(25,27,35,0.06)] flex items-center justify-center text-[#191B23] hover:bg-[#F3F3FE] shrink-0"
              >
                <ArrowLeft className="w-[18px] h-[18px]" />
              </Link>
              <div className="min-w-0">
                <span className="inline-block px-2 py-0.5 rounded-full bg-[#EDEDF9] text-[#5C5E68] text-[9px] font-bold uppercase tracking-wide">
                  Account-Wide · All Patients
                </span>
                <h1 className="text-[18px] md:text-[22px] font-bold text-[#191B23] leading-tight truncate mt-0.5">
                  Patients Directory
                </h1>
              </div>
            </div>
          </div>
        </header>

        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-10 py-4 md:py-7 pb-28 md:pb-10">
          <PatientsView
            role={role}
            onSelectPatient={(patient) =>
              router.push(`/patients/${encodeURIComponent(patient.id)}`)
            }
          />
        </main>
      </div>

      <BottomNav role={role} onAccountFabClick={() => setPickerOpen(true)} />

      <PatientPickerModal
        open={pickerOpen}
        role={role}
        title="Upload Report — Choose Patient"
        description="Select a patient to upload a medical report."
        onSelect={(patient) => {
          setPickerOpen(false);
          router.push(`/patients/${encodeURIComponent(patient.id)}/reports`);
        }}
        onClose={() => setPickerOpen(false)}
      />
    </div>
  );
}
