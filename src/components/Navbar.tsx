import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { HugeiconsIcon } from '@hugeicons/react';
import { Call02Icon, Menu01Icon, Cancel01Icon } from '@hugeicons/core-free-icons';
import { NAV_ITEMS } from '../data/content';

interface NavbarProps {
  onOpenReminder: () => void;
}

export function Navbar({ onOpenReminder }: NavbarProps) {
  const [menuOpen, setMenuOpen] = useState(false);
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

  return (
    <header className="sticky top-0 z-40 bg-[#F3F1EB]/92 backdrop-blur-md">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
        <Link
          to="/"
          className="inline-flex items-center gap-2 text-[#141413] whitespace-nowrap shrink-0 py-1 pr-1"
        >
          <span className="w-6 h-6 rounded-md bg-gradient-to-br from-[#FF7850] to-[#FFAA55] text-[#FFFFFF] inline-flex items-center justify-center shrink-0">
            <HugeiconsIcon icon={Call02Icon} size={13} strokeWidth={2} aria-hidden="true" />
          </span>
          <span className="text-[15px] font-medium tracking-tight">
            YaadSe
          </span>
        </Link>

        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-6"
        >
          {NAV_ITEMS.map((item) =>
            item.label === 'Dashboard' ? (
              <Link
                key={item.href}
                to="/dashboard"
                className="text-[13px] font-normal text-[#55524C] hover:text-[#141413] transition-colors whitespace-nowrap shrink-0 py-1.5"
              >
                {item.label}
              </Link>
            ) : (
              <a
                key={item.href}
                href={item.href}
                className="text-[13px] font-normal text-[#55524C] hover:text-[#141413] transition-colors whitespace-nowrap shrink-0 py-1.5"
              >
                {item.label}
              </a>
            )
          )}
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenReminder}
            className="inline-flex items-center justify-center h-9 md:h-8 px-3.5 rounded-full bg-[#141413] text-[#F3F1EB] text-[12px] font-medium hover:bg-[#2E2D2A] active:scale-[0.98] transition-[background-color,transform] whitespace-nowrap shrink-0 cursor-pointer"
          >
            Set a reminder
          </button>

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

      {menuOpen ? (
        <div
          id="mobile-menu"
          className="md:hidden border-t border-[#141413]/8 bg-[#F3F1EB] px-4 pt-2 pb-4"
        >
          <nav aria-label="Mobile navigation" className="flex flex-col">
            {NAV_ITEMS.map((item, idx) =>
              item.label === 'Dashboard' ? (
                <Link
                  key={item.href}
                  to="/dashboard"
                  onClick={handleClose}
                  className="min-h-[44px] flex items-center text-[15px] font-normal text-[#141413] border-b border-[#141413]/8 last:border-b-0 hover:text-[#5E5B54] transition-colors"
                >
                  {item.label}
                </Link>
              ) : (
                <a
                  key={item.href}
                  ref={idx === 0 ? firstLinkRef : undefined}
                  href={item.href}
                  onClick={handleClose}
                  className="min-h-[44px] flex items-center text-[15px] font-normal text-[#141413] border-b border-[#141413]/8 last:border-b-0 hover:text-[#5E5B54] transition-colors"
                >
                  {item.label}
                </a>
              )
            )}
          </nav>
        </div>
      ) : null}
    </header>
  );
}
