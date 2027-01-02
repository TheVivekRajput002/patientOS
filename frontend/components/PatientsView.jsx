'use client';

import { useEffect, useState } from 'react';
import { Users } from 'lucide-react';
import { apiRequest } from '@/lib/api';

export default function PatientsView({ role = 'doctor', activePatientId, onSelectPatient }) {
  const [patients, setPatients] = useState([]);
  const [search, setSearch] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({ full_name: '', age: '', gender: 'Female', email: '', phone: '' });
  const [linkCode, setLinkCode] = useState('');
  const [message, setMessage] = useState(null);
  const [error, setError] = useState(null);

  const loadPatients = async (q = '') => {
    try {
      const qs = q ? `?search=${encodeURIComponent(q)}` : '';
      const res = await apiRequest(`/api/patients${qs}`, { role });
      setPatients(res.patients || []);
      setError(null);
    } catch (err) {
      setError(err.message);
    }
  };

  useEffect(() => {
    loadPatients();
  }, [role]);

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!form.full_name.trim()) return;
    try {
      const payload = {
        full_name: form.full_name.trim(),
        age: form.age ? Number(form.age) : null,
        gender: form.gender || null,
        email: form.email || null,
        phone: form.phone || null,
      };
      const res = await apiRequest('/api/patients', { method: 'POST', role, body: payload });
      setMessage(`Created ${res.patient.full_name} (Invite: ${res.patient.invite_code})`);
      setShowCreate(false);
      setForm({ full_name: '', age: '', gender: 'Female', email: '', phone: '' });
      loadPatients(search);
      if (onSelectPatient) onSelectPatient(res.patient);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleLinkAccount = async (e) => {
    e.preventDefault();
    if (!linkCode.trim()) return;
    try {
      const res = await apiRequest('/api/patients/link', {
        method: 'POST',
        role,
        body: { invite_code: linkCode.trim() },
      });
      setMessage(`Linked account to ${res.patient.full_name}!`);
      setLinkCode('');
      loadPatients();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
            <Users className="w-4 h-4 text-blue-600" />
            <span>{role === 'patient' ? 'My Linked Profile' : 'Patient Directory'}</span>
          </h2>
          <p className="text-[11px] text-slate-500">Select a patient to enter their scoped workspace</p>
        </div>
        {role === 'doctor' && (
          <button
            onClick={() => setShowCreate(!showCreate)}
            className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold"
          >
            {showCreate ? 'Cancel' : '+ New'}
          </button>
        )}
      </div>

      {message && (
        <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-xl text-[11px] text-emerald-800">
          {message}
        </div>
      )}
      {error && (
        <div className="p-2.5 bg-red-50 border border-red-200 rounded-xl text-[11px] text-red-700">
          {error}
        </div>
      )}

      {/* Doctor Create Form */}
      {showCreate && role === 'doctor' && (
        <form onSubmit={handleCreate} className="card-elevated p-4 space-y-3 max-w-2xl">
          <input
            type="text"
            required
            placeholder="Full Name"
            value={form.full_name}
            onChange={(e) => setForm({ ...form, full_name: e.target.value })}
            className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              placeholder="Age"
              value={form.age}
              onChange={(e) => setForm({ ...form, age: e.target.value })}
              className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs"
            />
            <select
              value={form.gender}
              onChange={(e) => setForm({ ...form, gender: e.target.value })}
              className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2 py-1.5 text-xs"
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
              className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs"
            />
            <input
              type="text"
              placeholder="Phone (optional)"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs"
            />
          </div>
          <button type="submit" className="w-full py-2 bg-blue-600 text-white rounded-lg text-xs font-semibold">
            Create Patient Profile
          </button>
        </form>
      )}

      {/* Search */}
      {role === 'doctor' && (
        <div className="flex gap-2">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, ID, email..."
            className="flex-1 bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs"
          />
          <button
            onClick={() => loadPatients(search)}
            className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold"
          >
            Search
          </button>
        </div>
      )}

      {/* Patient Account Linking */}
      {role === 'patient' && (
        <form onSubmit={handleLinkAccount} className="bg-white border border-slate-200 rounded-xl p-3 space-y-2">
          <p className="text-[11px] font-bold text-slate-700">Link Your Record via Invite Code</p>
          <div className="flex gap-2">
            <input
              type="text"
              value={linkCode}
              onChange={(e) => setLinkCode(e.target.value)}
              placeholder="e.g. ANITA-8492"
              className="flex-1 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs"
            />
            <button type="submit" className="px-3 py-1.5 bg-emerald-600 text-white rounded-lg text-xs font-semibold">
              Link
            </button>
          </div>
        </form>
      )}

      {/* List — responsive 1 / 2 / 3 column grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
        {patients.map((p) => {
          const isActive = p.id === activePatientId;
          return (
            <button
              key={p.id}
              onClick={() => onSelectPatient?.(p)}
              className={`w-full text-left p-3.5 rounded-xl border transition-all ${
                isActive
                  ? 'bg-blue-50 border-blue-400 shadow-sm'
                  : 'bg-white border-slate-200 hover:border-blue-300'
              }`}
            >
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-bold text-slate-900">{p.full_name}</p>
                  <p className="text-[10px] text-slate-500">
                    {p.id} • {p.age ? `${p.age}y` : 'Age N/A'} • {p.gender || 'N/A'}
                  </p>
                </div>
                {isActive && (
                  <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-blue-600 text-white">
                    Active
                  </span>
                )}
              </div>
              {p.invite_code && role === 'doctor' && (
                <p className="text-[10px] text-slate-400 font-mono mt-1">Invite code: {p.invite_code}</p>
              )}
            </button>
          );
        })}
      </div>
    </section>
  );
}
