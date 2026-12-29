import { Suspense, useEffect } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { HugeiconsIcon } from '@hugeicons/react';
import { Logout01Icon } from '@hugeicons/core-free-icons';
import { FilledIcon, type FilledIconName } from './FilledIcon';
import { DashboardSkeleton } from './DashboardSkeleton';
import { YaadSeLogo } from '../YaadSeLogo';
import { PWAInstallButton } from '../PWAInstallButton';
import { useAuth } from '@/context/AuthContext';
import { prefetchSectionData } from '@/lib/yaadseDb';
import { preloadAllDashboardRoutes, preloadDashboardRoute } from '@/lib/routePreload';

export type DashboardSectionId =
  | 'today'
  | 'schedule'
  | 'history'
  | 'family'
  | 'profile';

interface DashboardNavProps {
  activeSection: DashboardSectionId;
  onSelectSection?: (section: DashboardSectionId) => void;
}

const NAV_ENTRIES: {
  id: DashboardSectionId;
  label: string;
  mobileLabel: string;
  to: string;
  icon: FilledIconName;
}[] = [
  { id: 'today', label: 'Today', mobileLabel: 'Today', to: '/dashboard', icon: 'home' },
  { id: 'schedule', label: 'Schedule', mobileLabel: 'Schedule', to: '/dashboard/schedule', icon: 'calendar' },
  { id: 'history', label: 'History', mobileLabel: 'History', to: '/dashboard/history', icon: 'history' },
  { id: 'family', label: 'Family', mobileLabel: 'Family', to: '/dashboard/family', icon: 'family' },
  { id: 'profile', label: 'Profile', mobileLabel: 'Profile', to: '/dashboard/profile', icon: 'user' },
];

// Each sidebar row is 38px tall with a 4px vertical gap = 42px pitch.
const SIDEBAR_ROW_PITCH_PX = 42;

function getSectionFromPath(pathname: string): DashboardSectionId {
  if (pathname.startsWith('/dashboard/schedule')) return 'schedule';
  if (pathname.startsWith('/dashboard/history')) return 'history';
  if (pathname.startsWith('/dashboard/family')) return 'family';
  if (pathname.startsWith('/dashboard/profile')) return 'profile';
  return 'today';
}

function handleNavIntent(section: DashboardSectionId): void {
  preloadDashboardRoute(section);
  prefetchSectionData(section);
}

