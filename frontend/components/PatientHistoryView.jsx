'use client';

import { useEffect, useState } from 'react';
import {
  Sparkles,
  CheckCircle2,
  FolderOpen,
  FileText,
  Stethoscope,
  Phone,
  Mail,
  Droplets,
  AlertTriangle,
  KeyRound,
  Pencil,
  Check,
  X,
  User,
  MessageCircle,
} from 'lucide-react';
import { apiRequest } from '@/lib/api';
import {
  buildInviteCodeWhatsAppText,
  buildTimelineRecordWhatsAppText,
  buildWhatsAppUrl,
} from '@/lib/whatsapp';

function getInitials(name) {
  if (!name) return 'PT';
  const cleaned = name.replace(/^(mr\.|mrs\.|ms\.|dr\.)\s+/i, '').trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return (parts[0] || 'PT').slice(0, 2).toUpperCase();
}

export default function PatientHistoryView({
  patient = null,
  patientId,
  patientName,
  role = 'doctor',
  onEditDraft,
  onApproveDraft,
  onPatientUpdated,
  pendingDraft,
  isApproved,
}) {
  const [timeline, setTimeline] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // Inline edit state for Patient Profile card
  const [editingProfile, setEditingProfile] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileErr, setProfileErr] = useState(null);
  const [profileForm, setProfileForm] = useState({
    full_name: '',
    age: '',
    gender: '',
    height_cm: '',
    weight_kg: '',
    blood_group: '',
    allergies: '',
    email: '',
    phone: '',
  });

  useEffect(() => {
    setTimeline([]);
    setEditingProfile(false);
    setProfileErr(null);
    if (!patientId) return;
    let active = true;
    const loadHistory = async () => {
      setLoading(true);
      setError(null);
      try {
        const query = role === 'doctor' ? '?include_drafts=true' : '';
        const data = await apiRequest(
          `/api/patients/${encodeURIComponent(patientId)}/history${query}`,
          { role }
        );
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

  const openProfileEditor = () => {
    setProfileForm({
      full_name: patient?.full_name || patientName || '',
      age: patient?.age ?? '',
      gender: patient?.gender || '',
      height_cm: patient?.height_cm ?? '',
      weight_kg: patient?.weight_kg ?? '',
      blood_group: patient?.blood_group || '',
      allergies: patient?.allergies || '',
      email: patient?.email || '',
      phone: patient?.phone || '',
    });
    setProfileErr(null);
    setEditingProfile(true);
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    if (!patientId) return;
    setSavingProfile(true);
    setProfileErr(null);
    try {
      const payload = {
        full_name: profileForm.full_name.trim() || undefined,
        age: profileForm.age !== '' ? Number(profileForm.age) : undefined,
        gender: profileForm.gender.trim() || undefined,
        height_cm: profileForm.height_cm !== '' ? Number(profileForm.height_cm) : undefined,
        weight_kg: profileForm.weight_kg !== '' ? Number(profileForm.weight_kg) : undefined,
        blood_group: profileForm.blood_group.trim() || undefined,
        allergies: profileForm.allergies.trim() || undefined,
        email: profileForm.email.trim() || undefined,
        phone: profileForm.phone.trim() || undefined,
      };
      await apiRequest(`/api/patients/${encodeURIComponent(patientId)}`, {
        method: 'PATCH',
        role,
        body: payload,
      });
      setEditingProfile(false);
      await onPatientUpdated?.();
    } catch (err) {
      setProfileErr(err.message || 'Failed to update patient details.');
    } finally {
      setSavingProfile(false);
    }
  };

  const scopedDraft =
    pendingDraft && pendingDraft.patient_id === patientId ? pendingDraft : null;

  const badgeStyle = (item) => {
    if (item.record_type === 'report') return 'bg-[#FEF6D8] text-[#6E4B00]';
    if (item.status === 'approved') return 'bg-[#E6F7EE] text-[#0E5A36]';
    return 'bg-[#E8F1FF] text-[#003EA8]';
  };

  const hasAllergyAlert =
    patient?.allergies &&
    !/^(none|none reported|no known|nil|n\/a|-)$/i.test(patient.allergies.trim());

  const inputClass =
    'w-full rounded-xl bg-[#F5F6FA] border border-[#E2E4EF] px-3 py-2 text-xs text-[#191B23] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 focus:bg-white';

  return (
    <section className="space-y-4 lg:space-y-0 lg:grid lg:grid-cols-12 lg:gap-6 lg:items-start">
      {/* Left Column (Desktop): Patient Information + Consultation Note */}
      <div className="lg:col-span-5 space-y-4 lg:sticky lg:top-28">
        {/* Patient Information Card */}
        <div className="card-elevated p-5 space-y-3.5">
          <div className="flex items-start justify-between gap-2 pb-3 divider-dashed">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-11 h-11 rounded-full bg-[#E8F1FF] text-[#004AC6] font-bold text-sm flex items-center justify-center shrink-0">
                {getInitials(patient?.full_name || patientName)}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <h3 className="text-[15px] font-bold text-[#191B23] truncate">
                    {patient?.full_name || patientName || patientId}
                  </h3>
                </div>
                <p className="text-[11px] font-mono text-[#5C5E68] truncate">
                  {patientId}
                  {patient?.created_at ? ` · Added ${patient.created_at.slice(0, 10)}` : ''}
                </p>
              </div>
            </div>

            {role === 'doctor' && !editingProfile && (
              <button
                type="button"
                onClick={openProfileEditor}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#F3F3FE] hover:bg-[#E8F1FF] text-[11px] font-semibold text-[#191B23] hover:text-[#004AC6] transition-colors shrink-0"
              >
                <Pencil className="w-3 h-3" />
                <span>Edit</span>
              </button>
            )}
          </div>

          {editingProfile ? (
            <form onSubmit={handleSaveProfile} className="space-y-2.5">
              {profileErr && (
                <div className="p-2.5 rounded-xl bg-[#FFDAD6] text-[#93000A] text-xs">
                  {profileErr}
                </div>
              )}
              <div>
                <label className="block text-[10px] font-semibold text-[#5C5E68] mb-1">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={profileForm.full_name}
                  onChange={(e) => setProfileForm({ ...profileForm, full_name: e.target.value })}
                  className={inputClass}
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] font-semibold text-[#5C5E68] mb-1">Age (yrs)</label>
                  <input
                    type="number"
                    value={profileForm.age}
                    onChange={(e) => setProfileForm({ ...profileForm, age: e.target.value })}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-[#5C5E68] mb-1">Gender</label>
                  <input
                    type="text"
                    value={profileForm.gender}
                    onChange={(e) => setProfileForm({ ...profileForm, gender: e.target.value })}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-[#5C5E68] mb-1">Height (cm)</label>
                  <input
                    type="number"
                    step="any"
                    value={profileForm.height_cm}
                    onChange={(e) => setProfileForm({ ...profileForm, height_cm: e.target.value })}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-[#5C5E68] mb-1">Weight (kg)</label>
                  <input
                    type="number"
                    step="any"
                    value={profileForm.weight_kg}
                    onChange={(e) => setProfileForm({ ...profileForm, weight_kg: e.target.value })}
                    className={inputClass}
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] font-semibold text-[#5C5E68] mb-1">Blood Group</label>
                  <input
                    type="text"
                    placeholder="e.g. O+"
                    value={profileForm.blood_group}
                    onChange={(e) => setProfileForm({ ...profileForm, blood_group: e.target.value })}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-[#5C5E68] mb-1">Phone</label>
                  <input
                    type="text"
                    value={profileForm.phone}
                    onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                    className={inputClass}
                  />
                </div>
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-[#5C5E68] mb-1">Email</label>
                <input
                  type="email"
                  value={profileForm.email}
                  onChange={(e) => setProfileForm({ ...profileForm, email: e.target.value })}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-[#5C5E68] mb-1">Allergies</label>
                <input
                  type="text"
                  placeholder="e.g. Penicillin, Peanuts, or None reported"
                  value={profileForm.allergies}
                  onChange={(e) => setProfileForm({ ...profileForm, allergies: e.target.value })}
                  className={inputClass}
                />
              </div>
              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setEditingProfile(false)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#F3F3FE] text-[11px] font-semibold text-[#5C5E68]"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Cancel</span>
                </button>
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full bg-[#191B23] text-white text-[11px] font-semibold disabled:opacity-50"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{savingProfile ? 'Saving...' : 'Save Info'}</span>
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-3">
              {/* Demographics & Physical Metrics Grid */}
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="bg-[#F5F6FA] rounded-xl px-3 py-2">
                  <span className="text-[10px] text-[#5C5E68] flex items-center gap-1">
                    <User className="w-3 h-3" />
                    <span>Age / Gender</span>
                  </span>
                  <span className="font-semibold text-[#191B23] block mt-0.5">
                    {patient?.age ? `${patient.age} yrs` : '—'} · {patient?.gender || '—'}
                  </span>
                </div>
                <div className="bg-[#F5F6FA] rounded-xl px-3 py-2">
                  <span className="text-[10px] text-[#5C5E68] flex items-center gap-1">
                    <Droplets className="w-3 h-3 text-[#93000A]" />
                    <span>Blood Group</span>
                  </span>
                  <span className="font-semibold text-[#191B23] block mt-0.5">
                    {patient?.blood_group || 'Not recorded'}
                  </span>
                </div>
                <div className="bg-[#F5F6FA] rounded-xl px-3 py-2">
                  <span className="text-[10px] text-[#5C5E68] block">Height</span>
                  <span className="font-mono font-semibold text-[#191B23] block mt-0.5">
                    {patient?.height_cm ? `${patient.height_cm} cm` : '—'}
                  </span>
                </div>
                <div className="bg-[#F5F6FA] rounded-xl px-3 py-2">
                  <span className="text-[10px] text-[#5C5E68] block">Weight</span>
                  <span className="font-mono font-semibold text-[#191B23] block mt-0.5">
                    {patient?.weight_kg ? `${patient.weight_kg} kg` : '—'}
                  </span>
                </div>
              </div>

              {/* Allergies */}
              <div
                className={`rounded-xl px-3 py-2 text-xs flex items-start gap-2 ${
                  hasAllergyAlert
                    ? 'bg-[#FFDAD6]/75 text-[#93000A]'
                    : 'bg-[#F5F6FA] text-[#5C5E68]'
                }`}
              >
                <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wide block">
                    Allergies
                  </span>
                  <span className={hasAllergyAlert ? 'font-semibold' : 'text-[#191B23]'}>
                    {patient?.allergies || 'None reported'}
                  </span>
                </div>
              </div>

              {/* Contact & Portal Linking */}
              <div className="space-y-1.5 pt-1 text-[12px] text-[#5C5E68]">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[11px]">
                    <Phone className="w-3.5 h-3.5 shrink-0" />
                    <span>Phone</span>
                  </span>
                  <span className="font-medium text-[#191B23] truncate">
                    {patient?.phone || 'Not provided'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[11px]">
                    <Mail className="w-3.5 h-3.5 shrink-0" />
                    <span>Email</span>
                  </span>
                  <span className="font-medium text-[#191B23] truncate">
                    {patient?.email || 'Not provided'}
                  </span>
                </div>
                {role === 'doctor' && (
                  <div className="space-y-2 pt-1.5 border-t border-dashed border-[#E2E4EF]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[11px]">
                        <KeyRound className="w-3.5 h-3.5 shrink-0" />
                        <span>Invite Code</span>
                      </span>
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono font-semibold text-[#191B23] text-[11px]">
                          {patient?.invite_code || '—'}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase ${
                            patient?.linked_user_id
                              ? 'bg-[#E6F7EE] text-[#0E5A36]'
                              : 'bg-[#EDEDF9] text-[#5C5E68]'
                          }`}
                        >
                          {patient?.linked_user_id ? 'Linked' : 'Unlinked'}
                        </span>
                      </div>
                    </div>

                    {patient?.invite_code && (
                      <a
                        href={buildWhatsAppUrl(
                          patient?.phone,
                          buildInviteCodeWhatsAppText({
                            patientName: patient?.full_name || patientName,
                            patientId,
                            inviteCode: patient.invite_code,
                          })
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#E6F7EE] hover:bg-[#D3F2E2] text-[#0E5A36] text-[11px] font-semibold transition-colors"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>Send Invite &amp; Bot Link via WhatsApp</span>
                      </a>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Featured AI Draft Consultation Note Card (strictly for this patient) */}
        {(scopedDraft || role === 'doctor') && (
          <div className="card-elevated p-5 space-y-3">
            <div className="flex items-start justify-between pb-3 divider-dashed">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-[#E8F1FF] text-[#004AC6] flex items-center justify-center shrink-0">
                  <Sparkles className="w-[18px] h-[18px]" />
                </div>
                <div>
                  <h3 className="text-[15px] font-bold text-[#191B23]">Consultation Note</h3>
                  <p className="text-[11px] text-[#5C5E68]">
                    {patientName || patientId} · {patientId}
                  </p>
                </div>
              </div>
              <span
                className={`px-3 py-1 rounded-full text-[11px] font-semibold ${
                  isApproved && scopedDraft
                    ? 'bg-[#E6F7EE] text-[#0E5A36]'
                    : 'bg-[#E8F1FF] text-[#003EA8]'
                }`}
              >
                {isApproved && scopedDraft ? 'Approved' : 'AI Draft'}
              </span>
            </div>

            <p className="text-[13px] text-[#191B23] leading-relaxed">
              {scopedDraft?.clinical_notes ||
                scopedDraft?.summary ||
                `No active AI consultation draft for ${patientName || patientId} yet. Record a consultation in the Consult tab.`}
            </p>

            <div className="flex flex-wrap gap-2">
              <span className="px-3 py-1 rounded-full bg-[#F3F3FE] text-[#191B23] text-[11px] font-medium">
                {patientId}
              </span>
              {scopedDraft?.medications?.[0]?.name && (
                <span className="px-3 py-1 rounded-full bg-[#F3F3FE] text-[#191B23] text-[11px] font-medium">
                  {scopedDraft.medications[0].name}
                </span>
              )}
            </div>

            {role === 'doctor' && (
              <div className="flex items-center justify-between gap-3 pt-1">
                <button
                  type="button"
                  onClick={onEditDraft}
                  className="px-5 py-2.5 rounded-full bg-[#F3F3FE] hover:bg-[#E7E7F3] text-[#191B23] text-[12px] font-semibold transition-colors"
                >
                  {scopedDraft ? 'Edit Draft' : 'Start Consultation'}
                </button>
                <button
                  type="button"
                  onClick={onApproveDraft}
                  disabled={!scopedDraft || isApproved}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[#191B23] hover:opacity-90 disabled:opacity-40 text-white text-[12px] font-semibold transition-opacity"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{isApproved && scopedDraft ? 'Approved' : 'Approve Record'}</span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Right Column (Desktop): Longitudinal History Timeline */}
      <div className="lg:col-span-7 space-y-3.5">
        <div className="flex items-baseline justify-between pt-1 lg:pt-0">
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
            <FolderOpen className="w-8 h-8 text-[#C3C6D7] mx-auto" />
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
                  {item.record_type === 'report' ? (
                    <FileText className="w-5 h-5" />
                  ) : (
                    <Stethoscope className="w-5 h-5" />
                  )}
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
                {item.clinical_view || 'Clinical details not available.'}
              </p>

              <div className="flex items-center justify-between pt-1 text-[11px] gap-2">
                <div className="flex items-center gap-2 flex-wrap">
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
                  {(item.record_type === 'report' || item.status === 'approved') && (
                    <a
                      href={buildWhatsAppUrl(
                        patient?.phone,
                        buildTimelineRecordWhatsAppText({
                          patientName: patient?.full_name || patientName,
                          patientId,
                          item,
                        })
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-semibold bg-[#E6F7EE] hover:bg-[#D3F2E2] text-[#0E5A36] transition-colors"
                      title="Share simplified patient summary via WhatsApp"
                    >
                      <MessageCircle className="w-3 h-3" />
                      <span>WhatsApp</span>
                    </a>
                  )}
                </div>
                <span className="text-[#5C5E68] shrink-0">{item.date}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
