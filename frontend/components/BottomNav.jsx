'use client';

export default function BottomNav({ activeSection = 'home', onSelectSection, onFabClick }) {
  const navItems = [
    { id: 'home', icon: 'home', label: 'Home' },
    { id: 'history', icon: 'group', label: 'Record' },
    { id: 'copilot', icon: 'mic', label: 'Consultation' },
    { id: 'analytics', icon: 'monitoring', label: 'Analytics' },
    { id: 'settings', icon: 'tune', label: 'Preferences' },
  ];

  return (
    <div className="fixed bottom-5 left-1/2 -translate-x-1/2 w-full max-w-[440px] px-5 z-50 flex items-center justify-center gap-3 pointer-events-none">
      {/* Dark Anchor Floating Pill */}
      <nav
        aria-label="Primary Navigation"
        className="pointer-events-auto flex items-center gap-1.5 bg-[#191B23] rounded-full px-2.5 py-2 shadow-[0_12px_32px_rgba(25,27,35,0.28)]"
      >
        {navItems.map((item) => {
          const isActive =
            activeSection === item.id ||
            (item.id === 'analytics' && activeSection === 'assistant');
          return (
            <button
              key={item.id}
              onClick={() => onSelectSection?.(item.id)}
              title={item.label}
              aria-label={item.label}
              className={`w-11 h-11 rounded-full flex items-center justify-center transition-all duration-200 ${
                isActive
                  ? 'bg-white text-[#191B23] shadow-sm'
                  : 'text-[#A0A4B8] hover:text-white'
              }`}
            >
              <span className="material-symbols-outlined text-[21px]">{item.icon}</span>
            </button>
          );
        })}
      </nav>

      {/* Primary Action Blue Circle FAB (+) -> Upload Report */}
      <button
        onClick={() => onFabClick?.()}
        title="Upload Medical Report"
        aria-label="Upload Medical Report"
        className="pointer-events-auto w-14 h-14 rounded-full bg-[#2563EB] hover:bg-[#004AC6] active:scale-95 text-white flex items-center justify-center shadow-[0_10px_24px_rgba(37,99,235,0.38)] transition-all shrink-0"
      >
        <span className="material-symbols-outlined text-[26px]">add</span>
      </button>
    </div>
  );
}
