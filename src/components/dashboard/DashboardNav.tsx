import { Link } from 'react-router-dom';
import { HugeiconsIcon } from '@hugeicons/react';
import {
  Home01Icon,
  Calendar03Icon,
  Clock04Icon,
  UserGroupIcon,
  Call02Icon,
  ArrowLeft01Icon,
} from '@hugeicons/core-free-icons';

export type DashboardSectionId = 'today' | 'schedule' | 'history' | 'family';

interface DashboardNavProps {
  activeSection: DashboardSectionId;
  onSelectSection?: (section: DashboardSectionId) => void;
}

const NAV_ENTRIES: {
  id: DashboardSectionId;
  label: string;
  to: string;
  icon: typeof Home01Icon;
}[] = [
  { id: 'today', label: 'Today', to: '/dashboard', icon: Home01Icon },
  { id: 'schedule', label: 'Schedule', to: '/dashboard/schedule', icon: Calendar03Icon },
  { id: 'history', label: 'History', to: '/dashboard#history', icon: Clock04Icon },
  { id: 'family', label: 'Family', to: '/dashboard#family', icon: UserGroupIcon },
];

export function DashboardNav({ activeSection, onSelectSection }: DashboardNavProps) {
  return (
    <>
      {/* Desktop Sidebar matching locked landing page theme */}
      <aside
        aria-label="Dashboard navigation"
        className="hidden lg:flex lg:flex-col lg:justify-between lg:w-56 lg:shrink-0 lg:sticky lg:top-0 lg:h-screen bg-[#EAE7DF]/65 border-r border-[#141413]/8 px-3.5 py-5"
      >
        <div>
          <Link
            to="/"
            className="inline-flex items-center gap-2 px-2.5 py-1.5 text-[#141413] rounded-lg hover:bg-[#E8E5DC] transition-colors"
          >
            <span className="w-6 h-6 rounded-md bg-gradient-to-br from-[#FF7850] to-[#FFAA55] text-[#141413] inline-flex items-center justify-center shrink-0">
              <HugeiconsIcon icon={Call02Icon} size={13} strokeWidth={2} aria-hidden="true" />
            </span>
            <span className="text-[15px] font-medium tracking-tight">
              YaadSe
            </span>
          </Link>

          <nav aria-label="Primary dashboard sections" className="mt-7 flex flex-col gap-1">
            {NAV_ENTRIES.map((entry) => {
              const isActive = activeSection === entry.id;
              return (
                <Link
                  key={entry.id}
                  to={entry.to}
                  onClick={() => onSelectSection?.(entry.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`min-h-[44px] px-3.5 rounded-full flex items-center gap-2.5 text-[14px] font-medium transition-colors whitespace-nowrap ${
                    isActive
                      ? 'bg-[#141413] text-[#F3F1EB]'
                      : 'text-[#5E5B54] hover:bg-[#E8E5DC] hover:text-[#141413]'
                  }`}
                >
                  <HugeiconsIcon
                    icon={entry.icon}
                    size={17}
                    strokeWidth={1.7}
                    aria-hidden="true"
                  />
                  <span>{entry.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="pt-4 border-t border-[#141413]/8">
          <Link
            to="/"
            className="min-h-[44px] px-3 rounded-lg inline-flex items-center gap-2 text-[13px] font-medium text-[#5E5B54] hover:text-[#141413] hover:bg-[#E8E5DC] transition-colors w-full"
          >
            <HugeiconsIcon icon={ArrowLeft01Icon} size={15} strokeWidth={1.8} aria-hidden="true" />
            <span>Back to home</span>
          </Link>
        </div>
      </aside>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile dashboard navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-[#F3F1EB]/95 backdrop-blur-md border-t border-[#141413]/10 px-2 pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-4 gap-1 max-w-lg mx-auto py-1.5">
          {NAV_ENTRIES.map((entry) => {
            const isActive = activeSection === entry.id;
            return (
              <Link
                key={entry.id}
                to={entry.to}
                onClick={() => onSelectSection?.(entry.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`min-h-[50px] rounded-xl flex flex-col items-center justify-center gap-1 transition-colors px-1 ${
                  isActive
                    ? 'bg-[#E8E5DC] text-[#141413] font-medium'
                    : 'text-[#5E5B54] hover:text-[#141413] font-normal'
                }`}
              >
                <HugeiconsIcon
                  icon={entry.icon}
                  size={19}
                  strokeWidth={isActive ? 2 : 1.7}
                  aria-hidden="true"
                />
                <span className="text-[11px] leading-none">{entry.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}
