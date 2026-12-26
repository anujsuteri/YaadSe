import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import { HugeiconsIcon } from '@hugeicons/react';
import { Menu01Icon, Cancel01Icon } from '@hugeicons/core-free-icons';
import { NAV_ITEMS } from '../data/content';
import { YaadSeLogo } from './YaadSeLogo';
import { PWAInstallButton } from './PWAInstallButton';
import { YAADSE_EASE } from './Reveal';

interface NavbarProps {
  onOpenReminder: () => void;
}

export function Navbar({ onOpenReminder }: NavbarProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const { pathname } = useLocation();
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
    return { to: isHome ? href : `/${href}`, isRoute: !isHome };
  };

  return (
    <header className="sticky top-0 z-40 bg-[#F3F1EB]/88 backdrop-blur-md border-b border-[#141413]/6">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
          <Link
            to="/"
            className="inline-flex items-center whitespace-nowrap shrink-0 py-1 pr-1 transition-transform hover:scale-[1.015] active:scale-[0.985]"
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
                (item.label === 'Dashboard' && pathname.startsWith('/dashboard'));
            const className = `text-[12.5px] transition-colors whitespace-nowrap shrink-0 py-1.5 hover:underline underline-offset-4 ${
              active
                ? 'font-medium text-[#141413]'
                : 'font-normal text-[#55524C] hover:text-[#141413]'
            }`;

            return target.isRoute ? (
              <Link
                key={item.href}
                to={target.to}
                aria-current={active ? 'page' : undefined}
                className={className}
              >
                {item.label}
              </Link>
            ) : (
              <a key={item.href} href={target.to} className={className}>
                {item.label}
              </a>
            );
          })}
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          <PWAInstallButton variant="header" />
          <motion.button
            type="button"
            whileHover={{ y: -0.5 }}
            whileTap={{ scale: 0.96 }}
            onClick={onOpenReminder}
            className="inline-flex items-center justify-center h-9 md:h-8 px-3.5 rounded-full yaadse-btn-dark text-[12px] font-medium whitespace-nowrap shrink-0 cursor-pointer"
          >
            Set a reminder
          </motion.button>

          <button
            ref={toggleRef}
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-expanded={menuOpen}
            aria-controls="mobile-menu"
            aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="md:hidden inline-flex items-center justify-center w-10 h-10 rounded-full text-[#141413] hover:bg-[#E6E3DA] transition-colors shrink-0 cursor-pointer"
          >
            <HugeiconsIcon
              icon={menuOpen ? Cancel01Icon : Menu01Icon}
              size={18}
              strokeWidth={1.7}
              aria-hidden="true"
            />
          </button>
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

                return target.isRoute ? (
                  <Link
                    key={item.href}
                    ref={idx === 0 ? firstLinkRef : undefined}
                    to={target.to}
                    onClick={handleClose}
                    className={className}
                  >
                    {item.label}
                  </Link>
                ) : (
                  <a
                    key={item.href}
                    ref={idx === 0 ? firstLinkRef : undefined}
                    href={target.to}
                    onClick={handleClose}
                    className={className}
                  >
                    {item.label}
                  </a>
                );
              })}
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
            </nav>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </header>
  );
}