export function DashboardNav({ activeSection, onSelectSection }: DashboardNavProps) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const activeIndex = Math.max(
    0,
    NAV_ENTRIES.findIndex((entry) => entry.id === activeSection)
  );

  const handleSignOut = async () => {
    await logout();
    navigate('/', { replace: true });
  };

  return (
    <>
      {/* Persistent Desktop Sidebar — pure GPU transform indicator, zero layout thrash */}
      <aside
        aria-label="Dashboard navigation"
        className="hidden lg:flex lg:flex-col lg:justify-between lg:w-52 lg:shrink-0 lg:sticky lg:top-0 lg:h-screen bg-[#ECE9E1]/80 border-r border-[#141413]/9 px-3 py-4 shadow-[inset_-1px_0_0_rgba(255,255,255,0.45)]"
      >
        <div>
          <Link
            to="/"
            className="group inline-flex items-center px-2 py-1.5 text-[#141413] rounded-lg hover:bg-[#E2DED4] transition-colors"
          >
            <YaadSeLogo size="sm" />
          </Link>

          <nav aria-label="Primary dashboard sections" className="relative mt-5 flex flex-col gap-1">
            <span
              aria-hidden="true"
              style={{ transform: `translate3d(0, ${activeIndex * SIDEBAR_ROW_PITCH_PX}px, 0)` }}
              className="absolute inset-x-0 top-0 h-[38px] rounded-xl bg-gradient-to-b from-[#242321] to-[#141413] border border-[#141413]/90 shadow-[inset_0_1px_0_rgba(255,255,255,0.18),0_4px_12px_-4px_rgba(20,20,19,0.36)] pointer-events-none transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform"
            />
            {NAV_ENTRIES.map((entry) => {
              const isActive = activeSection === entry.id;
              return (
                <Link
                  key={entry.id}
                  to={entry.to}
                  onMouseEnter={() => handleNavIntent(entry.id)}
                  onFocus={() => handleNavIntent(entry.id)}
                  onTouchStart={() => handleNavIntent(entry.id)}
                  onClick={() => onSelectSection?.(entry.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`relative z-10 h-[38px] px-3 rounded-xl flex items-center gap-2.5 text-[12.5px] whitespace-nowrap transition-colors duration-150 ${
                    isActive
                      ? 'text-[#F3F1EB] font-medium'
                      : 'text-[#6A665E] hover:text-[#141413] hover:bg-[#E2DED4]/50 font-normal'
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

        <div className="pt-3 border-t border-[#141413]/8 flex flex-col gap-1.5">
          {user ? (
            <Link
              to="/dashboard/profile"
              onMouseEnter={() => handleNavIntent('profile')}
              onFocus={() => handleNavIntent('profile')}
              className="px-2.5 py-2 rounded-lg hover:bg-[#E2DED4]/75 transition-colors block min-w-0"
            >
              <p className="text-[12.5px] font-medium text-[#141413] truncate">{user.fullName}</p>
              <p className="text-[11px] text-[#5E5B54] truncate">{user.email}</p>
            </Link>
          ) : null}
          <PWAInstallButton variant="sidebar" />
          <button
            type="button"
            onClick={handleSignOut}
            className="h-9 px-2.5 rounded-lg inline-flex items-center gap-1.5 text-[12px] font-medium text-[#5E5B54] hover:text-[#141413] hover:bg-[#E2DED4]/75 transition-colors w-full whitespace-nowrap cursor-pointer"
          >
            <HugeiconsIcon icon={Logout01Icon} size={13} strokeWidth={2} aria-hidden="true" />
            <span>Sign out</span>
          </button>
        </div>
      </aside>

      {/* Floating Glassmorphic Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile dashboard navigation"
        className="lg:hidden fixed inset-x-2 bottom-[calc(0.6rem+env(safe-area-inset-bottom))] z-40 pointer-events-none flex justify-center"
      >
        <div className="pointer-events-auto w-full max-w-[380px] rounded-full bg-[#F3F1EB]/80 backdrop-blur-xl backdrop-saturate-150 border border-white/65 ring-1 ring-[#141413]/[0.08] shadow-[inset_0_1px_1px_rgba(255,255,255,0.9),0_10px_28px_-10px_rgba(20,20,19,0.24)] px-1.5 py-1 grid grid-cols-5 gap-0.5">
          {NAV_ENTRIES.map((entry) => {
            const isActive = activeSection === entry.id;
            return (
              <Link
                key={entry.id}
                to={entry.to}
                onTouchStart={() => handleNavIntent(entry.id)}
                onClick={() => onSelectSection?.(entry.id)}
                aria-current={isActive ? 'page' : undefined}
                aria-label={entry.label}
                className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 px-0.5 rounded-full transition-[color,transform] duration-150 active:scale-[0.94] active:text-[#141413] ${
                  isActive
                    ? 'text-[#141413] font-medium'
                    : 'text-[#6A665E]/75 hover:text-[#141413] font-normal'
                }`}
              >
                <FilledIcon
                  name={entry.icon}
                  size={16}
                  className={isActive ? 'text-[#141413]' : 'text-[#6A665E]/75'}
                />
                <span className="text-[10px] leading-none whitespace-nowrap">
                  {entry.mobileLabel}
                </span>
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}

function DashboardOutletFallback() {
  return (
    <div className="flex-1 max-w-4xl w-full mx-auto px-3 sm:px-6 pt-16 pb-24 lg:pt-20">
      <DashboardSkeleton />
    </div>
  );
}

/**
 * Persistent dashboard shell so the desktop sidebar and mobile bottom bar never
 * unmount or re-measure layout when switching between dashboard routes.
 */
export function DashboardLayout() {
  const { pathname } = useLocation();
  const activeSection = getSectionFromPath(pathname);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      preloadAllDashboardRoutes();
    }, 250);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <div className="dashboard-theme min-h-screen flex flex-col lg:flex-row">
      <DashboardNav activeSection={activeSection} />
      <div className="flex-1 min-w-0 flex flex-col">
        <Suspense fallback={<DashboardOutletFallback />}>
          <Outlet />
        </Suspense>
      </div>
    </div>
  );
}

