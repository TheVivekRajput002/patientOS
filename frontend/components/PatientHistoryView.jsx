'use client';

import { useEffect, useState } from 'react';
import { apiRequest } from '@/lib/api';

export default function PatientHistoryView({
  patientId,
  patientName,
  role = 'doctor',
  onEditDraft,
  onApproveDraft,
  pendingDraft,
  isApproved,
}) {
  const [timeline, setTimeline] = useState([]);
  const [viewMode, setViewMode] = useState(role === 'patient' ? 'patient' : 'doctor');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    setViewMode(role === 'patient' ? 'patient' : 'doctor');
  }, [role]);

  useEffect(() => {
    if (!patientId) return;
    let active = true;
    const loadHistory = async () => {
      setLoading(true);
      setError(null);
      try {
        const query = role === 'doctor' ? '?include_drafts=true' : '';
        const data = await apiRequest(`/api/patients/${patientId}/history${query}`, { role });
        if (active) setTimeline(data.timeline || []);
      } catch (err) {
        if (active) setError(err.message);
      } finally {
        if (active) setLoading(false);
      }
    };
    loadHistory();
    return () => {
      active = false;
    };
  }, [patientId, role, isApproved]);

  const badgeStyle = (item) => {
    if (item.record_type === 'report') return 'bg-[#FEF6D8] text-[#6E4B00]';
    if (item.status === 'approved') return 'bg-[#E6F7EE] text-[#0E5A36]';
    return 'bg-[#E8F1FF] text-[#003EA8]';
  };

  return (
    <section className="space-y-4">
      {/* Segmented Clinical View / Patient View Switcher (matches patient_record_draft_mobile) */}
      <div className="bg-[#EDEDF9] rounded-full p-1 flex text-[13px] font-semibold">
        {role === 'doctor' && (
          <button
            onClick={() => setViewMode('doctor')}
            className={`flex-1 py-2 rounded-full transition-all ${
              viewMode === 'doctor'
                ? 'bg-white text-[#191B23] shadow-sm'
                : 'text-[#5C5E68] hover:text-[#191B23]'
            }`}
          >
            Clinical View
          </button>
        )}
        <button
          onClick={() => setViewMode('patient')}
          className={`flex-1 py-2 rounded-full transition-all ${
            viewMode === 'patient'
              ? 'bg-white text-[#191B23] shadow-sm'
              : 'text-[#5C5E68] hover:text-[#191B23]'
          }`}
        >
          Patient View
        </button>
      </div>

      {/* Featured AI Draft Consultation Note Card */}
      {(pendingDraft || role === 'doctor') && (
        <div className="card-elevated p-5 space-y-3">
          <div className="flex items-start justify-between pb-3 divider-dashed">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-[#E8F1FF] text-[#004AC6] flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[20px]">auto_awesome</span>
              </div>
              <div>
                <h3 className="text-[15px] font-bold text-[#191B23]">Consultation Note</h3>
                <p className="text-[11px] text-[#5C5E68]">
                  {pendingDraft ? 'Generated from session' : `${patientName || patientId} · ${patientId}`}
                </p>
              </div>
            </div>
            <span
              className={`px-3 py-1 rounded-full text-[11px] font-semibold ${
                isApproved
                  ? 'bg-[#E6F7EE] text-[#0E5A36]'
                  : 'bg-[#E8F1FF] text-[#003EA8]'
              }`}
            >
              {isApproved ? 'Approved' : 'AI Draft'}
            </span>
          </div>

          <p className="text-[13px] text-[#191B23] leading-relaxed">
            {viewMode === 'patient'
              ? pendingDraft?.patient_summary ||
                'Simplified patient-friendly explanations appear here once a consultation is generated or approved.'
              : pendingDraft?.clinical_notes ||
                pendingDraft?.summary ||
                'No active AI consultation draft yet. Record or generate a consultation draft in the Consultation tab.'}
          </p>

          <div className="flex flex-wrap gap-2">
            <span className="px-3 py-1 rounded-full bg-[#F3F3FE] text-[#191B23] text-[11px] font-medium">
              {patientId}
            </span>
            {pendingDraft?.medications?.[0]?.name && (
              <span className="px-3 py-1 rounded-full bg-[#F3F3FE] text-[#191B23] text-[11px] font-medium">
                {pendingDraft.medications[0].name}
              </span>
            )}
          </div>

          {role === 'doctor' && (
            <div className="flex items-center justify-between gap-3 pt-1">
              <button
                onClick={onEditDraft}
                className="px-5 py-2.5 rounded-full bg-[#F3F3FE] hover:bg-[#E7E7F3] text-[#191B23] text-[12px] font-semibold transition-colors"
              >
                Edit Draft
              </button>
              <button
                onClick={onApproveDraft}
                disabled={!pendingDraft || isApproved}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[#191B23] hover:opacity-90 disabled:opacity-40 text-white text-[12px] font-semibold transition-opacity"
              >
                <span className="material-symbols-outlined text-[16px]">check_circle</span>
                <span>{isApproved ? 'Approved' : 'Approve Record'}</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* History Timeline Header */}
      <div className="flex items-baseline justify-between pt-1">
        <h2 className="text-[16px] font-bold text-[#191B23]">History</h2>
        <span className="text-[12px] text-[#5C5E68]">{timeline.length} Records</span>
      </div>

      {loading && (
        <div className="card-elevated p-5 text-center text-xs text-[#5C5E68]">
          Loading longitudinal history...
        </div>
      )}

      {error && (
        <div className="p-3.5 rounded-2xl bg-[#FFDAD6] text-[#93000A] text-xs">{error}</div>
      )}

      {!loading && !error && timeline.length === 0 && (
        <div className="card-elevated p-6 text-center space-y-1">
          <span className="material-symbols-outlined text-3xl text-[#C3C6D7]">folder_open</span>
          <p className="text-xs font-semibold text-[#191B23]">No medical history yet</p>
          <p className="text-[11px] text-[#5C5E68]">
            Approve a consultation or upload a report to populate this timeline.
          </p>
        </div>
      )}

      {/* History Record Cards */}
      <div className="space-y-3">
        {timeline.map((item) => (
          <div key={`${item.record_type}-${item.id}`} className="card-elevated p-4 space-y-2.5">
            <div className="flex items-center gap-3 pb-3 divider-dashed">
              <div
                className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
                  item.record_type === 'report'
                    ? 'bg-[#E8F1FF] text-[#004AC6]'
                    : 'bg-[#F3F3FE] text-[#191B23]'
                }`}
              >
                <span className="material-symbols-outlined text-[20px]">
                  {item.record_type === 'report' ? 'description' : 'stethoscope'}
                </span>
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-[14px] font-bold text-[#191B23] truncate">
                  {item.document_type || item.title}
                </p>
                <p className="text-[11px] text-[#5C5E68] truncate">
                  {item.record_type === 'report'
                    ? `${item.uploader_role === 'patient-uploaded' ? 'Patient-Uploaded' : 'Doctor Upload'} · ${item.title}`
                    : item.status === 'approved'
                    ? 'Approved Consultation'
                    : 'AI Draft · Unapproved'}
                </p>
              </div>
            </div>

            <p className="text-[12px] text-[#5C5E68] leading-relaxed whitespace-pre-wrap">
              {viewMode === 'patient'
                ? item.patient_view || 'Patient-friendly summary not available.'
                : item.clinical_view || 'Clinical details not available.'}
            </p>

            <div className="flex items-center justify-between pt-1 text-[11px]">
              <div className="flex items-center gap-2">
                <span className={`px-2.5 py-0.5 rounded-full font-semibold ${badgeStyle(item)}`}>
                  {item.record_type === 'report'
                    ? 'OCR Verified'
                    : item.status === 'approved'
                    ? 'Approved'
                    : 'Draft'}
                </span>
                {item.uploader_role === 'patient-uploaded' && (
                  <span className="px-2.5 py-0.5 rounded-full font-semibold bg-[#F3F3FE] text-[#495C95]">
                    Patient
                  </span>
                )}
              </div>
              <span className="text-[#5C5E68]">{item.date}</span>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
