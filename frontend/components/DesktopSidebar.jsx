'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Home,
  Users,
  SlidersHorizontal,
  History,
  Mic,
  FileUp,
  Activity,
  Sparkles,
  ArrowLeftRight,
  Stethoscope,
} from 'lucide-react';
import { apiRequest } from '@/lib/api';

function getInitials(name) {
  if (!name) return 'PT';
  const cleaned = name.replace(/^(mr\.|mrs\.|ms\.|dr\.)\s+/i, '').trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return (parts[0] || 'PT').slice(0, 2).toUpperCase();
}

export default function DesktopSidebar({
  role = 'doctor',
  patient = null,
  onUploadAction,
  onSwitchPatient,
}) {
  const pathname = usePathname();
  const isPatientScoped = Boolean(patient?.id);
  const basePath = isPatientScoped ? `/patients/${encodeURIComponent(patient.id)}` : null;

  const [recentPatients, setRecentPatients] = useState([]);

  useEffect(() => {
    if (role !== 'doctor') return;
    let active = true;
    const loadRecent = async () => {
      try {
        const res = await apiRequest('/api/patients', { role });
        if (active) {
          setRecentPatients((res.patients || []).slice(0, 6));
        }
      } catch {
        // leave empty if offline
      }
    };
    loadRecent();
    return () => {
      active = false;
    };
  }, [role, pathname]);

  const accountLinks = [
    { href: '/', label: 'Dashboard', Icon: Home, exact: true },
    ...(role === 'doctor'
      ? [{ href: '/patients', label: 'Patients Directory', Icon: Users, exact: true }]
      : []),
    { href: '/settings', label: 'Preferences', Icon: SlidersHorizontal, exact: true },
  ];

  const patientLinks = isPatientScoped
    ? [
        { href: basePath, label: 'Overview & History', Icon: History, exact: true },
        ...(role === 'doctor'
          ? [{ href: `${basePath}/consultation`, label: 'AI Consultation', Icon: Mic }]
          : []),
        { href: `${basePath}/reports`, label: 'Medical Reports', Icon: FileUp },
        { href: `${basePath}/analytics`, label: 'Health Analytics', Icon: Activity },
        { href: `${basePath}/assistant`, label: 'AI Assistant', Icon: Sparkles },
      ]
    : [];

  return (
    <aside className="hidden md:flex md:w-64 lg:w-72 shrink-0 bg-white border-r border-[#E2E4EF] flex-col justify-between sticky top-0 h-screen overflow-y-auto px-4 py-5">
      <div className="space-y-5">
        {/* Brand */}
        <Link href="/" className="flex items-center gap-2.5 px-2">
          <div className="w-9 h-9 rounded-xl bg-[#191B23] text-white flex items-center justify-center shadow-xs shrink-0">
            <Stethoscope className="w-5 h-5" />
          </div>
          <div>
            <span className="text-[16px] font-extrabold text-[#191B23] tracking-tight block leading-none">
              PatientOS
            </span>
            <span className="text-[11px] text-[#5C5E68] font-medium">
              Clinical Workspace
            </span>
          </div>
        </Link>

        {/* Account Navigation */}
        <div className="space-y-1">
          <p className="px-3 text-[10px] font-bold uppercase tracking-wider text-[#8E92A0]">
            Workspace
          </p>
          <nav aria-label="Desktop Account Navigation" className="space-y-1">
            {accountLinks.map((item) => {
              const isActive = item.exact
                ? pathname === item.href || pathname === `${item.href}/`
                : pathname.startsWith(item.href);
              const IconComponent = item.Icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-[13px] font-semibold transition-colors ${
                    isActive
                      ? 'bg-[#191B23] text-white shadow-xs'
                      : 'text-[#5C5E68] hover:bg-[#F3F3FE] hover:text-[#191B23]'
                  }`}
                >
                  <IconComponent className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Active Patient Scoped Navigation */}
        {isPatientScoped && (
          <div className="space-y-2 pt-3 border-t border-dashed border-[#E2E4EF]">
            <div className="flex items-center justify-between px-3">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#004AC6]">
                Active Patient
              </span>
              {role === 'doctor' && onSwitchPatient && (
                <button
                  type="button"
                  onClick={onSwitchPatient}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#004AC6] hover:underline"
                >
                  <ArrowLeftRight className="w-3 h-3" />
                  <span>Switch</span>
                </button>
              )}
            </div>

            <div className="mx-1 p-3 rounded-2xl bg-[#F5F6FA] border border-[#E2E4EF]">
              <p className="text-[13px] font-bold text-[#191B23] truncate">
                {patient.full_name}
              </p>
              <p className="text-[11px] font-mono text-[#5C5E68] truncate mt-0.5">
                {[
                  patient.id,
                  patient.age ? `${patient.age}y` : null,
                  patient.gender || null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            </div>

            <nav aria-label="Desktop Patient Navigation" className="space-y-1">
              {patientLinks.map((item) => {
                const isActive = item.exact
                  ? pathname === item.href || pathname === `${item.href}/`
                  : pathname.startsWith(item.href);
                const IconComponent = item.Icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`flex items-center gap-3 px-3 py-2 rounded-xl text-[13px] font-semibold transition-colors ${
                      isActive
                        ? 'bg-[#E8F1FF] text-[#003EA8]'
                        : 'text-[#5C5E68] hover:bg-[#F3F3FE] hover:text-[#191B23]'
                    }`}
                  >
                    <IconComponent className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>
        )}

        {/* Recent Patients Quick-Switch List (Doctor) */}
        {role === 'doctor' && (
          <div className="space-y-1.5 pt-3 border-t border-dashed border-[#E2E4EF]">
            <div className="flex items-center justify-between px-3">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#8E92A0]">
                Recent Patients
              </span>
              <Link
                href="/patients"
                className="text-[11px] font-semibold text-[#004AC6] hover:underline"
              >
                All
              </Link>
            </div>

            {recentPatients.length === 0 ? (
              <p className="px-3 py-1.5 text-[11px] text-[#8E92A0]">
                No patients yet.
              </p>
            ) : (
              <nav aria-label="Recent Patients" className="space-y-1">
                {recentPatients.map((p) => {
                  const isCurrent = p.id === patient?.id;
                  return (
                    <Link
                      key={p.id}
                      href={`/patients/${encodeURIComponent(p.id)}`}
                      className={`flex items-center gap-2.5 px-2.5 py-2 rounded-xl transition-colors ${
                        isCurrent
                          ? 'bg-[#E8F1FF] text-[#003EA8]'
                          : 'hover:bg-[#F5F6FA] text-[#191B23]'
                      }`}
                    >
                      <div
                        className={`w-7 h-7 rounded-full text-[10px] font-bold flex items-center justify-center shrink-0 ${
                          isCurrent
                            ? 'bg-[#2563EB] text-white'
                            : 'bg-[#EDEDF9] text-[#004AC6]'
                        }`}
                      >
                        {getInitials(p.full_name)}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-[12px] font-semibold truncate leading-tight">
                          {p.full_name}
                        </p>
                        <p className="text-[10px] font-mono text-[#5C5E68] truncate">
                          {p.id}
                        </p>
                      </div>
                      {(p.flagged_count > 0 || p.drafts_count > 0) && (
                        <span
                          className={`w-2 h-2 rounded-full shrink-0 ${
                            p.flagged_count > 0 ? 'bg-[#9A6B00]' : 'bg-[#2563EB]'
                          }`}
                          title={
                            p.flagged_count > 0
                              ? `${p.flagged_count} attention flag(s)`
                              : `${p.drafts_count} draft(s)`
                          }
                        />
                      )}
                    </Link>
                  );
                })}
              </nav>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
