'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  ArrowLeft,
  ArrowLeftRight,
  History,
  Mic,
  FileUp,
  Activity,
  Sparkles,
} from 'lucide-react';

export default function PatientContextBar({ patient, role = 'doctor', onSwitchPatient }) {
  const pathname = usePathname();
  const basePath = `/patients/${encodeURIComponent(patient.id)}`;

  const tabs = [
    { href: basePath, label: 'Overview', Icon: History, exact: true },
    ...(role === 'doctor'
      ? [{ href: `${basePath}/consultation`, label: 'Consult', Icon: Mic }]
      : []),
    { href: `${basePath}/reports`, label: 'Reports', Icon: FileUp },
    { href: `${basePath}/analytics`, label: 'Analytics', Icon: Activity },
    { href: `${basePath}/assistant`, label: 'AI Chat', Icon: Sparkles },
  ];

  const metaParts = [patient.id];
  if (patient.age) metaParts.push(`${patient.age}y`);
  if (patient.gender) metaParts.push(patient.gender);

  return (
    <header className="sticky top-0 z-40 bg-[#F5F6FA]/95 backdrop-blur-md border-b border-[#E2E4EF]/70">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-10 pt-4 pb-2.5 space-y-2.5">
        <div className="flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <Link
              href="/"
              aria-label="Back to Dashboard"
              className="md:hidden w-9 h-9 rounded-full bg-white shadow-[0_3px_12px_rgba(25,27,35,0.06)] flex items-center justify-center text-[#191B23] hover:bg-[#F3F3FE] transition-colors shrink-0"
            >
              <ArrowLeft className="w-[18px] h-[18px]" />
            </Link>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded-full bg-[#E8F1FF] text-[#003EA8] text-[9px] font-bold uppercase tracking-wide shrink-0">
                  Patient-Scoped
                </span>
                <span className="hidden sm:inline text-[11px] text-[#5C5E68] font-mono truncate">
                  {metaParts.join(' · ')}
                </span>
              </div>
              <h1 className="text-[17px] md:text-[21px] font-bold text-[#191B23] leading-tight truncate mt-0.5">
                {patient.full_name}
              </h1>
              <p className="sm:hidden text-[11px] text-[#5C5E68] font-mono truncate">
                {metaParts.join(' · ')}
              </p>
            </div>
          </div>

          {role === 'doctor' && (
            <button
              type="button"
              onClick={onSwitchPatient}
              className="px-3.5 py-1.5 rounded-full bg-white shadow-[0_2px_10px_rgba(25,27,35,0.06)] text-[11px] md:text-[12px] font-semibold text-[#004AC6] hover:bg-[#E8F1FF] transition-colors shrink-0 flex items-center gap-1.5"
            >
              <ArrowLeftRight className="w-3.5 h-3.5" />
              <span>Switch Patient</span>
            </button>
          )}
        </div>

        {/* Route-based Patient Sub-Navigation */}
        <nav
          aria-label="Patient Workspace Sections"
          className="flex items-center gap-1.5 md:gap-2 overflow-x-auto no-scrollbar pb-0.5"
        >
          {tabs.map((tab) => {
            const isActive = tab.exact
              ? pathname === tab.href || pathname === `${tab.href}/`
              : pathname.startsWith(tab.href);
            const IconComponent = tab.Icon;
            return (
              <Link
                key={tab.href}
                href={tab.href}
                className={`inline-flex items-center gap-1.5 px-3 md:px-4 py-1.5 md:py-2 rounded-full text-[11px] md:text-[12px] font-semibold whitespace-nowrap transition-all ${
                  isActive
                    ? 'bg-[#191B23] text-white shadow-xs'
                    : 'bg-white text-[#5C5E68] hover:text-[#191B23]'
                }`}
              >
                <IconComponent className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
