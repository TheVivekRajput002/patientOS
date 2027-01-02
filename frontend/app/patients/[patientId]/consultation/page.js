'use client';

import Link from 'next/link';
import { Lock } from 'lucide-react';
import { usePatientWorkspace } from '@/components/PatientWorkspaceProvider';
import RecordingCard from '@/components/RecordingCard';
import StructuredDraft from '@/components/StructuredDraft';
import ActionButtons from '@/components/ActionButtons';
import {
  buildApprovedConsultationWhatsAppText,
  buildWhatsAppUrl,
} from '@/lib/whatsapp';

export default function PatientConsultationPage() {
  const {
    patient,
    role,
    draftData,
    isApproved,
    consultationLoading,
    setConsultationLoading,
    setDraftForPatient,
    approveDraft,
    discardDraft,
    updateDraft,
  } = usePatientWorkspace();

  if (role !== 'doctor') {
    return (
      <div className="card-elevated p-6 space-y-3 text-center max-w-lg mx-auto">
        <Lock className="w-8 h-8 text-[#5C5E68] mx-auto" />
        <h2 className="text-[15px] font-bold text-[#191B23]">Clinician-Only Workspace</h2>
        <p className="text-xs text-[#5C5E68]">
          Only clinicians can record, edit, or approve consultations. Patients can view approved
          consultation summaries on the Overview page.
        </p>
        <Link
          href={`/patients/${encodeURIComponent(patient.id)}`}
          className="inline-block px-4 py-2 rounded-full bg-[#191B23] text-white text-xs font-semibold"
        >
          View Approved History
        </Link>
      </div>
    );
  }

  return (
    <div
      className={
        draftData
          ? 'space-y-4 lg:space-y-0 lg:grid lg:grid-cols-12 lg:gap-6 lg:items-start'
          : 'max-w-3xl space-y-4'
      }
    >
      <div className={draftData ? 'lg:col-span-5 lg:sticky lg:top-28' : ''}>
        <RecordingCard
          key={patient.id}
          patientId={patient.id}
          patientName={patient.full_name}
          role={role}
          draftTranscript={draftData?.raw_transcript || ''}
          onTranscribeComplete={setDraftForPatient}
          loading={consultationLoading}
          setLoading={setConsultationLoading}
        />
      </div>

      {draftData && (
        <div className="lg:col-span-7 space-y-4">
          <StructuredDraft
            draftData={draftData}
            patientName={patient.full_name}
            patientId={patient.id}
            isApproved={isApproved}
            onUpdateDraft={updateDraft}
          />
          <ActionButtons
            onApprove={approveDraft}
            onDiscard={discardDraft}
            isApproved={isApproved}
            disabled={consultationLoading || !draftData}
            whatsappShareUrl={
              isApproved && draftData
                ? buildWhatsAppUrl(
                    patient.phone,
                    buildApprovedConsultationWhatsAppText({
                      patientName: patient.full_name,
                      patientId: patient.id,
                      draftData,
                    })
                  )
                : null
            }
          />
        </div>
      )}
    </div>
  );
}
