'use client';

export default function Header({
  patientName = 'Mrs. Anita Sharma',
  patientId = 'PAT-84920',
  activeTab,
  onBack,
  onUploadClick,
  role = 'doctor',
}) {
  // Home and Preferences render their own bespoke profile headers (matching design references)
  if (activeTab === 'home' || activeTab === 'settings') {
    return null;
  }

  let title = patientName;
  let subtitle = `${patientId} · Longitudinal Record`;
  let rightPill = null;
  let showUploadIcon = false;

  if (activeTab === 'copilot') {
    title = 'AI Consultation';
    subtitle = `${patientName} · ${patientId}`;
    rightPill = { label: 'Recording', style: 'bg-[#E8F1FF] text-[#003EA8]' };
  } else if (activeTab === 'ocr') {
    title = 'Upload Report';
    subtitle = `${patientName} · ${patientId}`;
    rightPill = {
      label: role === 'patient' ? 'Patient-Uploaded' : 'Doctor Upload',
      style: 'bg-[#EDEDF9] text-[#5C5E68]',
    };
  } else if (activeTab === 'analytics' || activeTab === 'assistant') {
    title = 'Analytics & AI';
    subtitle = `${patientName} · ${patientId}`;
    rightPill = { label: 'Patient-Scoped', style: 'bg-[#E8F1FF] text-[#003EA8]' };
  } else if (activeTab === 'history') {
    title = patientName;
    subtitle = `${patientId} · Longitudinal Record`;
    showUploadIcon = true;
  }

  return (
    <header className="sticky top-0 z-40 bg-[#F5F6FA]/90 backdrop-blur-md px-5 pt-4 pb-2 flex items-center justify-between gap-3">
      <div className="flex items-center gap-3 min-w-0">
        <button
          onClick={onBack}
          aria-label="Back to Home"
          className="w-10 h-10 rounded-full bg-white shadow-[0_3px_12px_rgba(25,27,35,0.06)] flex items-center justify-center text-[#191B23] hover:bg-[#F3F3FE] transition-colors shrink-0"
        >
          <span className="material-symbols-outlined text-[20px]">arrow_back</span>
        </button>
        <div className="min-w-0">
          <h1 className="text-[17px] font-bold text-[#191B23] leading-tight truncate">{title}</h1>
          <p className="text-[11px] text-[#5C5E68] truncate">{subtitle}</p>
        </div>
      </div>

      {rightPill && (
        <span className={`px-3 py-1 rounded-full text-[11px] font-semibold shrink-0 ${rightPill.style}`}>
          {rightPill.label}
        </span>
      )}

      {showUploadIcon && (
        <button
          onClick={onUploadClick}
          aria-label="Upload Report"
          className="w-10 h-10 rounded-full bg-white shadow-[0_3px_12px_rgba(25,27,35,0.06)] flex items-center justify-center text-[#191B23] hover:bg-[#F3F3FE] transition-colors shrink-0"
        >
          <span className="material-symbols-outlined text-[19px]">upload_file</span>
        </button>
      )}
    </header>
  );
}
