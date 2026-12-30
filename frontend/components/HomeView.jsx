'use client';

import { useEffect, useState } from 'react';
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
  activePatientId,
  onSelectPatient,
  onOpenUpload,
  onOpenNotifications,
  onOpenAnalytics,
  onOpenConsultation,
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
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({ full_name: '', age: '', gender: 'Female', email: '', phone: '' });
  const [toast, setToast] = useState(null);

  const loadLiveHome = async (q = '') => {
    setLoading(true);
    setError(null);
    try {
      const qs = q ? `?search=${encodeURIComponent(q)}` : '';
      const [patRes, sumRes] = await Promise.all([
        apiRequest(`/api/patients${qs}`, { role }),
        apiRequest('/api/patients/summary/dashboard', { role }),
      ]);
      setPatients(patRes.patients || []);
      setSummary(sumRes);
    } catch (err) {
      setError(err.message || 'Unable to reach PatientOS backend.');
      setPatients([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLiveHome(search);
  }, [role]);

  const enrichedPatients = patients.map((p) => {
    const lm = p.latest_metric;
    const lr = p.latest_report;
    let badge = 'No Records';
    if (p.drafts_count > 0) badge = 'Draft';
    else if (p.flagged_count > 0 || (lm && (lm.flag_status === 'low' || lm.flag_status === 'high'))) badge = 'Review Flag';
    else if (p.approved_count > 0) badge = 'Approved';
    else if (lr) badge = 'Report Added';

    const subtitleParts = [];
    if (lr?.document_type) subtitleParts.push(lr.document_type);
    if (lr?.uploader_role === 'patient-uploaded') subtitleParts.push('Patient-Uploaded');
    else if (lr?.uploader_role === 'doctor') subtitleParts.push('Doctor Upload');
    if (!subtitleParts.length && p.drafts_count > 0) subtitleParts.push('AI Draft Pending');
    if (!subtitleParts.length) subtitleParts.push(`${p.age ? `${p.age}y` : 'Age N/A'} · ${p.gender || 'N/A'}`);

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

  const maxBar = Math.max(1, ...(summary.weekly_bars || [0]));

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!form.full_name.trim()) return;
    try {
      const res = await apiRequest('/api/patients', {
        method: 'POST',
        role,
        body: {
          full_name: form.full_name.trim(),
          age: form.age ? Number(form.age) : null,
          gender: form.gender || null,
          email: form.email || null,
          phone: form.phone || null,
        },
      });
      setToast(`Created ${res.patient.full_name} (Invite: ${res.patient.invite_code})`);
      setShowCreate(false);
      setForm({ full_name: '', age: '', gender: 'Female', email: '', phone: '' });
      await loadLiveHome(search);
      onSelectPatient?.(res.patient);
    } catch (err) {
      setToast(err.message);
    }
  };

  return (
    <div className="space-y-4">
      {/* Top Greeting Header */}
      <div className="flex items-center justify-between pt-1">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-full bg-gradient-to-br from-[#2563EB] to-[#495C95] text-white font-bold text-sm flex items-center justify-center shadow-sm">
            {role === 'doctor' ? 'DR' : 'PT'}
          </div>
          <div>
            <p className="text-[12px] text-[#5C5E68] leading-tight">Live Workspace</p>
            <h1 className="text-[17px] font-bold text-[#191B23] leading-tight">
              {role === 'doctor' ? 'Clinician Dashboard' : 'Patient Portal'}
            </h1>
          </div>
        </div>
        <button
          onClick={onOpenNotifications}
          aria-label="Notifications"
          className="relative w-11 h-11 rounded-full bg-white shadow-[0_4px_14px_rgba(25,27,35,0.06)] flex items-center justify-center text-[#191B23] hover:bg-[#F3F3FE] transition-colors"
        >
          <span className="material-symbols-outlined text-[21px]">notifications</span>
          {summary.attention_flags_count > 0 && (
            <span className="absolute top-2.5 right-2.5 w-2 h-2 rounded-full bg-[#2563EB] ring-2 ring-white" />
          )}
        </button>
      </div>

      {/* Rounded Search Pill */}
      <div className="relative">
        <span className="material-symbols-outlined absolute left-4 top-1/2 -translate-y-1/2 text-[#5C5E68] text-[20px]">
          search
        </span>
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search patients, IDs, or reports..."
          className="w-full bg-white rounded-full pl-11 pr-4 py-3 text-[13px] text-[#191B23] placeholder:text-[#8E92A0] shadow-[0_2px_12px_rgba(25,27,35,0.04)] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30"
        />
      </div>

      {/* Filter Pill Rail */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
        {FILTER_CHIPS.map((chip) => {
          const active = activeFilter === chip;
          return (
            <button
              key={chip}
              onClick={() => setActiveFilter(chip)}
              className={`px-4 py-1.5 rounded-full text-[12px] font-semibold whitespace-nowrap transition-all ${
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

      {toast && (
        <div className="px-3.5 py-2.5 rounded-2xl bg-[#E6F7EE] text-[#0E5A36] text-xs font-medium">
          {toast}
        </div>
      )}

      {error && (
        <div className="px-3.5 py-2.5 rounded-2xl bg-[#FFDAD6] text-[#93000A] text-xs">
          Backend error: {error}
        </div>
      )}

      {/* Live Summary Dual Metric Cards */}
      <div className="grid grid-cols-2 gap-3">
        <button
          onClick={onOpenConsultation}
          className="card-elevated p-4 text-left hover:translate-y-[-1px] transition-transform"
        >
          <div className="flex items-center justify-between">
            <span className="text-[14px] font-bold text-[#191B23]">Records</span>
            <span className="material-symbols-outlined text-[16px] text-[#5C5E68]">chevron_right</span>
          </div>
          <p className="text-[11px] text-[#5C5E68] mt-0.5">Consults &amp; reports</p>
          <div className="flex items-baseline gap-1.5 mt-2">
            <span className="text-[24px] font-extrabold text-[#191B23] tracking-tight">
              {summary.consultations_total + summary.reports_count}
            </span>
            <span className="text-[11px] font-bold text-[#147A4B]">
              {summary.approved_count} approved
            </span>
          </div>
          <div className="flex items-end gap-1.5 h-8 mt-2.5">
            {(summary.weekly_bars || [0, 0, 0, 0, 0]).map((val, i) => {
              const pct = val === 0 ? 14 : Math.max(22, Math.round((val / maxBar) * 100));
              return (
                <div
                  key={i}
                  className={`flex-1 rounded-md ${val === maxBar && val > 0 ? 'bg-[#2563EB]' : 'bg-[#EDEDF9]'}`}
                  style={{ height: `${pct}%` }}
                />
              );
            })}
          </div>
        </button>

        <button
          onClick={onOpenAnalytics}
          className="card-elevated p-4 text-left hover:translate-y-[-1px] transition-transform"
        >
          <div className="flex items-center justify-between">
            <span className="text-[14px] font-bold text-[#191B23]">Awaiting</span>
            <span className="material-symbols-outlined text-[16px] text-[#5C5E68]">chevron_right</span>
          </div>
          <p className="text-[11px] text-[#5C5E68] mt-0.5">Live DB status</p>
          <div className="flex items-center gap-3 mt-2">
            <div className="flex items-baseline gap-1">
              <span className="text-[22px] font-extrabold text-[#191B23]">{summary.drafts_count}</span>
              <span className="text-[10px] text-[#5C5E68]">Drafts</span>
            </div>
            <div className="flex items-baseline gap-1">
              <span className="text-[22px] font-extrabold text-[#9A6B00]">{summary.attention_flags_count}</span>
              <span className="text-[10px] text-[#5C5E68]">Flags</span>
            </div>
          </div>
          <div className="flex items-center justify-between text-[10px] text-[#5C5E68] mt-3 pt-2 border-t border-dashed border-[#E2E4EF]">
            <span>{summary.reports_count} reports</span>
            <span>{summary.patients_count} patients</span>
          </div>
        </button>
      </div>

      {/* Patients Section Header */}
      <div className="flex items-center justify-between pt-1">
        <div className="flex items-baseline gap-2">
          <h2 className="text-[16px] font-bold text-[#191B23]">Patients</h2>
          <span className="text-[12px] text-[#5C5E68]">{filtered.length} Live</span>
        </div>
        <div className="flex items-center gap-3">
          {role === 'doctor' && (
            <button
              onClick={() => setShowCreate(!showCreate)}
              className="text-[12px] font-semibold text-[#5C5E68] hover:text-[#191B23]"
            >
              {showCreate ? 'Cancel' : '+ New'}
            </button>
          )}
          <button
            onClick={onOpenUpload}
            className="flex items-center gap-1 text-[12px] font-semibold text-[#004AC6] hover:underline"
          >
            <span className="material-symbols-outlined text-[15px]">upload_file</span>
            <span>Upload Report</span>
          </button>
        </div>
      </div>

      {/* Inline Create Patient Form */}
      {showCreate && role === 'doctor' && (
        <form onSubmit={handleCreate} className="card-elevated p-4 space-y-2.5">
          <input
            type="text"
            required
            placeholder="Patient full name"
            value={form.full_name}
            onChange={(e) => setForm({ ...form, full_name: e.target.value })}
            className="w-full bg-[#F3F3FE] rounded-xl px-3 py-2 text-xs text-[#191B23] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              placeholder="Age"
              value={form.age}
              onChange={(e) => setForm({ ...form, age: e.target.value })}
              className="w-full bg-[#F3F3FE] rounded-xl px-3 py-2 text-xs"
            />
            <select
              value={form.gender}
              onChange={(e) => setForm({ ...form, gender: e.target.value })}
              className="w-full bg-[#F3F3FE] rounded-xl px-3 py-2 text-xs"
            >
              <option>Female</option>
              <option>Male</option>
              <option>Other</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input
              type="email"
              placeholder="Email (optional)"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="w-full bg-[#F3F3FE] rounded-xl px-3 py-2 text-xs"
            />
            <input
              type="text"
              placeholder="Phone (optional)"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="w-full bg-[#F3F3FE] rounded-xl px-3 py-2 text-xs"
            />
          </div>
          <button
            type="submit"
            className="w-full py-2.5 rounded-full bg-[#191B23] text-white text-xs font-semibold hover:opacity-90"
          >
            Create Patient Profile
          </button>
        </form>
      )}

      {loading && (
        <div className="card-elevated p-5 text-center text-xs text-[#5C5E68]">
          Loading live patient records...
        </div>
      )}

      {!loading && !error && filtered.length === 0 && (
        <div className="card-elevated p-6 text-center space-y-1">
          <span className="material-symbols-outlined text-3xl text-[#C3C6D7]">person_add</span>
          <p className="text-xs font-semibold text-[#191B23]">No matching patients found</p>
          <p className="text-[11px] text-[#5C5E68]">
            Use <strong>+ New</strong> to create a live patient record.
          </p>
        </div>
      )}

      {/* Live Patient Cards List */}
      <div className="space-y-3">
        {filtered.map((p) => {
          const isActive = p.id === activePatientId;
          return (
            <button
              key={p.id}
              onClick={() => onSelectPatient?.(p)}
              className={`w-full card-elevated p-4 text-left transition-all ${
                isActive ? 'ring-2 ring-[#2563EB]/40' : 'hover:shadow-[0_8px_24px_rgba(25,27,35,0.07)]'
              }`}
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
          );
        })}
      </div>
    </div>
  );
}
