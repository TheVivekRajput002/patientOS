export function formatWhatsAppPhone(phone, defaultCountryCode = '91') {
  if (!phone) return '';
  let digits = String(phone).replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 11 && digits.startsWith('0')) {
    digits = digits.slice(1);
  }
  if (digits.length === 10) {
    return `${defaultCountryCode}${digits}`;
  }
  return digits;
}

export function buildWhatsAppUrl(phone, message) {
  const formattedPhone = formatWhatsAppPhone(phone);
  const encoded = encodeURIComponent((message || '').trim());
  if (formattedPhone) {
    return `https://wa.me/${formattedPhone}?text=${encoded}`;
  }
  return `https://wa.me/?text=${encoded}`;
}

export function buildApprovedConsultationWhatsAppText({ patientName, patientId, draftData }) {
  if (!draftData) return '';
  const name = patientName || draftData?.patient_details?.name || patientId || 'Patient';
  const summary =
    draftData.patient_summary ||
    draftData.summary ||
    draftData.clinical_notes ||
    'Your consultation summary is ready.';

  const meds = Array.isArray(draftData.medications) ? draftData.medications : [];
  const medLines = meds
    .filter((m) => m?.name)
    .map((m) => {
      const parts = [m.name, m.dosage, m.frequency, m.duration].filter(Boolean);
      const instr = m.instructions ? ` — ${m.instructions}` : '';
      return `• ${parts.join(' · ')}${instr}`;
    });

  const followUp = draftData?.follow_up?.duration
    ? `\n📅 *Follow-up:* ${draftData.follow_up.duration}${
        draftData.follow_up.reason ? ` (${draftData.follow_up.reason})` : ''
      }`
    : '';

  const medsBlock = medLines.length > 0 ? `\n\n💊 *Prescribed Medicines:*\n${medLines.join('\n')}` : '';

  return (
    `🩺 *PatientOS Approved Visit Summary*\n` +
    `Patient: *${name}*${patientId ? ` (${patientId})` : ''}\n\n` +
    `${summary}` +
    `${medsBlock}` +
    `${followUp}\n\n` +
    `_Shared by your doctor via PatientOS._`
  );
}

export function buildInviteCodeWhatsAppText({ patientName, patientId, inviteCode }) {
  const name = patientName || patientId || 'there';
  return (
    `👋 Hello *${name}*,\n` +
    `Your doctor created your longitudinal medical record on *PatientOS*${
      patientId ? ` (${patientId})` : ''
    }.\n\n` +
    `🔑 *Invite Code:* ${inviteCode}\n` +
    `• Sign in on PatientOS and enter this code to view your health history, or\n` +
    `• Reply *LINK ${inviteCode}* to our PatientOS WhatsApp Assistant to ask health questions and upload lab reports directly on WhatsApp.`
  );
}

export function buildTimelineRecordWhatsAppText({ patientName, patientId, item }) {
  if (!item) return '';
  const name = patientName || patientId || 'Patient';
  const isReport = item.record_type === 'report';
  const heading = isReport
    ? `📄 *PatientOS Lab Report Summary* (${item.date || ''})`
    : `🩺 *PatientOS Visit Summary* (${item.date || ''})`;
  const titleLine = isReport ? `\nReport: ${item.document_type || item.title}` : '';
  const body = item.patient_view || item.clinical_view || 'Medical record summary.';

  return (
    `${heading}\n` +
    `Patient: *${name}*${patientId ? ` (${patientId})` : ''}${titleLine}\n\n` +
    `${body}\n\n` +
    `_Note: Attention flags are for clinical review only, not diagnoses._`
  );
}
