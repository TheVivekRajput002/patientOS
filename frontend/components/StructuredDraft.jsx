'use client';

import { useState } from 'react';

export default function StructuredDraft({ draftData, isApproved, onEditCard }) {
  const [transcriptOpen, setTranscriptOpen] = useState(false);

  const rawTranscript = draftData?.raw_transcript || 'No consultation recording transcribed yet. Click "Start Consultation Recording" or "Run Demo" above.';
  const patientDetails = draftData?.patient_details || {};
  const symptoms = draftData?.symptoms || [];
  const diagnoses = draftData?.diagnoses || [];
  const medications = draftData?.medications || [];
  const followUp = draftData?.follow_up || {};
  const clinicalNotes = draftData?.clinical_notes || '';
  const completenessPrompts = draftData?.completeness_prompts || [];

  return (
    <section className="space-y-3">
      {/* Section Title & Status Badge */}
      <div className="flex items-center justify-between">
        <h2 className="text-base font-bold text-slate-900 flex items-center space-x-2">
          <span className="material-symbols-outlined text-blue-600">psychology</span>
          <span>AI Structured Draft</span>
        </h2>
        <span
          className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
            isApproved
              ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
              : draftData
              ? 'bg-blue-100 text-blue-800 border-blue-200'
              : 'bg-amber-100 text-amber-800 border-amber-200'
          }`}
        >
          {isApproved ? 'Approved' : draftData ? 'Draft Ready' : 'Draft'}
        </span>
      </div>

      {/* Raw Transcript Box (Collapsible) */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-soft overflow-hidden">
        <button
          onClick={() => setTranscriptOpen(!transcriptOpen)}
          className="w-full px-4 py-2.5 bg-slate-50 font-bold text-xs text-slate-700 flex items-center justify-between hover:bg-slate-100"
        >
          <span className="flex items-center space-x-1.5">
            <span className="material-symbols-outlined text-sm text-blue-600">description</span>
            <span>Raw Transcript</span>
          </span>
          <span className="material-symbols-outlined text-sm">
            {transcriptOpen ? 'expand_less' : 'expand_more'}
          </span>
        </button>

        {transcriptOpen && (
          <div className="p-3 text-xs font-mono bg-slate-900 text-emerald-400 leading-relaxed whitespace-pre-wrap max-h-48 overflow-y-auto">
            {rawTranscript}
          </div>
        )}
      </div>

      {/* Clinical Grid */}
      <div className="space-y-3">
        {/* Patient Demographics Card */}
        <div className="bg-white rounded-xl p-4 border border-slate-200/80 shadow-soft relative group hover:border-blue-500/40 transition-colors">
          <div className="flex items-center justify-between mb-3 border-b border-slate-100 pb-2">
            <div className="flex items-center space-x-2 text-slate-500">
              <span className="material-symbols-outlined text-base text-blue-600">person</span>
              <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                Patient Demographics
              </span>
            </div>
            <button
              onClick={() => onEditCard('Patient Demographics')}
              className="text-slate-400 hover:text-blue-600 transition-colors"
            >
              <span className="material-symbols-outlined text-sm">edit</span>
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="bg-slate-50 p-2.5 rounded-lg border border-slate-100">
              <span className="text-[10px] font-bold text-slate-400 uppercase block">Patient Name</span>
              <span className="font-bold text-slate-800">{patientDetails.name || 'Not Specified'}</span>
            </div>
            <div className="bg-slate-50 p-2.5 rounded-lg border border-slate-100">
              <span className="text-[10px] font-bold text-slate-400 uppercase block">Age / Gender</span>
              <span className="font-bold text-slate-800">
                {patientDetails.age ? `${patientDetails.age} yrs` : 'N/A'}
                {patientDetails.gender ? ` • ${patientDetails.gender}` : ''}
              </span>
            </div>
            <div className="bg-slate-50 p-2.5 rounded-lg border border-slate-100">
              <span className="text-[10px] font-bold text-slate-400 uppercase block">Height</span>
              <span className="font-bold text-slate-800">
                {patientDetails.height_cm ? `${patientDetails.height_cm} cm` : 'Not recorded'}
              </span>
            </div>
            <div className="bg-slate-50 p-2.5 rounded-lg border border-slate-100">
              <span className="text-[10px] font-bold text-slate-400 uppercase block">Weight</span>
              <span className="font-bold text-slate-800">
                {patientDetails.weight_kg ? `${patientDetails.weight_kg} kg` : 'Not recorded'}
              </span>
            </div>
          </div>
        </div>
        {/* Symptoms Card */}
        <div className="bg-white rounded-xl p-4 border border-slate-200/80 shadow-soft relative group hover:border-blue-500/40 transition-colors">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center space-x-2 text-slate-500">
              <span className="material-symbols-outlined text-base text-blue-600">sick</span>
              <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                Symptoms
              </span>
            </div>
            <button
              onClick={() => onEditCard('Symptoms')}
              className="text-slate-400 hover:text-blue-600 transition-colors"
            >
              <span className="material-symbols-outlined text-sm">edit</span>
            </button>
          </div>
          <div className="text-xs text-slate-700 space-y-1.5">
            {symptoms.length > 0 ? (
              symptoms.map((s, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between bg-slate-50 p-2 rounded-lg border border-slate-100"
                >
                  <span className="font-medium text-slate-800">{s.name}</span>
                  <span className="bg-red-100 text-red-700 px-2 py-0.5 rounded text-[10px] font-semibold">
                    {s.duration || s.severity || 'Active'}
                  </span>
                </div>
              ))
            ) : (
              <p className="text-slate-400 italic">No symptoms recorded yet.</p>
            )}
          </div>
        </div>

        {/* Assessment Card */}
        <div className="bg-white rounded-xl p-4 border border-slate-200/80 shadow-soft relative group hover:border-blue-500/40 transition-colors">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center space-x-2 text-slate-500">
              <span className="material-symbols-outlined text-base text-blue-600">stethoscope</span>
              <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                Assessment / Diagnoses
              </span>
            </div>
            <button
              onClick={() => onEditCard('Assessment')}
              className="text-slate-400 hover:text-blue-600 transition-colors"
            >
              <span className="material-symbols-outlined text-sm">edit</span>
            </button>
          </div>
          <div className="text-xs space-y-1.5">
            {diagnoses.length > 0 ? (
              diagnoses.map((d, idx) => (
                <div
                  key={idx}
                  className="p-2.5 bg-blue-50/70 rounded-lg border border-blue-100 flex items-center justify-between"
                >
                  <div>
                    <p className="font-bold text-blue-700 text-xs">{d.name}</p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {d.notes || 'Clinical diagnosis'}
                    </p>
                  </div>
                  <span className="bg-blue-600 text-white text-[10px] font-bold px-2 py-0.5 rounded-full capitalize">
                    {d.diagnosis_type || 'Confirmed'}
                  </span>
                </div>
              ))
            ) : (
              <p className="text-slate-400 italic">No diagnoses recorded yet.</p>
            )}
          </div>
        </div>

        {/* Prescribed Medications Card */}
        <div className="bg-white rounded-xl p-4 border border-slate-200/80 shadow-soft relative group hover:border-blue-500/40 transition-colors">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center space-x-2 text-slate-500">
              <span className="material-symbols-outlined text-base text-blue-600">pill</span>
              <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                Prescribed Medications
              </span>
            </div>
            <button
              onClick={() => onEditCard('Medications')}
              className="text-slate-400 hover:text-blue-600 transition-colors"
            >
              <span className="material-symbols-outlined text-sm">edit</span>
            </button>
          </div>
          <div className="space-y-1.5 text-xs">
            {medications.length > 0 ? (
              medications.map((m, idx) => (
                <div
                  key={idx}
                  className="bg-emerald-50/60 border border-emerald-100 p-2.5 rounded-lg flex justify-between items-center"
                >
                  <div>
                    <p className="font-bold text-slate-800">
                      {m.name} {m.dosage ? `(${m.dosage})` : ''}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {m.frequency || ''} {m.duration ? `• ${m.duration}` : ''}{' '}
                      {m.instructions ? `• ${m.instructions}` : ''}
                    </p>
                  </div>
                  <span className="bg-emerald-600 text-white px-2 py-0.5 rounded-full text-[10px] font-bold">
                    New
                  </span>
                </div>
              ))
            ) : (
              <p className="text-slate-400 italic">No medications prescribed yet.</p>
            )}
          </div>
        </div>

        {/* Follow-Up Card */}
        <div className="bg-white rounded-xl p-4 border border-slate-200/80 shadow-soft relative group hover:border-blue-500/40 transition-colors">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center space-x-2 text-slate-500">
              <span className="material-symbols-outlined text-base text-blue-600">event_repeat</span>
              <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                Follow-Up Recommendation
              </span>
            </div>
          </div>
          <div className="text-xs bg-slate-50 p-2.5 rounded-lg border border-slate-100 flex items-center justify-between">
            <div>
              <p className="font-bold text-slate-800">
                In {followUp.duration || '2 weeks'}
              </p>
              <p className="text-[11px] text-slate-500">
                {followUp.reason || 'Follow-up consultation'}
              </p>
            </div>
            <span className="material-symbols-outlined text-blue-600 text-xl">calendar_month</span>
          </div>
        </div>

        {/* Clinical SOAP Notes */}
        <div className="bg-white rounded-xl p-4 border border-slate-200/80 shadow-soft relative group hover:border-blue-500/40 transition-colors">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center space-x-2 text-slate-500">
              <span className="material-symbols-outlined text-base text-blue-600">notes</span>
              <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                Clinical SOAP Notes
              </span>
            </div>
          </div>
          <div className="text-xs text-slate-700 leading-relaxed bg-slate-50 p-3 rounded-lg border border-slate-100 whitespace-pre-wrap">
            {clinicalNotes || 'SOAP clinical notes will appear here.'}
          </div>
        </div>

        {/* Patient-Friendly Summary (Dual View Preview) */}
        <div className="bg-emerald-50/70 rounded-xl p-4 border border-emerald-200 shadow-soft">
          <div className="flex items-center space-x-2 text-emerald-800 mb-2">
            <span className="material-symbols-outlined text-base text-emerald-600">volunteer_activism</span>
            <span className="text-xs font-bold uppercase tracking-wider">
              Patient-Friendly Summary (Patient View)
            </span>
          </div>
          <p className="text-xs text-emerald-950 leading-relaxed">
            {draftData?.patient_summary || 'A simplified patient-friendly explanation will be generated alongside the clinical draft.'}
          </p>
        </div>

        {/* Documentation Completeness Check (PRD Section 15) */}
        <div className="bg-amber-50/80 border border-amber-200 rounded-xl p-3.5 shadow-soft space-y-1.5">
          <div className="flex items-center space-x-1.5 text-amber-800">
            <span className="material-symbols-outlined text-base text-amber-600">fact_check</span>
            <span className="text-xs font-bold uppercase tracking-wider">
              Documentation Completeness Check
            </span>
          </div>
          <div className="text-[11px] text-amber-900 space-y-1">
            {completenessPrompts.length > 0 ? (
              completenessPrompts.map((cp, idx) => (
                <div key={idx} className="flex items-start space-x-1">
                  <span className="text-amber-600">•</span>
                  <span>{cp.message}</span>
                </div>
              ))
            ) : (
              <div className="text-emerald-700">
                ✓ All core documentation fields satisfied.
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
