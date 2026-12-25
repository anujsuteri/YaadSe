import { Link } from 'react-router-dom';
import { DISCLAIMER_TEXT, NAV_ITEMS } from '../data/content';

export function Footer() {
  return (
    <footer className="ref-footer-gradient text-[#141413] pt-6 pb-8 sm:pt-8 sm:pb-10">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 text-[13px]">
        <div className="flex flex-col divide-y divide-dotted divide-[#141413]/30 border-t border-b border-dotted border-[#141413]/30">
          <div className="py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <span className="font-medium">YaadSe</span>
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
                  ) : (
                    <a
                      href={item.href}
                      className="text-[#141413]/85 hover:text-[#141413] hover:underline underline-offset-4 transition-colors py-1"
                    >
                      {item.label}
                    </a>
                  )}
                  {idx < NAV_ITEMS.length - 1 ? (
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
