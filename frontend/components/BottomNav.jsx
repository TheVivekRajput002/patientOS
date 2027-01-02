'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Home,
  History,
  Mic,
  Activity,
  Sparkles,
  Users,
  SlidersHorizontal,
} from 'lucide-react';

export default function BottomNav({
  patientId = null,
  patientName = null,
  role = 'doctor',
  onAccountFabClick,
}) {
  const pathname = usePathname();
  const isPatientScoped = Boolean(patientId);
  const basePath = isPatientScoped ? `/patients/${encodeURIComponent(patientId)}` : null;

  const navItems = isPatientScoped
    ? [
        { href: '/', Icon: Home, label: 'Dashboard', exact: true },
        { href: basePath, Icon: History, label: 'Overview', exact: true },
        ...(role === 'doctor'
          ? [{ href: `${basePath}/consultation`, Icon: Mic, label: 'Consultation' }]
          : []),
        { href: `${basePath}/analytics`, Icon: Activity, label: 'Analytics' },
        { href: `${basePath}/assistant`, Icon: Sparkles, label: 'AI Chat' },
      ]
    : [
        { href: '/', Icon: Home, label: 'Dashboard', exact: true },
        ...(role === 'doctor'
          ? [{ href: '/patients', Icon: Users, label: 'Patients', exact: true }]
          : []),
        { href: '/settings', Icon: SlidersHorizontal, label: 'Settings', exact: true },
      ];

  return (
    <div className="md:hidden fixed bottom-5 left-1/2 -translate-x-1/2 w-full max-w-[440px] px-5 z-50 flex items-center justify-center gap-3 pointer-events-none">
      {/* Dark Anchor Floating Pill */}
      <nav
        aria-label={isPatientScoped ? 'Patient Navigation' : 'Account Navigation'}
        className="pointer-events-auto flex items-center gap-1.5 bg-[#191B23] rounded-full px-2.5 py-2 shadow-[0_12px_32px_rgba(25,27,35,0.28)]"
      >
        {navItems.map((item) => {
          const isActive = item.exact
            ? pathname === item.href || pathname === `${item.href}/`
            : pathname.startsWith(item.href);
          const IconComponent = item.Icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              title={item.label}
              aria-label={item.label}
              className={`w-11 h-11 rounded-full flex items-center justify-center transition-all duration-200 ${
                isActive
                  ? 'bg-white text-[#191B23] shadow-sm'
                  : 'text-[#A0A4B8] hover:text-white'
              }`}
            >
              <IconComponent className="w-5 h-5" />
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
