import { Link } from 'react-router-dom';
import { HugeiconsIcon } from '@hugeicons/react';
import { ArrowLeft01Icon } from '@hugeicons/core-free-icons';
import { FilledIcon, type FilledIconName } from './FilledIcon';
import { YaadSeLogo } from '../YaadSeLogo';

export type DashboardSectionId = 'today' | 'schedule' | 'history' | 'family';

interface DashboardNavProps {
  activeSection: DashboardSectionId;
  onSelectSection?: (section: DashboardSectionId) => void;
}

const NAV_ENTRIES: {
  id: DashboardSectionId;
  label: string;
  to: string;
  icon: FilledIconName;
}[] = [
  { id: 'today', label: 'Today', to: '/dashboard', icon: 'home' },
  { id: 'schedule', label: 'Schedule', to: '/dashboard/schedule', icon: 'calendar' },
  { id: 'history', label: 'History', to: '/dashboard/history', icon: 'history' },
  { id: 'family', label: 'Family', to: '/dashboard/family', icon: 'family' },
];

export function DashboardNav({ activeSection, onSelectSection }: DashboardNavProps) {
  return (
    <>
      {/* Compact Desktop Sidebar matched to landing page scale with filled icons and zero icon boxes */}
      <aside
        aria-label="Dashboard navigation"
        className="hidden lg:flex lg:flex-col lg:justify-between lg:w-48 lg:shrink-0 lg:sticky lg:top-0 lg:h-screen bg-[#ECE9E1]/80 border-r border-[#141413]/9 px-3 py-4 shadow-[inset_-1px_0_0_rgba(255,255,255,0.45)]"
      >
        <div>
          <Link
            to="/"
            className="inline-flex items-center px-2 py-1.5 text-[#141413] rounded-lg hover:bg-[#E2DED4] transition-colors"
          >
            <YaadSeLogo size="sm" />
          </Link>

          <nav aria-label="Primary dashboard sections" className="mt-5 flex flex-col gap-1">
            {NAV_ENTRIES.map((entry) => {
              const isActive = activeSection === entry.id;
              return (
                <Link
                  key={entry.id}
                  to={entry.to}
                  onClick={() => onSelectSection?.(entry.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`h-9 px-3 rounded-full flex items-center gap-2.5 text-[12.5px] font-medium transition-all whitespace-nowrap ${
                    isActive
                      ? 'yaadse-btn-dark'
                      : 'text-[#5E5B54] hover:bg-[#E2DED4]/80 hover:text-[#141413]'
                  }`}
                >
                  <FilledIcon
                    name={entry.icon}
                    size={15}
                    className={isActive ? 'text-[#F3F1EB]' : 'text-[#5E5B54]'}
                  />
                  <span>{entry.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="pt-3 border-t border-[#141413]/8">
          <Link
            to="/"
            className="h-9 px-2.5 rounded-lg inline-flex items-center gap-1.5 text-[12px] font-medium text-[#5E5B54] hover:text-[#141413] hover:bg-[#E2DED4]/75 transition-colors w-full whitespace-nowrap"
          >
            <HugeiconsIcon icon={ArrowLeft01Icon} size={13} strokeWidth={2} aria-hidden="true" />
            <span>Back to home</span>
          </Link>
        </div>
      </aside>

      {/* Compact Mobile Bottom Navigation Bar — filled icons, zero boxes */}
      <nav
        aria-label="Mobile dashboard navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-[#F3F1EB]/94 backdrop-blur-md border-t border-[#141413]/10 shadow-[0_-6px_20px_-10px_rgba(20,20,19,0.16)] px-2 pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-4 gap-1 max-w-md mx-auto py-1">
          {NAV_ENTRIES.map((entry) => {
            const isActive = activeSection === entry.id;
            return (
              <Link
                key={entry.id}
                to={entry.to}
                onClick={() => onSelectSection?.(entry.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`min-h-[44px] rounded-lg flex flex-col items-center justify-center gap-1 transition-colors px-1 ${
                  isActive
                    ? 'text-[#141413] font-medium'
                    : 'text-[#6A665E] hover:text-[#141413] font-normal'
                }`}
              >
                <FilledIcon
                  name={entry.icon}
                  size={17}
                  className={isActive ? 'text-[#141413]' : 'text-[#6A665E]'}
                />
                <span className="text-[10.5px] leading-none">{entry.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}
