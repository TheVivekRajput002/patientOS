'use client';

import { useEffect, useState } from 'react';
import { X, Search, ChevronRight } from 'lucide-react';
import { apiRequest } from '@/lib/api';

function getInitials(name) {
  if (!name) return 'PT';
  const cleaned = name.replace(/^(mr\.|mrs\.|ms\.|dr\.)\s+/i, '').trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return (parts[0] || 'PT').slice(0, 2).toUpperCase();
}

export default function PatientPickerModal({
  open,
  role = 'doctor',
  title = 'Select a Patient',
  description = 'Choose which patient this action applies to before continuing.',
  activePatientId = null,
  onSelect,
  onClose,
}) {
  const [patients, setPatients] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!open) return;
    let active = true;
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await apiRequest('/api/patients', { role });
        if (active) setPatients(res.patients || []);
      } catch (err) {
        if (active) setError(err.message || 'Unable to load patients.');
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [open, role]);

  if (!open) return null;

  const filtered = patients.filter((p) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      (p.full_name || '').toLowerCase().includes(q) ||
      (p.id || '').toLowerCase().includes(q)
    );
  });

  return (
    <div
      className="fixed inset-0 z-[60] bg-[#191B23]/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="w-full max-w-[420px] bg-white rounded-[26px] shadow-2xl p-5 space-y-4 max-h-[82vh] flex flex-col">
        <div className="flex items-start justify-between gap-3">
          <div>
            <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#E8F1FF] text-[#003EA8] text-[10px] font-semibold mb-1">
              Patient Required
            </span>
            <h2 className="text-[16px] font-bold text-[#191B23] leading-tight">{title}</h2>
            <p className="text-[12px] text-[#5C5E68] mt-0.5">{description}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-8 h-8 rounded-full bg-[#F3F3FE] text-[#191B23] flex items-center justify-center hover:bg-[#E7E7F3] shrink-0"
          >
            <X className="w-[18px] h-[18px]" />
          </button>
        </div>

        <div className="relative">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#5C5E68]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by patient name or ID..."
            className="w-full bg-[#F3F3FE] rounded-full pl-10 pr-4 py-2.5 text-[12px] text-[#191B23] placeholder:text-[#8E92A0] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30"
          />
        </div>

        <div className="overflow-y-auto space-y-2 pr-0.5 flex-1">
          {loading && (
            <p className="text-center text-xs text-[#5C5E68] py-6">Loading patients...</p>
          )}
          {error && (
            <div className="px-3.5 py-2.5 rounded-2xl bg-[#FFDAD6] text-[#93000A] text-xs">
              {error}
            </div>
          )}
          {!loading && !error && filtered.length === 0 && (
            <p className="text-center text-xs text-[#5C5E68] py-6">
              No patients available. Create a patient first on the Patients page.
            </p>
          )}
          {!loading &&
            filtered.map((p) => {
              const isCurrent = p.id === activePatientId;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onSelect?.(p)}
                  className={`w-full flex items-center gap-3 p-3 rounded-2xl text-left transition-colors ${
                    isCurrent
                      ? 'bg-[#E8F1FF] ring-1 ring-[#2563EB]'
                      : 'bg-[#F5F6FA] hover:bg-[#EDEDF9]'
                  }`}
                >
                  <div className="w-10 h-10 rounded-full bg-white text-[#004AC6] font-bold text-xs flex items-center justify-center shrink-0 shadow-xs">
                    {getInitials(p.full_name)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] font-bold text-[#191B23] truncate">{p.full_name}</p>
                    <p className="text-[11px] text-[#5C5E68] font-mono truncate">
                      {p.id}
                      {p.age ? ` · ${p.age}y` : ''}
                      {p.gender ? ` · ${p.gender}` : ''}
                    </p>
                  </div>
                  <ChevronRight className="w-[18px] h-[18px] text-[#5C5E68] shrink-0" />
                </button>
              );
            })}
        </div>
      </div>
    </div>
  );
}
