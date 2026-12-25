import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { HugeiconsIcon } from '@hugeicons/react';
import { ArrowLeft01Icon } from '@hugeicons/core-free-icons';
import { FilledIcon, type FilledIconName } from './FilledIcon';
import { YaadSeLogo } from '../YaadSeLogo';
import { useAuth } from '../auth/AuthContext';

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
  const { user, signOut } = useAuth();
  return (
    <>
      {/* Compact Desktop Sidebar — cream rail with premium dark active button */}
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
                  className={`h-9.5 px-3 rounded-xl flex items-center gap-2.5 text-[12.5px] whitespace-nowrap ${
                    isActive
                      ? 'yaadse-btn-dark font-medium'
                      : 'text-[#6A665E] hover:text-[#141413] hover:bg-[#E2DED4]/60 font-normal transition-colors'
                  }`}
                >
                  <FilledIcon
                    name={entry.icon}
                    size={15}
                    className={isActive ? 'text-[#F3F1EB]' : 'text-[#6A665E]'}
                  />
                  <span>{entry.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="pt-3 border-t border-[#141413]/8 flex flex-col gap-1">
          {user ? (
            <button
              type="button"
              onClick={() => void signOut()}
              className="h-9 px-2.5 rounded-lg inline-flex items-center justify-between gap-1.5 text-[12px] font-medium text-[#5E5B54] hover:text-[#141413] hover:bg-[#E2DED4]/75 transition-colors w-full whitespace-nowrap cursor-pointer"
              title={user.email ?? 'Signed in'}
            >
              <span className="truncate max-w-[100px]">{user.email ?? 'Account'}</span>
              <span className="text-[#141413]">Sign out</span>
            </button>
          ) : null}
          <Link
            to="/"
            className="h-9 px-2.5 rounded-lg inline-flex items-center gap-1.5 text-[12px] font-medium text-[#5E5B54] hover:text-[#141413] hover:bg-[#E2DED4]/75 transition-colors w-full whitespace-nowrap"
          >
            <HugeiconsIcon icon={ArrowLeft01Icon} size={13} strokeWidth={2} aria-hidden="true" />
            <span>Back to home</span>
          </Link>
        </div>
      </aside>

      {/* Glassmorphic Pill-Shaped Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile dashboard navigation"
        className="lg:hidden fixed inset-x-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-40 pointer-events-none flex justify-center"
      >
        <div className="pointer-events-auto w-full max-w-[336px] rounded-full bg-[#F3F1EB]/58 backdrop-blur-2xl backdrop-saturate-150 border border-white/65 ring-1 ring-[#141413]/[0.08] shadow-[inset_0_1px_1px_rgba(255,255,255,0.92),inset_0_-1px_1px_rgba(20,20,19,0.05),0_14px_34px_-10px_rgba(20,20,19,0.28)] px-2 py-1 grid grid-cols-4 gap-1">
          {NAV_ENTRIES.map((entry) => {
            const isActive = activeSection === entry.id;
            return (
              <Link
                key={entry.id}
                to={entry.to}
                onClick={() => onSelectSection?.(entry.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`min-h-[48px] flex flex-col items-center justify-center gap-1 px-1 transition-colors duration-150 ${
                  isActive
                    ? 'text-[#141413] font-medium'
                    : 'text-[#5A564F]/85 hover:text-[#141413] font-normal'
                }`}
              >
                <motion.span
                  whileTap={{ scale: 0.9 }}
                  transition={{ duration: 0.12 }}
                  className="inline-flex flex-col items-center justify-center gap-1"
                >
                  <FilledIcon
                    name={entry.icon}
                    size={18}
                    className={isActive ? 'text-[#141413]' : 'text-[#5A564F]/80'}
                  />
                  <span className="text-[10.5px] leading-none whitespace-nowrap">
                    {entry.label}
                  </span>
                </motion.span>
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}
