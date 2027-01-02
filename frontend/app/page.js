'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useApp } from '@/lib/appContext';
import HomeView from '@/components/HomeView';
import BottomNav from '@/components/BottomNav';
import DesktopSidebar from '@/components/DesktopSidebar';
import PatientPickerModal from '@/components/PatientPickerModal';

export default function DashboardPage() {
  const router = useRouter();
  const { role, toastMessage, clearToast } = useApp();
  const [pickerIntent, setPickerIntent] = useState(null); // null | 'reports' | 'consultation' | 'analytics'

  const openPatientRoute = (patient, subPath = '') => {
    if (!patient?.id) return;
    router.push(`/patients/${encodeURIComponent(patient.id)}${subPath}`);
  };

  const handlePickerSelect = (patient) => {
    const intent = pickerIntent;
    setPickerIntent(null);
    if (intent === 'reports') {
      openPatientRoute(patient, '/reports');
    } else if (intent === 'consultation') {
      openPatientRoute(patient, '/consultation');
    } else if (intent === 'analytics') {
      openPatientRoute(patient, '/analytics');
    } else {
      openPatientRoute(patient);
    }
  };

  const pickerCopy = {
    reports: {
      title: 'Upload Report — Choose Patient',
      description: 'Every medical report must belong to a specific patient record.',
    },
    consultation: {
      title: 'New Consultation — Choose Patient',
      description: 'Select the patient before starting a voice consultation.',
    },
    analytics: {
      title: 'Health Analytics — Choose Patient',
      description: 'Select a patient to view their normalized metric trends.',
    },
  };

  return (
    <div className="app-shell">
      <DesktopSidebar
        role={role}
        onUploadAction={() => setPickerIntent('reports')}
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

        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-10 py-4 md:py-7 pb-28 md:pb-10 space-y-5">
          <HomeView
            role={role}
            onSelectPatient={(patient) => openPatientRoute(patient)}
            onOpenUpload={() => setPickerIntent('reports')}
            onOpenConsultation={() => setPickerIntent('consultation')}
            onOpenAnalytics={() => setPickerIntent('analytics')}
            onOpenNotifications={() => router.push('/settings')}
            onOpenPatientsDirectory={() => router.push('/patients')}
          />
        </main>
      </div>

      <BottomNav
        role={role}
        onAccountFabClick={() => setPickerIntent('reports')}
      />

      <PatientPickerModal
        open={Boolean(pickerIntent)}
        role={role}
        title={pickerCopy[pickerIntent]?.title || 'Select a Patient'}
        description={pickerCopy[pickerIntent]?.description || 'Choose a patient to continue.'}
        onSelect={handlePickerSelect}
        onClose={() => setPickerIntent(null)}
      />
    </div>
  );
}
