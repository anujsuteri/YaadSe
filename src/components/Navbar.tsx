import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import { HugeiconsIcon } from '@hugeicons/react';
import { Menu01Icon, Cancel01Icon } from '@hugeicons/core-free-icons';
import { NAV_ITEMS } from '../data/content';
import { YaadSeLogo } from './YaadSeLogo';
import { PWAInstallButton } from './PWAInstallButton';
import { YAADSE_EASE } from './Reveal';
import { useAuth } from '@/context/AuthContext';

interface NavbarProps {
  onOpenReminder?: () => void;
  hideReminderCta?: boolean;
}

export function Navbar({ onOpenReminder, hideReminderCta = false }: NavbarProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const { pathname } = useLocation();
  const { isAuthenticated } = useAuth();
  const toggleRef = useRef<HTMLButtonElement>(null);
  const firstLinkRef = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    firstLinkRef.current?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
        toggleRef.current?.focus();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [menuOpen]);

  const handleClose = () => setMenuOpen(false);
  const isHome = pathname === '/';

  const resolveHref = (label: string, href: string) => {
    if (label === 'Dashboard') return { to: '/dashboard', isRoute: true };
    if (label === 'Features') return { to: '/features', isRoute: true };
    if (label === 'How it works') return { to: '/how-it-works', isRoute: true };
    if (label === 'Demo') return { to: '/demo', isRoute: true };
    if (label === 'Languages') return { to: '/languages', isRoute: true };
    return { to: isHome ? href : `/${href}`, isRoute: !isHome };
  };

  return (
    <header className="sticky top-0 z-40 bg-[#F3F1EB]/88 backdrop-blur-md border-b border-[#141413]/6 transition-colors">
        <div className="max-w-5xl mx-auto px-3 sm:px-6 h-13 sm:h-14 flex items-center justify-between gap-2 sm:gap-3">
          <Link
            to="/"
            className="group inline-flex items-center whitespace-nowrap shrink-0 py-1 pr-1 transition-transform active:scale-[0.98]"
          >
            <YaadSeLogo size="sm" />
          </Link>

          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-6"
          >
            {NAV_ITEMS.map((item) => {
              const target = resolveHref(item.label, item.href);
              const active =
                (item.label === 'Features' && pathname === '/features') ||
                (item.label === 'How it works' && pathname === '/how-it-works') ||
                (item.label === 'Demo' && pathname === '/demo') ||
                (item.label === 'Languages' && pathname === '/languages') ||
                (item.label === 'Dashboard' && pathname.startsWith('/dashboard'));
              const className = `relative text-[12.5px] transition-colors whitespace-nowrap shrink-0 py-1.5 ${
                active
                  ? 'font-medium text-[#141413]'
                  : 'font-normal text-[#55524C] hover:text-[#141413] yaadse-underline'
              }`;

              const inner = (
                <>
                  <span>{item.label}</span>
                  {active ? (
                    <span
                      aria-hidden="true"
                      className="absolute left-0 right-0 -bottom-0.5 h-[1.75px] rounded-full bg-[#141413]"
                    />
                  ) : null}
                </>
              );

              return target.isRoute ? (
                <Link
                  key={item.href}
                  to={target.to}
                  aria-current={active ? 'page' : undefined}
                  className={className}
                >
                  {inner}
                </Link>
              ) : (
                <a key={item.href} href={target.to} className={className}>
                  {inner}
                </a>
              );
            })}
          </nav>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <PWAInstallButton variant="header" />
          {hideReminderCta ? (
            <>
              {isAuthenticated ? (
                <Link
                  to="/dashboard/profile"
                  className="hidden sm:inline-flex items-center justify-center h-8 px-3 rounded-full text-[12px] font-medium text-[#55524C] hover:text-[#141413] hover:bg-[#E6E3DA]/70 transition-colors whitespace-nowrap shrink-0"
                >
                  Profile
                </Link>
              ) : null}
              <Link
                to={isAuthenticated ? '/dashboard' : '/login'}
                className="inline-flex items-center justify-center h-8 px-3 sm:px-3.5 rounded-full yaadse-btn-dark text-[11.5px] sm:text-[12px] font-medium whitespace-nowrap shrink-0"
              >
                {isAuthenticated ? 'Dashboard' : 'Sign in'}
              </Link>
            </>
          ) : (
            <>
              <Link
                to={isAuthenticated ? '/dashboard/profile' : '/login'}
                className="hidden sm:inline-flex items-center justify-center h-8 px-3 rounded-full text-[12px] font-medium text-[#55524C] hover:text-[#141413] hover:bg-[#E6E3DA]/70 transition-colors whitespace-nowrap shrink-0"
              >
                {isAuthenticated ? 'Profile' : 'Sign in'}
              </Link>
              <motion.button
                type="button"
                whileHover={{ y: -0.5 }}
                whileTap={{ scale: 0.96 }}
                transition={{ duration: 0.14 }}
                onClick={onOpenReminder}
                className="inline-flex items-center justify-center h-8 px-3 sm:px-3.5 rounded-full yaadse-btn-dark text-[11.5px] sm:text-[12px] font-medium whitespace-nowrap shrink-0 cursor-pointer"
              >
                Set a reminder
              </motion.button>
            </>
          )}

          <motion.button
            ref={toggleRef}
            type="button"
            whileTap={{ scale: 0.92 }}
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-expanded={menuOpen}
            aria-controls="mobile-menu"
            aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="md:hidden inline-flex items-center justify-center w-9 h-9 rounded-full text-[#141413] hover:bg-[#E6E3DA] transition-colors shrink-0 cursor-pointer"
          >
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={menuOpen ? 'close' : 'open'}
                initial={{ opacity: 0, rotate: -35, scale: 0.8 }}
                animate={{ opacity: 1, rotate: 0, scale: 1 }}
                exit={{ opacity: 0, rotate: 35, scale: 0.8 }}
                transition={{ duration: 0.14, ease: YAADSE_EASE }}
                className="inline-flex items-center justify-center"
              >
                <HugeiconsIcon
                  icon={menuOpen ? Cancel01Icon : Menu01Icon}
                  size={18}
                  strokeWidth={1.7}
                  aria-hidden="true"
                />
              </motion.span>
            </AnimatePresence>
          </motion.button>
        </div>
      </div>

      <AnimatePresence initial={false}>
        {menuOpen ? (
          <motion.div
            id="mobile-menu"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.22, ease: YAADSE_EASE }}
            className="md:hidden overflow-hidden border-t border-[#141413]/8 bg-[#F3F1EB]"
          >
            <nav aria-label="Mobile navigation" className="flex flex-col px-4 pt-2 pb-4">
              {NAV_ITEMS.map((item, idx) => {
                const target = resolveHref(item.label, item.href);
                const className =
                  'min-h-[44px] flex items-center text-[15px] font-normal text-[#141413] border-b border-[#141413]/8 last:border-b-0 hover:text-[#5E5B54] transition-colors';

                return (
                  <motion.div
                    key={item.href}
                    initial={{ opacity: 0, x: -6 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.18, delay: idx * 0.03, ease: YAADSE_EASE }}
                  >
                    {target.isRoute ? (
                      <Link
                        ref={idx === 0 ? firstLinkRef : undefined}
                        to={target.to}
                        onClick={handleClose}
                        className={className}
                      >
                        {item.label}
                      </Link>
                    ) : (
                      <a
                        ref={idx === 0 ? firstLinkRef : undefined}
                        href={target.to}
                        onClick={handleClose}
                        className={className}
                      >
                        {item.label}
                      </a>
                    )}
                  </motion.div>
                );
              })}
              <motion.div
                initial={{ opacity: 0, x: -6 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.18, delay: NAV_ITEMS.length * 0.03, ease: YAADSE_EASE }}
              >
                <Link
                  to={isAuthenticated ? '/dashboard/profile' : '/login'}
                  onClick={handleClose}
                  className="min-h-[44px] flex items-center text-[15px] font-medium text-[#141413] border-b border-[#141413]/8 hover:text-[#5E5B54] transition-colors"
                >
                  {isAuthenticated ? 'Account & Profile' : 'Sign in'}
                </Link>
                <PWAInstallButton variant="menu" />
                <Link
                  to="/privacy"
                  onClick={handleClose}
                  className="min-h-[44px] flex items-center text-[14px] text-[#5E5B54] border-b border-[#141413]/8 hover:text-[#141413] transition-colors"
                >
                  Privacy Policy
                </Link>
                <Link
                  to="/terms"
                  onClick={handleClose}
                  className="min-h-[44px] flex items-center text-[14px] text-[#5E5B54] hover:text-[#141413] transition-colors"
                >
                  Terms of Service
                </Link>
              </motion.div>
            </nav>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </header>
  );
}
