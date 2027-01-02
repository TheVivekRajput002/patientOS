'use client';

import { useEffect, useState } from 'react';
import { Bell, Search, ChevronRight, UserPlus, Layers, ClockAlert } from 'lucide-react';
import { apiRequest } from '@/lib/api';

const FILTER_CHIPS = ['All', 'Review Flag', 'Drafts', 'Approved'];

function getInitials(name) {
  if (!name) return 'PT';
  const cleaned = name.replace(/^(mr\.|mrs\.|ms\.|dr\.)\s+/i, '').trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return (parts[0] || 'PT').slice(0, 2).toUpperCase();
}

export default function HomeView({
  role = 'doctor',
  onSelectPatient,
  onOpenUpload,
  onOpenNotifications,
  onOpenAnalytics,
  onOpenConsultation,
  onOpenPatientsDirectory,
}) {
  const [patients, setPatients] = useState([]);
  const [summary, setSummary] = useState({
    patients_count: 0,
    consultations_total: 0,
    approved_count: 0,
    drafts_count: 0,
    reports_count: 0,
    attention_flags_count: 0,
    weekly_bars: [0, 0, 0, 0, 0],
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState('');
  const [activeFilter, setActiveFilter] = useState('All');

  useEffect(() => {
    let active = true;
    const loadLiveHome = async () => {
      setLoading(true);
      setError(null);
      try {
        const [patRes, sumRes] = await Promise.all([
          apiRequest('/api/patients', { role }),
          apiRequest('/api/patients/summary/dashboard', { role }),
        ]);
        if (active) {
          setPatients(patRes.patients || []);
          setSummary(sumRes);
        }
      } catch (err) {
        if (active) {
          setError(err.message || 'Unable to reach PatientOS backend.');
          setPatients([]);
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    loadLiveHome();
    return () => {
      active = false;
    };
  }, [role]);

  const enrichedPatients = patients.map((p) => {
    const lm = p.latest_metric;
    const lr = p.latest_report;
    let badge = 'No Records';
    if (p.drafts_count > 0) badge = 'Draft';
    else if (p.flagged_count > 0 || (lm && (lm.flag_status === 'low' || lm.flag_status === 'high')))
      badge = 'Review Flag';
    else if (p.approved_count > 0) badge = 'Approved';
    else if (lr) badge = 'Report Added';

    const subtitleParts = [];
    if (lr?.document_type) subtitleParts.push(lr.document_type);
    if (lr?.uploader_role === 'patient-uploaded') subtitleParts.push('Patient-Uploaded');
    else if (lr?.uploader_role === 'doctor') subtitleParts.push('Doctor Upload');
    if (!subtitleParts.length && p.drafts_count > 0) subtitleParts.push('AI Draft Pending');
    if (!subtitleParts.length) {
      subtitleParts.push(`${p.age ? `${p.age}y` : 'Age N/A'} · ${p.gender || 'N/A'}`);
    }

    return {
      ...p,
      _initials: getInitials(p.full_name),
      _subtitle: subtitleParts.join(' · '),
      _value: lm ? `${lm.value} ${lm.unit || ''}`.trim() : '—',
      _badge: badge,
      _date: lm?.measured_at || lr?.report_date || (p.updated_at ? p.updated_at.slice(0, 10) : ''),
    };
  });

  const filtered = enrichedPatients.filter((p) => {
    const matchesSearch =
      !search.trim() ||
      (p.full_name || '').toLowerCase().includes(search.toLowerCase()) ||
      (p.id || '').toLowerCase().includes(search.toLowerCase());
    if (!matchesSearch) return false;
    if (activeFilter === 'All') return true;
    if (activeFilter === 'Review Flag') return p._badge === 'Review Flag';
    if (activeFilter === 'Drafts') return p._badge === 'Draft';
    if (activeFilter === 'Approved') return p._badge === 'Approved';
    return true;
  });

  const badgeStyle = (badge) => {
    if (badge === 'Review Flag') return 'bg-[#FEF6D8] text-[#6E4B00]';
    if (badge === 'Draft') return 'bg-[#E8F1FF] text-[#003EA8]';
    if (badge === 'Approved') return 'bg-[#E6F7EE] text-[#0E5A36]';
    if (badge === 'Report Added') return 'bg-[#F3F3FE] text-[#495C95]';
    return 'bg-[#EDEDF9] text-[#5C5E68]';
  };

  const totalRecords = (summary.consultations_total || 0) + (summary.reports_count || 0);
  const approvedPct = totalRecords > 0 ? Math.round(((summary.approved_count || 0) / totalRecords) * 100) : 0;
  const draftsPct = totalRecords > 0 ? Math.round(((summary.drafts_count || 0) / totalRecords) * 100) : 0;
  const reportsPct = totalRecords > 0 ? Math.max(0, 100 - approvedPct - draftsPct) : 0;
  const selfPatient = role === 'patient' ? patients[0] || null : null;

  return (
    <div className="space-y-4">
      {/* Top Account-Scoped Header */}
      <div className="flex items-center justify-between pt-1">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-full bg-gradient-to-br from-[#2563EB] to-[#495C95] text-white font-bold text-sm flex items-center justify-center shadow-sm">
            {role === 'doctor' ? 'DR' : 'PT'}
          </div>
          <div>
            <span className="inline-block px-2 py-0.5 rounded-full bg-[#EDEDF9] text-[#5C5E68] text-[9px] font-bold uppercase tracking-wide">
              {role === 'doctor' ? 'Account-Wide · All Patients' : 'Personal Account'}
            </span>
            <h1 className="text-[18px] md:text-[22px] font-bold text-[#191B23] leading-tight mt-0.5">
              {role === 'doctor' ? 'Clinician Dashboard' : 'My Health Portal'}
            </h1>
          </div>
        </div>
        <button
          type="button"
          onClick={onOpenNotifications}
          aria-label="Notifications and Settings"
          className="relative w-11 h-11 rounded-full bg-white shadow-[0_4px_14px_rgba(25,27,35,0.06)] flex items-center justify-center text-[#191B23] hover:bg-[#F3F3FE] transition-colors"
        >
          <Bell className="w-5 h-5" />
          {summary.attention_flags_count > 0 && (
            <span className="absolute top-2.5 right-2.5 w-2 h-2 rounded-full bg-[#2563EB] ring-2 ring-white" />
          )}
        </button>
      </div>

      {/* Rounded Search Pill + Filter Chips (side-by-side on desktop) */}
      {role === 'doctor' && (
        <div className="flex flex-col lg:flex-row lg:items-center gap-3">
          <div className="relative flex-1">
            <Search className="w-[18px] h-[18px] absolute left-4 top-1/2 -translate-y-1/2 text-[#5C5E68]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search patients by name or ID..."
              className="w-full bg-white rounded-full pl-11 pr-4 py-3 text-[13px] text-[#191B23] placeholder:text-[#8E92A0] shadow-[0_2px_12px_rgba(25,27,35,0.04)] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30"
            />
          </div>

          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
            {FILTER_CHIPS.map((chip) => {
              const active = activeFilter === chip;
              return (
                <button
                  key={chip}
                  type="button"
                  onClick={() => setActiveFilter(chip)}
                  className={`px-4 py-2 rounded-full text-[12px] font-semibold whitespace-nowrap transition-all ${
                    active
                      ? 'bg-[#2563EB] text-white shadow-[0_4px_12px_rgba(37,99,235,0.28)]'
                      : 'bg-[#EDEDF9] text-[#5C5E68] hover:text-[#191B23]'
                  }`}
                >
                  {chip}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {error && (
        <div className="px-3.5 py-2.5 rounded-2xl bg-[#FFDAD6] text-[#93000A] text-xs">
          Backend error: {error}
        </div>
      )}

      {/* Account-Wide Aggregate Summary Cards (matched height, clean composition bar) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <button
          type="button"
          onClick={() =>
            role === 'patient' && selfPatient
              ? onSelectPatient?.(selfPatient)
              : onOpenConsultation?.()
          }
          className="card-elevated p-5 text-left hover:translate-y-[-1px] hover:shadow-[0_8px_24px_rgba(25,27,35,0.07)] transition-all flex flex-col justify-between"
        >
          <div>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#E8F1FF] text-[#004AC6] flex items-center justify-center shrink-0">
                  <Layers className="w-4 h-4" />
                </div>
                <div>
                  <span className="text-[14px] font-bold text-[#191B23] block leading-tight">
                    All Records
                  </span>
                  <span className="text-[11px] text-[#5C5E68]">
                    {role === 'doctor' ? 'Total across all patients' : 'Your records'}
                  </span>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-[#5C5E68] shrink-0" />
            </div>

            <div className="flex items-baseline gap-2 mt-3.5">
              <span className="text-[28px] font-extrabold text-[#191B23] tracking-tight leading-none font-mono">
                {totalRecords}
              </span>
              <span className="px-2 py-0.5 rounded-full bg-[#E6F7EE] text-[#0E5A36] text-[11px] font-semibold">
                {summary.approved_count} approved
              </span>
            </div>

            {/* Proportional Record Composition Bar */}
            <div className="mt-3.5 space-y-1.5">
              <div className="h-2.5 w-full rounded-full bg-[#EDEDF9] overflow-hidden flex gap-0.5">
                {totalRecords > 0 ? (
                  <>
                    {summary.approved_count > 0 && (
                      <div
                        className="h-full bg-[#147A4B] rounded-l-full transition-all"
                        style={{ width: `${Math.max(8, approvedPct)}%` }}
                        title={`Approved: ${summary.approved_count}`}
                      />
                    )}
                    {summary.drafts_count > 0 && (
                      <div
                        className="h-full bg-[#2563EB] transition-all"
                        style={{ width: `${Math.max(8, draftsPct)}%` }}
                        title={`Drafts: ${summary.drafts_count}`}
                      />
                    )}
                    {summary.reports_count > 0 && (
                      <div
                        className="h-full bg-[#7C88B8] rounded-r-full transition-all"
                        style={{ width: `${Math.max(8, reportsPct)}%` }}
                        title={`Lab Reports: ${summary.reports_count}`}
                      />
                    )}
                  </>
                ) : (
                  <div className="h-full w-full bg-[#EDEDF9]" />
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 text-[11px] text-[#5C5E68] mt-3 pt-2.5 border-t border-dashed border-[#E2E4EF]">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#147A4B]" />
              <span>{summary.approved_count} Approved</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#2563EB]" />
              <span>{summary.drafts_count} Drafts</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#7C88B8]" />
              <span>{summary.reports_count} Labs</span>
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() =>
            role === 'patient' && selfPatient
              ? onSelectPatient?.(selfPatient)
              : onOpenAnalytics?.()
          }
          className="card-elevated p-5 text-left hover:translate-y-[-1px] hover:shadow-[0_8px_24px_rgba(25,27,35,0.07)] transition-all flex flex-col justify-between"
        >
          <div>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#FEF6D8] text-[#6E4B00] flex items-center justify-center shrink-0">
                  <ClockAlert className="w-4 h-4" />
                </div>
                <div>
                  <span className="text-[14px] font-bold text-[#191B23] block leading-tight">
                    Needs Review
                  </span>
                  <span className="text-[11px] text-[#5C5E68]">
                    {role === 'doctor' ? 'All patients · Pending action' : 'Flags on your labs'}
                  </span>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-[#5C5E68] shrink-0" />
            </div>

            <div className="grid grid-cols-2 gap-2.5 mt-3.5">
              <div className="rounded-2xl bg-[#F5F6FA] px-3.5 py-2.5">
                <span className="text-[22px] font-extrabold text-[#191B23] font-mono leading-none block">
                  {summary.drafts_count}
                </span>
                <span className="text-[11px] text-[#5C5E68] mt-1 block">Unapproved Drafts</span>
              </div>
              <div className="rounded-2xl bg-[#FEF6D8]/60 px-3.5 py-2.5">
                <span className="text-[22px] font-extrabold text-[#9A6B00] font-mono leading-none block">
                  {summary.attention_flags_count}
                </span>
                <span className="text-[11px] text-[#6E4B00] mt-1 block">Attention Flags</span>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between text-[11px] text-[#5C5E68] mt-3 pt-2.5 border-t border-dashed border-[#E2E4EF]">
            <span>{summary.consultations_total} consultations total</span>
            <span>
              {summary.patients_count} {summary.patients_count === 1 ? 'patient' : 'patients'} active
            </span>
          </div>
        </button>
      </div>

      {/* Patients Section Header */}
      <div className="flex items-center justify-between pt-1">
        <div className="flex items-baseline gap-2">
          <h2 className="text-[16px] font-bold text-[#191B23]">
            {role === 'doctor' ? 'Select a Patient' : 'Your Record'}
          </h2>
          <span className="text-[12px] text-[#5C5E68]">{filtered.length}</span>
        </div>
        {role === 'doctor' && (
          <button
            type="button"
            onClick={onOpenPatientsDirectory}
            className="text-[12px] font-semibold text-[#004AC6] hover:underline"
          >
            + New / Manage
          </button>
        )}
      </div>

      {loading && (
        <div className="card-elevated p-5 text-center text-xs text-[#5C5E68]">
          Loading patient records...
        </div>
      )}

      {!loading && !error && filtered.length === 0 && (
        <div className="card-elevated p-6 text-center space-y-2">
          <UserPlus className="w-8 h-8 text-[#C3C6D7] mx-auto" />
          <p className="text-xs font-semibold text-[#191B23]">No matching patients found</p>
          {role === 'doctor' && (
            <button
              type="button"
              onClick={onOpenPatientsDirectory}
              className="px-4 py-2 rounded-full bg-[#191B23] text-white text-xs font-semibold"
            >
              Open Patients Directory
            </button>
          )}
        </div>
      )}

      {/* Live Patient Cards List — responsive 1 / 2 / 3 column grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
        {filtered.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => onSelectPatient?.(p)}
            className="w-full card-elevated p-4 text-left hover:shadow-[0_8px_24px_rgba(25,27,35,0.07)] transition-all flex flex-col justify-between"
          >
            <div className="flex items-center gap-3 pb-3 divider-dashed">
              <div className="w-11 h-11 rounded-full bg-[#E8F1FF] text-[#004AC6] font-bold text-[13px] flex items-center justify-center shrink-0">
                {p._initials}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-[15px] font-bold text-[#191B23] truncate">{p.full_name}</p>
                <p className="text-[12px] text-[#5C5E68] truncate">{p._subtitle}</p>
              </div>
              <span className="text-[13px] font-bold text-[#191B23] shrink-0 font-mono">
                {p._value}
              </span>
            </div>

            <div className="flex items-center justify-between pt-2.5 text-[11px]">
              <div className="flex items-center gap-2">
                <span className="text-[#5C5E68] font-medium font-mono">{p.id}</span>
                <span className={`px-2.5 py-0.5 rounded-full font-semibold ${badgeStyle(p._badge)}`}>
                  {p._badge}
                </span>
              </div>
              <span className="text-[#5C5E68]">{p._date}</span>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}
