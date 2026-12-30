'use client';

import { useEffect, useState } from 'react';
import { apiRequest } from '@/lib/api';

function ToggleSwitch({ checked, onChange, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative w-12 h-7 rounded-full transition-colors shrink-0 ${
        checked ? 'bg-[#2563EB]' : 'bg-[#EDEDF9]'
      }`}
    >
      <span
        className={`absolute top-1 left-1 w-5 h-5 rounded-full bg-white shadow-sm transition-transform ${
          checked ? 'translate-x-5' : 'translate-x-0'
        }`}
      />
    </button>
  );
}

export default function SettingsView({ role = 'doctor', onRoleChange }) {
  const [prefs, setPrefs] = useState({
    language: 'en',
    region: 'IN',
    location: 'India (SI)',
    text_to_speech: true,
  });
  const [channels, setChannels] = useState({
    push: true,
    email: true,
    sms: false,
  });
  const [notifications, setNotifications] = useState([]);
  const [savedMsg, setSavedMsg] = useState(null);

  useEffect(() => {
    let active = true;
    const loadAll = async () => {
      try {
        const [p, n] = await Promise.all([
          apiRequest('/api/preferences', { role }),
          apiRequest('/api/notifications', { role }),
        ]);
        if (active) {
          setPrefs({
            language: p.language || 'en',
            region: p.region || 'IN',
            location: p.location || 'India (SI)',
            text_to_speech: Boolean(p.text_to_speech),
          });
          setNotifications(n.notifications || []);
        }
      } catch {
        // leave defaults if offline
      }
    };
    loadAll();
    return () => {
      active = false;
    };
  }, [role]);

  const handleSavePrefs = async (nextPrefs) => {
    setPrefs(nextPrefs);
    try {
      await apiRequest('/api/preferences', { method: 'PUT', role, body: nextPrefs });
      setSavedMsg('Saved');
      setTimeout(() => setSavedMsg(null), 1800);
    } catch {
      // ignore offline
    }
  };

  return (
    <section className="space-y-4">
      {/* Profile Header (matches preferences_mobile) */}
      <div className="flex items-center justify-between pt-1">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-full bg-gradient-to-br from-[#2563EB] to-[#495C95] text-white font-bold text-sm flex items-center justify-center shadow-sm">
            {role === 'doctor' ? 'DR' : 'AS'}
          </div>
          <div>
            <h1 className="text-[18px] font-bold text-[#191B23] leading-tight">Preferences</h1>
            <p className="text-[12px] text-[#5C5E68]">
              {role === 'doctor' ? 'Dr. Demo Clinician' : 'Mrs. Anita Sharma'}
            </p>
          </div>
        </div>
        <button
          onClick={() => onRoleChange?.(role === 'doctor' ? 'patient' : 'doctor')}
          className="px-3.5 py-1 rounded-full bg-[#E6F7EE] text-[#0E5A36] text-[11px] font-semibold hover:opacity-85 transition-opacity"
          title="Tap to switch Doctor/Patient preview"
        >
          {role === 'doctor' ? 'Clinician' : 'Patient'}
        </button>
      </div>

      {/* Language & Region Card */}
      <div className="card-elevated p-5 space-y-4">
        <div className="flex items-center justify-between pb-3 divider-dashed">
          <h3 className="text-[15px] font-bold text-[#191B23]">Language &amp; Region</h3>
          {savedMsg && <span className="text-[11px] font-semibold text-[#147A4B]">{savedMsg}</span>}
        </div>

        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-[14px] font-bold text-[#191B23]">Language</p>
            <p className="text-[11px] text-[#5C5E68]">Interface &amp; patient summaries</p>
          </div>
          <select
            value={prefs.language}
            onChange={(e) => handleSavePrefs({ ...prefs, language: e.target.value })}
            className="bg-[#F3F3FE] text-[#191B23] text-[12px] font-semibold rounded-full px-3.5 py-1.5 focus:outline-none"
          >
            <option value="en">English</option>
            <option value="hi">Hindi</option>
            <option value="es">Spanish</option>
            <option value="fr">French</option>
          </select>
        </div>

        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-[14px] font-bold text-[#191B23]">Region &amp; Location</p>
            <p className="text-[11px] text-[#5C5E68]">Units &amp; clinical standards</p>
          </div>
          <span className="bg-[#F3F3FE] text-[#191B23] text-[12px] font-semibold rounded-full px-3.5 py-1.5">
            {prefs.location || 'India (SI)'}
          </span>
        </div>

        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-[14px] font-bold text-[#191B23]">Text-to-Speech</p>
            <p className="text-[11px] text-[#5C5E68]">Read AI summaries aloud</p>
          </div>
          <ToggleSwitch
            label="Text-to-Speech"
            checked={prefs.text_to_speech}
            onChange={(val) => handleSavePrefs({ ...prefs, text_to_speech: val })}
          />
        </div>
      </div>

      {/* Notifications Card */}
      <div className="card-elevated p-5 space-y-4">
        <div className="pb-3 divider-dashed">
          <h3 className="text-[15px] font-bold text-[#191B23]">Notifications</h3>
        </div>

        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-[14px] font-bold text-[#191B23]">Push Notifications</p>
            <p className="text-[11px] text-[#5C5E68]">Draft ready &amp; review flags</p>
          </div>
          <ToggleSwitch
            label="Push Notifications"
            checked={channels.push}
            onChange={(val) => setChannels({ ...channels, push: val })}
          />
        </div>

        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-[14px] font-bold text-[#191B23]">Email Alerts</p>
            <p className="text-[11px] text-[#5C5E68]">Patient-uploaded lab reports</p>
          </div>
          <ToggleSwitch
            label="Email Alerts"
            checked={channels.email}
            onChange={(val) => setChannels({ ...channels, email: val })}
          />
        </div>

        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-[14px] font-bold text-[#191B23]">SMS Alerts</p>
            <p className="text-[11px] text-[#5C5E68]">Urgent value flags</p>
          </div>
          <ToggleSwitch
            label="SMS Alerts"
            checked={channels.sms}
            onChange={(val) => setChannels({ ...channels, sms: val })}
          />
        </div>
      </div>

      {/* Recent In-App Alerts */}
      {notifications.length > 0 && (
        <div className="card-elevated p-5 space-y-2.5">
          <h3 className="text-[14px] font-bold text-[#191B23]">Recent Alerts</h3>
          {notifications.slice(0, 3).map((n) => (
            <div
              key={n.id}
              className={`rounded-2xl p-3 text-[12px] ${
                n.severity === 'attention' ? 'bg-[#FEF6D8] text-[#6E4B00]' : 'bg-[#F3F3FE] text-[#191B23]'
              }`}
            >
              <p className="font-bold">{n.title}</p>
              <p className="text-[11px] opacity-90 mt-0.5">{n.message}</p>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
