'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useApp } from '@/lib/appContext';
import SettingsView from '@/components/SettingsView';
import BottomNav from '@/components/BottomNav';
import DesktopSidebar from '@/components/DesktopSidebar';
import PatientPickerModal from '@/components/PatientPickerModal';

export default function SettingsPage() {
  const router = useRouter();
  const { role, setRole, toastMessage, clearToast } = useApp();
  const [pickerOpen, setPickerOpen] = useState(false);

  return (
    <div className="app-shell">
      <DesktopSidebar
        role={role}
        onUploadAction={() => setPickerOpen(true)}
      />

      <div className="app-content">
        {toastMessage && (
          <div className="max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-10 pt-4">
            <div className="px-4 py-2.5 bg-[#191B23] text-white rounded-full shadow-lg flex items-center justify-between text-[12px] font-medium z-40">
              <span>{toastMessage}</span>
              <button onClick={clearToast} className="text-[#A0A4B8] hover:text-white ml-2">
                ×
              </button>
            </div>
          </div>
        )}

        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-10 py-4 md:py-7 pb-28 md:pb-10 space-y-4">
          <SettingsView role={role} onRoleChange={setRole} />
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
