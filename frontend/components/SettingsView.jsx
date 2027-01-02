'use client';

import { useEffect, useState } from 'react';
import { MessageCircle, Send, CheckCircle2 } from 'lucide-react';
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
  const [accountLabel, setAccountLabel] = useState('');
  const [savedMsg, setSavedMsg] = useState(null);
  const [waStatus, setWaStatus] = useState(null);
  const [simPhone, setSimPhone] = useState('+91-9876543210');
  const [simMode, setSimMode] = useState('text');
  const [simText, setSimText] = useState('What was my last Hemoglobin level?');
  const [simLoading, setSimLoading] = useState(false);
  const [simReply, setSimReply] = useState(null);
  const [simError, setSimError] = useState(null);

  useEffect(() => {
    let active = true;
    const loadAll = async () => {
      try {
        const requests = [
          apiRequest('/api/preferences', { role }),
          apiRequest('/api/notifications', { role }),
          apiRequest('/api/whatsapp/status', { role }),
        ];
        if (role === 'patient') {
          requests.push(apiRequest('/api/patients', { role }));
        }
        const [p, n, wa, patRes] = await Promise.all(requests);
        if (active) {
          setPrefs({
            language: p.language || 'en',
            region: p.region || 'IN',
            location: p.location || 'India (SI)',
            text_to_speech: Boolean(p.text_to_speech),
          });
          setNotifications(n.notifications || []);
          setWaStatus(wa || null);
          if (role === 'patient') {
            const selfPat = patRes?.patients?.[0];
            setAccountLabel(
              selfPat ? `${selfPat.full_name} (${selfPat.id})` : 'Linked Patient Account'
            );
            if (selfPat?.phone) setSimPhone(selfPat.phone);
          } else {
            setAccountLabel('Clinician Account');
          }
        }
      } catch {
        if (active) {
          setAccountLabel(role === 'doctor' ? 'Clinician Account' : 'Patient Account');
        }
      }
    };
    loadAll();
    return () => {
      active = false;
    };
  }, [role]);

  const handleSimulateWhatsApp = async (e) => {
    e?.preventDefault();
    if (!simText.trim()) return;
    setSimLoading(true);
    setSimError(null);
    try {
      const data = await apiRequest('/api/whatsapp/simulate', {
        method: 'POST',
        role,
        body: {
          sender_phone: simPhone,
          message_type: simMode,
          text: simText,
          filename: 'WhatsApp_CBC_Report.jpg',
        },
      });
      setSimReply(data?.result || null);
    } catch (err) {
      setSimError(err.message || 'Failed to simulate WhatsApp message.');
    } finally {
      setSimLoading(false);
    }
  };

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
      {/* Profile Header (Account-Wide) */}
      <div className="flex items-center justify-between pt-1 gap-2">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-12 h-12 rounded-full bg-gradient-to-br from-[#2563EB] to-[#495C95] text-white font-bold text-sm flex items-center justify-center shadow-sm shrink-0">
            {role === 'doctor' ? 'DR' : 'PT'}
          </div>
          <div className="min-w-0">
            <span className="inline-block px-2 py-0.5 rounded-full bg-[#EDEDF9] text-[#5C5E68] text-[9px] font-bold uppercase tracking-wide">
              Account-Wide
            </span>
            <h1 className="text-[18px] font-bold text-[#191B23] leading-tight mt-0.5">
              Preferences
            </h1>
            <p className="text-[12px] text-[#5C5E68] truncate">
              {accountLabel || (role === 'doctor' ? 'Clinician Account' : 'Patient Account')}
            </p>
          </div>
        </div>
        <span className="px-3 py-1 rounded-full bg-[#E6F7EE] text-[#0E5A36] text-[11px] font-semibold shrink-0">
          Clinician
        </span>
      </div>

      <div className="space-y-4 lg:space-y-0 lg:grid lg:grid-cols-2 lg:gap-5">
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
      </div>

      {/* WhatsApp Cloud API & Inbound Bot Simulator */}
      <div className="card-elevated p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 divider-dashed">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-full bg-[#E6F7EE] text-[#0E5A36] flex items-center justify-center shrink-0">
              <MessageCircle className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-[15px] font-bold text-[#191B23]">
                WhatsApp Cloud API &amp; Free Share
              </h3>
              <p className="text-[11px] text-[#5C5E68]">
                Webhook: <code className="font-mono">{waStatus?.webhook_path || '/api/whatsapp/webhook'}</code> · 1,000 free replies/mo
              </p>
            </div>
          </div>
          <span
            className={`px-3 py-1 rounded-full text-[11px] font-semibold ${
              waStatus?.cloud_api_ready
                ? 'bg-[#E6F7EE] text-[#0E5A36]'
                : 'bg-[#E8F1FF] text-[#003EA8]'
            }`}
          >
            {waStatus?.cloud_api_ready ? 'Cloud API Live' : 'wa.me Ready · Bot Simulator Active'}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
          <div className="bg-[#F5F6FA] rounded-xl px-3 py-2 flex items-center justify-between">
            <span className="text-[#5C5E68]">wa.me Click-to-Chat</span>
            <span className="font-semibold text-[#0E5A36] inline-flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5" /> Active (Free)
            </span>
          </div>
          <div className="bg-[#F5F6FA] rounded-xl px-3 py-2 flex items-center justify-between">
            <span className="text-[#5C5E68]">System User Token</span>
            <span className="font-semibold text-[#191B23]">
              {waStatus?.access_token_set ? 'Configured' : 'Set in backend/.env'}
            </span>
          </div>
          <div className="bg-[#F5F6FA] rounded-xl px-3 py-2 flex items-center justify-between">
            <span className="text-[#5C5E68]">Phone Number ID</span>
            <span className="font-semibold text-[#191B23]">
              {waStatus?.phone_number_id_set ? 'Configured' : 'Set in backend/.env'}
            </span>
          </div>
        </div>

        <form onSubmit={handleSimulateWhatsApp} className="space-y-3 pt-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-[#191B23]">
              Test Inbound Patient WhatsApp Bot (Grounded Q&amp;A &amp; Report Upload)
            </span>
            <div className="flex flex-wrap gap-1.5 text-[11px]">
              <button
                type="button"
                onClick={() => {
                  setSimMode('text');
                  setSimText('HI');
                }}
                className="px-2.5 py-1 rounded-full bg-[#F3F3FE] hover:bg-[#E8F1FF] text-[#191B23] font-medium"
              >
                Menu
              </button>
              <button
                type="button"
                onClick={() => {
                  setSimMode('text');
                  setSimText('What was my last Hemoglobin level?');
                }}
                className="px-2.5 py-1 rounded-full bg-[#F3F3FE] hover:bg-[#E8F1FF] text-[#191B23] font-medium"
              >
                Ask Hemoglobin
              </button>
              <button
                type="button"
                onClick={() => {
                  setSimMode('text');
                  setSimText('Has my blood sugar improved?');
                }}
                className="px-2.5 py-1 rounded-full bg-[#F3F3FE] hover:bg-[#E8F1FF] text-[#191B23] font-medium"
              >
                Ask Sugar Trend
              </button>
              <button
                type="button"
                onClick={() => {
                  setSimMode('report_text');
                  setSimText('Hemoglobin: 11.4 g/dL\nFasting Glucose: 92 mg/dL\nPlatelets: 255000 /uL');
                }}
                className="px-2.5 py-1 rounded-full bg-[#E6F7EE] hover:bg-[#D3F2E2] text-[#0E5A36] font-semibold"
              >
                Simulate Lab Report
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input
              type="text"
              value={simPhone}
              onChange={(e) => setSimPhone(e.target.value)}
              placeholder="Sender phone (+91-9876543210)"
              className="rounded-xl bg-[#F5F6FA] border border-[#E2E4EF] px-3 py-2 text-xs text-[#191B23] focus:outline-none"
            />
            <select
              value={simMode}
              onChange={(e) => setSimMode(e.target.value)}
              className="rounded-xl bg-[#F5F6FA] border border-[#E2E4EF] px-3 py-2 text-xs text-[#191B23] focus:outline-none"
            >
              <option value="text">WhatsApp Text / LINK Command</option>
              <option value="report_text">WhatsApp Lab Report OCR</option>
            </select>
            <button
              type="submit"
              disabled={simLoading || !simText.trim()}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#191B23] hover:opacity-90 disabled:opacity-50 text-white text-xs font-semibold px-4 py-2"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{simLoading ? 'Processing...' : 'Send to Bot'}</span>
            </button>
          </div>

          <textarea
            rows={2}
            value={simText}
            onChange={(e) => setSimText(e.target.value)}
            placeholder="Type a patient WhatsApp message (e.g. 'What medicines am I taking?' or 'LINK ANITA-8492')..."
            className="w-full rounded-xl bg-[#F5F6FA] border border-[#E2E4EF] px-3 py-2 text-xs text-[#191B23] focus:outline-none"
          />

          {simError && (
            <div className="p-3 rounded-xl bg-[#FFDAD6] text-[#93000A] text-xs">{simError}</div>
          )}

          {simReply && (
            <div className="rounded-2xl bg-[#E6F7EE]/70 border border-[#B7E8CE] p-3.5 space-y-1.5 text-xs text-[#191B23]">
              <div className="flex items-center justify-between text-[11px] text-[#0E5A36] font-semibold">
                <span>
                  WhatsApp Reply · {simReply.patient_name || 'Unlinked Sender'}
                  {simReply.patient_id ? ` (${simReply.patient_id})` : ''}
                </span>
                <span className="uppercase text-[10px]">{simReply.intent || 'report_upload'}</span>
              </div>
              <pre className="whitespace-pre-wrap font-sans text-[12px] leading-relaxed text-[#191B23]">
                {simReply.reply}
              </pre>
            </div>
          )}
        </form>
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
