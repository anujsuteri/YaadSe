import { Link, useLocation } from 'react-router-dom';
import { DISCLAIMER_TEXT, NAV_ITEMS } from '../data/content';
import { YaadSeLogo } from './YaadSeLogo';

const LEGAL_LINKS = [
  { label: 'How it works', to: '/how-it-works' },
  { label: 'Privacy Policy', to: '/privacy' },
  { label: 'Terms of Service', to: '/terms' },
];

export function Footer() {
  const { pathname } = useLocation();
  const isHome = pathname === '/';

  return (
    <footer className="ref-footer-gradient text-[#141413] pt-6 pb-8 sm:pt-8 sm:pb-10">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 text-[13px]">
        <div className="flex flex-col divide-y divide-dotted divide-[#141413]/30 border-t border-b border-dotted border-[#141413]/30">
          <div className="py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <Link to="/" className="inline-flex items-center w-fit">
              <YaadSeLogo size="sm" />
            </Link>
            <span className="text-[#141413]/85">Timely calls. Peace of mind.</span>
          </div>

          <div className="py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <span className="font-medium">Explore</span>
            <nav aria-label="Footer navigation" className="flex flex-wrap items-center gap-x-3 gap-y-1">
              {NAV_ITEMS.map((item, idx) => (
                <span key={item.href} className="inline-flex items-center gap-3">
                  {item.label === 'Dashboard' ? (
                    <Link
                      to="/dashboard"
                      className="text-[#141413]/85 hover:text-[#141413] hover:underline underline-offset-4 transition-colors py-1"
                    >
                      {item.label}
                    </Link>
                  ) : item.label === 'How it works' ? (
                    <Link
                      to="/how-it-works"
                      className="text-[#141413]/85 hover:text-[#141413] hover:underline underline-offset-4 transition-colors py-1"
                    >
                      {item.label}
                    </Link>
                  ) : isHome ? (
                    <a
                      href={item.href}
                      className="text-[#141413]/85 hover:text-[#141413] hover:underline underline-offset-4 transition-colors py-1"
                    >
                      {item.label}
                    </a>
                  ) : (
                    <Link
                      to={`/${item.href}`}
                      className="text-[#141413]/85 hover:text-[#141413] hover:underline underline-offset-4 transition-colors py-1"
                    >
                      {item.label}
                    </Link>
                  )}
                  {idx < NAV_ITEMS.length - 1 ? (
                    <span className="text-[#141413]/35" aria-hidden="true">/</span>
                  ) : null}
                </span>
              ))}
            </nav>
          </div>

          <div className="py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <span className="font-medium">Legal</span>
            <nav aria-label="Legal navigation" className="flex flex-wrap items-center gap-x-3 gap-y-1">
              {LEGAL_LINKS.map((link, idx) => (
                <span key={link.to} className="inline-flex items-center gap-3">
                  <Link
                    to={link.to}
                    className="text-[#141413]/85 hover:text-[#141413] hover:underline underline-offset-4 transition-colors py-1"
                  >
                    {link.label}
                  </Link>
                  {idx < LEGAL_LINKS.length - 1 ? (
                    <span className="text-[#141413]/35" aria-hidden="true">/</span>
                  ) : null}
                </span>
              ))}
            </nav>
          </div>

          <div className="py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <span className="font-medium">Notice</span>
            <p className="text-[#141413]">{DISCLAIMER_TEXT}</p>
          </div>
        </div>

        <div className="pt-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-[12px] text-[#141413]/80">
          <span>© {new Date().getFullYear()} YaadSe</span>
          <span>Any mobile or landline phone</span>
        </div>
      </div>
    </footer>
  );
}
