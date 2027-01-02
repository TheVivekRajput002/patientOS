'use client';

import { useState } from 'react';
import {
  Pencil,
  Check,
  X,
  Plus,
  Trash2,
  ClipboardCheck,
  Pill,
  Calendar,
} from 'lucide-react';

export default function StructuredDraft({
  draftData,
  patientName,
  patientId,
  isApproved,
  onUpdateDraft,
}) {
  // Per-row inline editor inside the unified SOAP Note card ('S' | 'O' | 'A' | 'P' | null)
  const [editingSoapRow, setEditingSoapRow] = useState(null);

  // S (Subjective: Chief Complaints + Structured Symptoms)
  const [sComplaints, setSComplaints] = useState('');
  const [sSymptoms, setSSymptoms] = useState([]);

  // O (Objective: Patient Details)
  const [oDetails, setODetails] = useState({
    name: '',
    age: '',
    gender: '',
    height_cm: '',
    weight_kg: '',
  });

  // A (Assessment: Structured Diagnoses)
  const [aDiagnoses, setADiagnoses] = useState([]);

  // P (Plan Summary / Clinical Notes)
  const [pNotes, setPNotes] = useState('');

  // Separate Treatment Plan states (top-anchored Add Medication + per-item edit)
  const [addingMed, setAddingMed] = useState(false);
  const [newMed, setNewMed] = useState({ name: '', dosage: '', frequency: '', instructions: '' });
  const [editingMedIdx, setEditingMedIdx] = useState(null);
  const [editMedBuf, setEditMedBuf] = useState({
    name: '',
    dosage: '',
    frequency: '',
    instructions: '',
  });

  const [editingFollowUp, setEditingFollowUp] = useState(false);
  const [followUpBuf, setFollowUpBuf] = useState({ duration: '', reason: '' });

  const chiefComplaints = draftData?.chief_complaints || [];
  const symptoms = draftData?.symptoms || [];
  const patientDetails = draftData?.patient_details || {};
  const diagnoses = draftData?.diagnoses || [];
  const medications = draftData?.medications || [];
  const followUp = draftData?.follow_up || {};
  const clinicalNotes = draftData?.clinical_notes || draftData?.summary || '';
  const completenessPrompts = draftData?.completeness_prompts || [];

  const openSoapRowEditor = (row) => {
    if (isApproved) return;
    if (row === 'S') {
      setSComplaints(chiefComplaints.join(', '));
      setSSymptoms(
        symptoms.map((s) => ({
          name: s.name || '',
          duration: s.duration || '',
          severity: s.severity || '',
        }))
      );
    } else if (row === 'O') {
      setODetails({
        name: patientDetails.name || patientName || '',
        age: patientDetails.age ?? '',
        gender: patientDetails.gender ?? '',
        height_cm: patientDetails.height_cm ?? '',
        weight_kg: patientDetails.weight_kg ?? '',
      });
    } else if (row === 'A') {
      setADiagnoses(
        diagnoses.map((d) => ({
          name: d.name || '',
          diagnosis_type: d.diagnosis_type || 'provisional',
          notes: d.notes || '',
        }))
      );
    } else if (row === 'P') {
      setPNotes(clinicalNotes);
    }
    setEditingSoapRow(row);
  };

  const saveS = () => {
    const parsedComplaints = sComplaints
      .split(',')
      .map((c) => c.trim())
      .filter(Boolean);
    const cleanedSymptoms = sSymptoms
      .filter((s) => s.name.trim())
      .map((s) => ({
        name: s.name.trim(),
        duration: s.duration.trim() || null,
        severity: s.severity.trim() || null,
        status: 'present',
      }));
    onUpdateDraft?.(
      { chief_complaints: parsedComplaints, symptoms: cleanedSymptoms },
      'Subjective (Symptoms)'
    );
    setEditingSoapRow(null);
  };

  const saveO = () => {
    onUpdateDraft?.(
      {
        patient_details: {
          ...patientDetails,
          name: oDetails.name.trim() || patientName || null,
          age: oDetails.age !== '' ? Number(oDetails.age) : null,
          gender: oDetails.gender.trim() || null,
          height_cm: oDetails.height_cm !== '' ? Number(oDetails.height_cm) : null,
          weight_kg: oDetails.weight_kg !== '' ? Number(oDetails.weight_kg) : null,
        },
      },
      'Objective (Patient Details)'
    );
    setEditingSoapRow(null);
  };

  const saveA = () => {
    const cleanedDiagnoses = aDiagnoses
      .filter((d) => d.name.trim())
      .map((d) => ({
        name: d.name.trim(),
        diagnosis_type: d.diagnosis_type || 'provisional',
        notes: d.notes.trim() || null,
      }));
    onUpdateDraft?.({ diagnoses: cleanedDiagnoses }, 'Assessment');
    setEditingSoapRow(null);
  };

  const saveP = () => {
    onUpdateDraft?.({ clinical_notes: pNotes.trim() }, 'Plan Summary');
    setEditingSoapRow(null);
  };

  // Treatment Plan — Medications (top-anchored composer, prepends to top)
  const handleAddMedication = (e) => {
    e.preventDefault();
    if (!newMed.name.trim()) return;
    const item = {
      name: newMed.name.trim(),
      dosage: newMed.dosage.trim() || null,
      frequency: newMed.frequency.trim() || null,
      instructions: newMed.instructions.trim() || null,
    };
    onUpdateDraft?.({ medications: [item, ...medications] }, 'Medication added');
    setNewMed({ name: '', dosage: '', frequency: '', instructions: '' });
    setAddingMed(false);
  };

  const startEditMed = (idx) => {
    const m = medications[idx];
    setEditMedBuf({
      name: m.name || '',
      dosage: m.dosage || '',
      frequency: m.frequency || '',
      instructions: m.instructions || '',
    });
    setEditingMedIdx(idx);
  };

  const saveEditMed = (idx) => {
    if (!editMedBuf.name.trim()) return;
    const updated = medications.map((m, i) =>
      i === idx
        ? {
            name: editMedBuf.name.trim(),
            dosage: editMedBuf.dosage.trim() || null,
            frequency: editMedBuf.frequency.trim() || null,
            instructions: editMedBuf.instructions.trim() || null,
          }
        : m
    );
    onUpdateDraft?.({ medications: updated }, 'Medication updated');
    setEditingMedIdx(null);
  };

  const deleteMed = (idx) => {
    onUpdateDraft?.(
      { medications: medications.filter((_, i) => i !== idx) },
      'Medication removed'
    );
    if (editingMedIdx === idx) setEditingMedIdx(null);
  };

  const openFollowUpEditor = () => {
    setFollowUpBuf({
      duration: followUp.duration || '',
      reason: followUp.reason || '',
    });
    setEditingFollowUp(true);
  };

  const saveFollowUp = () => {
    onUpdateDraft?.(
      {
        follow_up: {
          duration: followUpBuf.duration.trim() || null,
          reason: followUpBuf.reason.trim() || null,
        },
      },
      'Follow-up updated'
    );
    setEditingFollowUp(false);
  };

  const inputClass =
    'w-full rounded-xl bg-[#F5F6FA] border border-[#E2E4EF] px-3 py-2 text-xs text-[#191B23] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 focus:bg-white';

  return (
    <section className="space-y-4">
      {/* ============================================================
          SECTION 1: UNIFIED SOAP NOTE (4 clear structured blocks)
         ============================================================ */}
      <div className="card-elevated p-4 space-y-1">
        <div className="flex items-center justify-between gap-2 pb-3 divider-dashed">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="text-[15px] font-bold text-[#191B23] leading-tight">SOAP Note</h2>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[10px] font-semibold ${
                  isApproved
                    ? 'bg-[#E6F7EE] text-[#0E5A36]'
                    : 'bg-[#E8F1FF] text-[#003EA8]'
                }`}
              >
                {isApproved ? 'Approved' : 'Draft'}
              </span>
            </div>
            <p className="text-[11px] text-[#5C5E68] truncate mt-0.5">
              {patientName || patientId} ({patientId})
            </p>
          </div>
        </div>

        <div className="divide-y divide-dashed divide-[#E2E4EF]">
          {/* ROW 1: S — SUBJECTIVE (Chief Complaints & Symptoms) */}
          <div className="py-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="px-2 py-0.5 rounded-md bg-[#E8F1FF] text-[#003EA8] text-[10px] font-extrabold tracking-wide">
                S · SUBJECTIVE — SYMPTOMS
              </span>
              {!isApproved && editingSoapRow !== 'S' && (
                <button
                  type="button"
                  onClick={() => openSoapRowEditor('S')}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#5C5E68] hover:text-[#004AC6]"
                >
                  <Pencil className="w-3 h-3" />
                  <span>Edit</span>
                </button>
              )}
            </div>

            {editingSoapRow === 'S' ? (
              <div className="space-y-2.5 pt-1">
                <div>
                  <label className="block text-[10px] font-semibold text-[#5C5E68] mb-1">
                    Chief Complaints (comma-separated)
                  </label>
                  <input
                    type="text"
                    value={sComplaints}
                    onChange={(e) => setSComplaints(e.target.value)}
                    placeholder="e.g. Fever for 3 days, Mild cough"
                    className={inputClass}
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-[10px] font-semibold text-[#5C5E68]">Symptoms</label>
                    <button
                      type="button"
                      onClick={() =>
                        setSSymptoms((prev) => [{ name: '', duration: '', severity: '' }, ...prev])
                      }
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#004AC6] hover:underline"
                    >
                      <Plus className="w-3 h-3" />
                      <span>Add Symptom</span>
                    </button>
                  </div>
                  {sSymptoms.map((sym, idx) => (
                    <div key={idx} className="grid grid-cols-12 gap-1.5 items-center">
                      <input
                        type="text"
                        placeholder="Symptom"
                        value={sym.name}
                        onChange={(e) =>
                          setSSymptoms((prev) =>
                            prev.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x))
                          )
                        }
                        className={`${inputClass} col-span-5`}
                      />
                      <input
                        type="text"
                        placeholder="Duration"
                        value={sym.duration}
                        onChange={(e) =>
                          setSSymptoms((prev) =>
                            prev.map((x, i) => (i === idx ? { ...x, duration: e.target.value } : x))
                          )
                        }
                        className={`${inputClass} col-span-3`}
                      />
                      <input
                        type="text"
                        placeholder="Severity"
                        value={sym.severity}
                        onChange={(e) =>
                          setSSymptoms((prev) =>
                            prev.map((x, i) => (i === idx ? { ...x, severity: e.target.value } : x))
                          )
                        }
                        className={`${inputClass} col-span-3`}
                      />
                      <button
                        type="button"
                        onClick={() => setSSymptoms((prev) => prev.filter((_, i) => i !== idx))}
                        aria-label="Remove symptom"
                        className="col-span-1 flex justify-center text-[#5C5E68] hover:text-[#93000A]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>

                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingSoapRow(null)}
                    className="px-3 py-1 rounded-full bg-[#F3F3FE] text-[11px] font-semibold text-[#5C5E68]"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={saveS}
                    className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#191B23] text-white text-[11px] font-semibold"
                  >
                    <Check className="w-3 h-3" />
                    <span>Save S</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                {chiefComplaints.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {chiefComplaints.map((c, i) => (
                      <span
                        key={i}
                        className="px-2.5 py-0.5 rounded-full bg-[#F3F3FE] text-[#191B23] text-[11px] font-medium"
                      >
                        {c}
                      </span>
                    ))}
                  </div>
                )}
                {symptoms.length > 0 ? (
                  <div className="space-y-1.5">
                    {symptoms.map((sym, idx) => (
                      <div
                        key={idx}
                        className="flex items-center justify-between gap-2 bg-[#F5F6FA] rounded-xl px-3 py-2 text-xs"
                      >
                        <span className="font-semibold text-[#191B23]">{sym.name}</span>
                        <span className="text-[11px] text-[#5C5E68]">
                          {[sym.duration, sym.severity].filter(Boolean).join(' · ') || 'Present'}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : chiefComplaints.length === 0 ? (
                  <p className="text-xs text-[#8E92A0] italic">No complaints or symptoms documented.</p>
                ) : null}
              </div>
            )}
          </div>

          {/* ROW 2: O — OBJECTIVE & PATIENT DETAILS */}
          <div className="py-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="px-2 py-0.5 rounded-md bg-[#E6F7EE] text-[#0E5A36] text-[10px] font-extrabold tracking-wide">
                O · OBJECTIVE — PATIENT DETAILS
              </span>
              {!isApproved && editingSoapRow !== 'O' && (
                <button
                  type="button"
                  onClick={() => openSoapRowEditor('O')}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#5C5E68] hover:text-[#004AC6]"
                >
                  <Pencil className="w-3 h-3" />
                  <span>Edit</span>
                </button>
              )}
            </div>

            {editingSoapRow === 'O' ? (
              <div className="space-y-2.5 pt-1">
                <input
                  type="text"
                  placeholder="Patient Name"
                  value={oDetails.name}
                  onChange={(e) => setODetails({ ...oDetails, name: e.target.value })}
                  className={inputClass}
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    placeholder="Age (yrs)"
                    value={oDetails.age}
                    onChange={(e) => setODetails({ ...oDetails, age: e.target.value })}
                    className={inputClass}
                  />
                  <input
                    type="text"
                    placeholder="Gender"
                    value={oDetails.gender}
                    onChange={(e) => setODetails({ ...oDetails, gender: e.target.value })}
                    className={inputClass}
                  />
                  <input
                    type="number"
                    placeholder="Height (cm)"
                    value={oDetails.height_cm}
                    onChange={(e) => setODetails({ ...oDetails, height_cm: e.target.value })}
                    className={inputClass}
                  />
                  <input
                    type="number"
                    placeholder="Weight (kg)"
                    value={oDetails.weight_kg}
                    onChange={(e) => setODetails({ ...oDetails, weight_kg: e.target.value })}
                    className={inputClass}
                  />
                </div>
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingSoapRow(null)}
                    className="px-3 py-1 rounded-full bg-[#F3F3FE] text-[11px] font-semibold text-[#5C5E68]"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={saveO}
                    className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#191B23] text-white text-[11px] font-semibold"
                  >
                    <Check className="w-3 h-3" />
                    <span>Save O</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                <div className="bg-[#F5F6FA] rounded-xl px-3 py-2">
                  <span className="text-[10px] text-[#5C5E68] block">Patient</span>
                  <span className="font-semibold text-[#191B23] truncate block">
                    {patientDetails.name || patientName || '—'}
                  </span>
                </div>
                <div className="bg-[#F5F6FA] rounded-xl px-3 py-2">
                  <span className="text-[10px] text-[#5C5E68] block">Age / Gender</span>
                  <span className="font-semibold text-[#191B23]">
                    {patientDetails.age ? `${patientDetails.age} yrs` : '—'} /{' '}
                    {patientDetails.gender || '—'}
                  </span>
                </div>
                <div className="bg-[#F5F6FA] rounded-xl px-3 py-2">
                  <span className="text-[10px] text-[#5C5E68] block">Height</span>
                  <span className="font-mono font-semibold text-[#191B23]">
                    {patientDetails.height_cm ? `${patientDetails.height_cm} cm` : '—'}
                  </span>
                </div>
                <div className="bg-[#F5F6FA] rounded-xl px-3 py-2">
                  <span className="text-[10px] text-[#5C5E68] block">Weight</span>
                  <span className="font-mono font-semibold text-[#191B23]">
                    {patientDetails.weight_kg ? `${patientDetails.weight_kg} kg` : '—'}
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* ROW 3: A — ASSESSMENT (Diagnoses) */}
          <div className="py-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="px-2 py-0.5 rounded-md bg-[#FEF6D8] text-[#6E4B00] text-[10px] font-extrabold tracking-wide">
                A · ASSESSMENT — DIAGNOSES
              </span>
              {!isApproved && editingSoapRow !== 'A' && (
                <button
                  type="button"
                  onClick={() => openSoapRowEditor('A')}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#5C5E68] hover:text-[#004AC6]"
                >
                  <Pencil className="w-3 h-3" />
                  <span>Edit</span>
                </button>
              )}
            </div>

            {editingSoapRow === 'A' ? (
              <div className="space-y-2 pt-1">
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() =>
                      setADiagnoses((prev) => [
                        { name: '', diagnosis_type: 'provisional', notes: '' },
                        ...prev,
                      ])
                    }
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#004AC6] hover:underline"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Add Diagnosis</span>
                  </button>
                </div>
                {aDiagnoses.map((diag, idx) => (
                  <div key={idx} className="space-y-1.5 bg-[#F5F6FA] p-2.5 rounded-xl">
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        placeholder="Diagnosis name"
                        value={diag.name}
                        onChange={(e) =>
                          setADiagnoses((prev) =>
                            prev.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x))
                          )
                        }
                        className={`${inputClass} bg-white`}
                      />
                      <select
                        value={diag.diagnosis_type}
                        onChange={(e) =>
                          setADiagnoses((prev) =>
                            prev.map((x, i) =>
                              i === idx ? { ...x, diagnosis_type: e.target.value } : x
                            )
                          )
                        }
                        className="rounded-xl bg-white border border-[#E2E4EF] px-2.5 py-2 text-xs text-[#191B23]"
                      >
                        <option value="provisional">Provisional</option>
                        <option value="confirmed">Confirmed</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => setADiagnoses((prev) => prev.filter((_, i) => i !== idx))}
                        aria-label="Remove diagnosis"
                        className="text-[#5C5E68] hover:text-[#93000A] px-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <input
                      type="text"
                      placeholder="Supporting clinical notes (optional)"
                      value={diag.notes}
                      onChange={(e) =>
                        setADiagnoses((prev) =>
                          prev.map((x, i) => (i === idx ? { ...x, notes: e.target.value } : x))
                        )
                      }
                      className={`${inputClass} bg-white`}
                    />
                  </div>
                ))}
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingSoapRow(null)}
                    className="px-3 py-1 rounded-full bg-[#F3F3FE] text-[11px] font-semibold text-[#5C5E68]"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={saveA}
                    className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#191B23] text-white text-[11px] font-semibold"
                  >
                    <Check className="w-3 h-3" />
                    <span>Save A</span>
                  </button>
                </div>
              </div>
            ) : diagnoses.length > 0 ? (
              <div className="space-y-1.5">
                {diagnoses.map((diag, idx) => (
                  <div
                    key={idx}
                    className="flex items-start justify-between gap-2 bg-[#F5F6FA] rounded-xl px-3 py-2"
                  >
                    <div className="min-w-0">
                      <p className="text-[13px] font-bold text-[#191B23]">{diag.name}</p>
                      {diag.notes && (
                        <p className="text-[11px] text-[#5C5E68] mt-0.5">{diag.notes}</p>
                      )}
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase shrink-0 ${
                        diag.diagnosis_type === 'confirmed'
                          ? 'bg-[#E6F7EE] text-[#0E5A36]'
                          : 'bg-[#FEF6D8] text-[#6E4B00]'
                      }`}
                    >
                      {diag.diagnosis_type || 'provisional'}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-[#8E92A0] italic">No diagnoses documented yet.</p>
            )}
          </div>

          {/* ROW 4: P — PLAN SUMMARY (Clinical Notes) */}
          <div className="py-3 last:pb-0 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="px-2 py-0.5 rounded-md bg-[#F3F3FE] text-[#495C95] text-[10px] font-extrabold tracking-wide">
                P · PLAN SUMMARY — CLINICAL NOTES
              </span>
              {!isApproved && editingSoapRow !== 'P' && (
                <button
                  type="button"
                  onClick={() => openSoapRowEditor('P')}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#5C5E68] hover:text-[#004AC6]"
                >
                  <Pencil className="w-3 h-3" />
                  <span>Edit</span>
                </button>
              )}
            </div>

            {editingSoapRow === 'P' ? (
              <div className="space-y-2 pt-1">
                <textarea
                  rows={3}
                  autoFocus
                  value={pNotes}
                  onChange={(e) => setPNotes(e.target.value)}
                  placeholder="Clinical management notes..."
                  className={`${inputClass} resize-y`}
                />
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingSoapRow(null)}
                    className="px-3 py-1 rounded-full bg-[#F3F3FE] text-[11px] font-semibold text-[#5C5E68]"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={saveP}
                    className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#191B23] text-white text-[11px] font-semibold"
                  >
                    <Check className="w-3 h-3" />
                    <span>Save P</span>
                  </button>
                </div>
              </div>
            ) : (
              <p className="text-[12px] text-[#191B23] leading-relaxed whitespace-pre-wrap bg-[#F5F6FA] rounded-xl px-3 py-2.5">
                {clinicalNotes || (
                  <span className="text-[#8E92A0] italic">No clinical notes yet.</span>
                )}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* ============================================================
          SECTION 2: SEPARATE TREATMENT PLAN (Medications & Follow-up)
         ============================================================ */}
      <div className="card-elevated p-4 space-y-3.5">
        <div className="flex items-center justify-between gap-2 pb-2.5 divider-dashed">
          <div>
            <h2 className="text-[15px] font-bold text-[#191B23] leading-tight">Treatment Plan</h2>
            <p className="text-[11px] text-[#5C5E68]">
              {medications.length} {medications.length === 1 ? 'medication' : 'medications'}
              {followUp.duration ? ` · Follow-up in ${followUp.duration}` : ''}
            </p>
          </div>
          {!isApproved && !addingMed && (
            <button
              type="button"
              onClick={() => {
                setEditingMedIdx(null);
                setAddingMed(true);
              }}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#2563EB] hover:bg-[#004AC6] text-white text-[11px] font-semibold shadow-xs transition-colors shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Medication</span>
            </button>
          )}
        </div>

        {/* TOP-ANCHORED Add Medication Form (no scrolling past existing cards!) */}
        {addingMed && !isApproved && (
          <form
            onSubmit={handleAddMedication}
            className="rounded-2xl bg-[#E8F1FF]/60 border border-[#2563EB]/25 p-3 space-y-2"
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-[#003EA8] uppercase tracking-wide">
                New Medication
              </span>
              <button
                type="button"
                onClick={() => setAddingMed(false)}
                className="text-[#5C5E68] hover:text-[#191B23]"
                aria-label="Cancel add medication"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              type="text"
              required
              autoFocus
              placeholder="Medication name (e.g. Paracetamol)"
              value={newMed.name}
              onChange={(e) => setNewMed({ ...newMed, name: e.target.value })}
              className={`${inputClass} bg-white`}
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                placeholder="Dosage (e.g. 500mg)"
                value={newMed.dosage}
                onChange={(e) => setNewMed({ ...newMed, dosage: e.target.value })}
                className={`${inputClass} bg-white`}
              />
              <input
                type="text"
                placeholder="Frequency (e.g. Twice daily)"
                value={newMed.frequency}
                onChange={(e) => setNewMed({ ...newMed, frequency: e.target.value })}
                className={`${inputClass} bg-white`}
              />
            </div>
            <input
              type="text"
              placeholder="Instructions (e.g. After meals for 5 days)"
              value={newMed.instructions}
              onChange={(e) => setNewMed({ ...newMed, instructions: e.target.value })}
              className={`${inputClass} bg-white`}
            />
            <div className="flex items-center justify-end gap-2 pt-0.5">
              <button
                type="button"
                onClick={() => setAddingMed(false)}
                className="px-3 py-1.5 rounded-full bg-white text-[11px] font-semibold text-[#5C5E68]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full bg-[#191B23] text-white text-[11px] font-semibold"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Add to Plan</span>
              </button>
            </div>
          </form>
        )}

        {/* Medications List (each card independently editable inline) */}
        <div className="space-y-2">
          {medications.length === 0 && !addingMed && (
            <p className="text-xs text-[#8E92A0] italic">
              No medications added yet. Tap <strong>+ Add Medication</strong> above.
            </p>
          )}
          {medications.map((med, idx) =>
            editingMedIdx === idx && !isApproved ? (
              <div
                key={idx}
                className="rounded-2xl bg-[#F5F6FA] border border-[#2563EB]/30 p-3 space-y-2"
              >
                <input
                  type="text"
                  autoFocus
                  placeholder="Medication name"
                  value={editMedBuf.name}
                  onChange={(e) => setEditMedBuf({ ...editMedBuf, name: e.target.value })}
                  className={`${inputClass} bg-white`}
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    placeholder="Dosage"
                    value={editMedBuf.dosage}
                    onChange={(e) => setEditMedBuf({ ...editMedBuf, dosage: e.target.value })}
                    className={`${inputClass} bg-white`}
                  />
                  <input
                    type="text"
                    placeholder="Frequency"
                    value={editMedBuf.frequency}
                    onChange={(e) => setEditMedBuf({ ...editMedBuf, frequency: e.target.value })}
                    className={`${inputClass} bg-white`}
                  />
                </div>
                <input
                  type="text"
                  placeholder="Instructions"
                  value={editMedBuf.instructions}
                  onChange={(e) => setEditMedBuf({ ...editMedBuf, instructions: e.target.value })}
                  className={`${inputClass} bg-white`}
                />
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingMedIdx(null)}
                    className="px-3 py-1 rounded-full bg-white text-[11px] font-semibold text-[#5C5E68]"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => saveEditMed(idx)}
                    className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#191B23] text-white text-[11px] font-semibold"
                  >
                    <Check className="w-3 h-3" />
                    <span>Save</span>
                  </button>
                </div>
              </div>
            ) : (
              <div
                key={idx}
                className="flex items-start justify-between gap-2.5 bg-[#F5F6FA] rounded-xl px-3 py-2.5"
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <Pill className="w-4 h-4 text-[#004AC6] shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <p className="text-[13px] font-bold text-[#191B23] leading-snug">
                      {med.name}{' '}
                      {med.dosage && (
                        <span className="font-semibold text-[#004AC6]">{med.dosage}</span>
                      )}
                    </p>
                    <p className="text-[11px] text-[#5C5E68] mt-0.5">
                      {[med.frequency, med.instructions].filter(Boolean).join(' · ') ||
                        'As directed'}
                    </p>
                  </div>
                </div>
                {!isApproved && (
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => startEditMed(idx)}
                      aria-label={`Edit ${med.name}`}
                      className="p-1.5 rounded-full text-[#5C5E68] hover:text-[#004AC6] hover:bg-white transition-colors"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteMed(idx)}
                      aria-label={`Remove ${med.name}`}
                      className="p-1.5 rounded-full text-[#5C5E68] hover:text-[#93000A] hover:bg-white transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            )
          )}
        </div>

        {/* Follow-up Sub-row */}
        <div className="pt-2 border-t border-dashed border-[#E2E4EF]">
          {editingFollowUp && !isApproved ? (
            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  autoFocus
                  placeholder="Timeline (e.g. 2 weeks)"
                  value={followUpBuf.duration}
                  onChange={(e) => setFollowUpBuf({ ...followUpBuf, duration: e.target.value })}
                  className={inputClass}
                />
                <input
                  type="text"
                  placeholder="Reason (e.g. Repeat CBC)"
                  value={followUpBuf.reason}
                  onChange={(e) => setFollowUpBuf({ ...followUpBuf, reason: e.target.value })}
                  className={inputClass}
                />
              </div>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingFollowUp(false)}
                  className="px-3 py-1 rounded-full bg-[#F3F3FE] text-[11px] font-semibold text-[#5C5E68]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={saveFollowUp}
                  className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#191B23] text-white text-[11px] font-semibold"
                >
                  <Check className="w-3 h-3" />
                  <span>Save Follow-up</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2 bg-[#E8F1FF]/55 rounded-xl px-3 py-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <Calendar className="w-4 h-4 text-[#004AC6] shrink-0" />
                <div className="min-w-0">
                  <p className="text-[12px] font-bold text-[#191B23]">
                    Follow-up: {followUp.duration || 'Not set'}
                  </p>
                  {followUp.reason && (
                    <p className="text-[11px] text-[#5C5E68] truncate">{followUp.reason}</p>
                  )}
                </div>
              </div>
              {!isApproved && (
                <button
                  type="button"
                  onClick={openFollowUpEditor}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white text-[11px] font-semibold text-[#004AC6] hover:bg-[#E8F1FF] shrink-0"
                >
                  <Pencil className="w-3 h-3" />
                  <span>Edit</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Clinical Completeness Checklist */}
      {completenessPrompts.length > 0 && (
        <div className="rounded-2xl bg-[#FEF6D8]/80 px-4 py-3 space-y-1.5">
          <div className="flex items-center gap-1.5 text-[#6E4B00]">
            <ClipboardCheck className="w-4 h-4 shrink-0" />
            <span className="text-[11px] font-bold uppercase tracking-wide">
              Documentation Check
            </span>
          </div>
          <ul className="space-y-1 text-[11px] text-[#6E4B00] list-disc pl-4">
            {completenessPrompts.map((p, i) => (
              <li key={i}>{p.message}</li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
