import { Link, useLocation } from 'react-router-dom';
import { DISCLAIMER_TEXT } from '../data/content';
import { YaadSeLogo } from './YaadSeLogo';
import { ScrollReveal } from './Reveal';

const SITE_URL = 'https://yaadse.vercel.app';

const PRODUCT_LINKS = [
  { label: 'How it works', to: '/how-it-works', isRoute: true },
  { label: 'Features', hash: '#features', isRoute: false },
  { label: 'Languages', hash: '#languages', isRoute: false },
  { label: 'FAQ', hash: '#faq', isRoute: false },
] as const;

const DASHBOARD_LINKS = [
  { label: 'Today', to: '/dashboard' },
  { label: 'Schedule', to: '/dashboard/schedule' },
  { label: 'History', to: '/dashboard/history' },
  { label: 'Family', to: '/dashboard/family' },
] as const;

const LEGAL_LINKS = [
  { label: 'Privacy Policy', to: '/privacy' },
  { label: 'Terms of Service', to: '/terms' },
] as const;

export function Footer() {
  const { pathname } = useLocation();
  const isHome = pathname === '/';

  return (
    <footer className="ref-footer-gradient pt-4 pb-8 sm:pt-6 sm:pb-10 px-4 sm:px-6 text-[#141413]">
      <div className="max-w-5xl mx-auto">
        <ScrollReveal y={14}>
          <div className="rounded-[24px] bg-[#F3F1EB] border border-[#141413]/10 shadow-[inset_0_1px_0_rgba(255,255,255,0.85),0_18px_40px_-20px_rgba(20,20,19,0.28)] overflow-hidden">
            {/* Upper multi-column sitemap */}
            <div className="px-6 py-8 sm:px-9 sm:py-10 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-12 gap-8">
              {/* Brand block */}
              <div className="col-span-2 sm:col-span-4 lg:col-span-5 flex flex-col justify-between gap-4">
                <div>
                  <Link
                    to="/"
                    className="inline-flex items-center w-fit transition-transform hover:scale-[1.015]"
                  >
                    <YaadSeLogo size="md" />
                  </Link>
                  <p className="mt-3 text-[13.5px] font-medium text-[#141413]">
                    Timely calls. Peace of mind.
                  </p>
                  <p className="mt-1.5 text-[12.5px] text-[#5E5B54] leading-relaxed max-w-[34ch]">
                    Gentle medicine reminder calls for parents living away. Works on any mobile or landline phone.
                  </p>
                </div>

                <a
                  href={SITE_URL}
                  className="w-fit inline-flex items-center gap-1.5 text-[12px] font-medium text-[#141413] underline decoration-[#141413]/25 underline-offset-4 hover:decoration-[#141413] transition-colors"
                >
                  <span>yaadse.vercel.app</span>
                </a>
              </div>

              {/* Product */}
              <div className="lg:col-span-2">
                <h2 className="text-[11.5px] font-medium uppercase tracking-[0.06em] text-[#5E5B54] mb-3">
                  Product
                </h2>
                <nav aria-label="Product links" className="flex flex-col gap-2 text-[13px]">
                  {PRODUCT_LINKS.map((item) =>
                    item.isRoute ? (
                      <Link
                        key={item.label}
                        to={item.to}
                        className="w-fit text-[#141413]/85 hover:text-[#141413] hover:underline underline-offset-4 transition-colors"
                      >
                        {item.label}
                      </Link>
                    ) : isHome ? (
                      <a
                        key={item.label}
                        href={item.hash}
                        className="w-fit text-[#141413]/85 hover:text-[#141413] hover:underline underline-offset-4 transition-colors"
                      >
                        {item.label}
                      </a>
                    ) : (
                      <Link
                        key={item.label}
                        to={`/${item.hash}`}
                        className="w-fit text-[#141413]/85 hover:text-[#141413] hover:underline underline-offset-4 transition-colors"
                      >
                        {item.label}
                      </Link>
                    )
                  )}
                </nav>
              </div>

              {/* Dashboard */}
              <div className="lg:col-span-2">
                <h2 className="text-[11.5px] font-medium uppercase tracking-[0.06em] text-[#5E5B54] mb-3">
                  Dashboard
                </h2>
                <nav aria-label="Dashboard links" className="flex flex-col gap-2 text-[13px]">
                  {DASHBOARD_LINKS.map((item) => (
                    <Link
                      key={item.to}
                      to={item.to}
                      className="w-fit text-[#141413]/85 hover:text-[#141413] hover:underline underline-offset-4 transition-colors"
                    >
                      {item.label}
                    </Link>
                  ))}
                </nav>
              </div>

              {/* Legal */}
              <div className="col-span-2 sm:col-span-2 lg:col-span-3">
                <h2 className="text-[11.5px] font-medium uppercase tracking-[0.06em] text-[#5E5B54] mb-3">
                  Legal &amp; Info
                </h2>
                <nav aria-label="Legal links" className="flex flex-col gap-2 text-[13px]">
                  {LEGAL_LINKS.map((item) => (
                    <Link
                      key={item.to}
                      to={item.to}
                      className="w-fit text-[#141413]/85 hover:text-[#141413] hover:underline underline-offset-4 transition-colors"
                    >
                      {item.label}
                    </Link>
                  ))}
                </nav>
                <p className="mt-4 text-[11.5px] text-[#5E5B54] leading-snug">
                  Built for the Sarvam Year-End Hackathon, Dec 25–30, 2026.
                </p>
              </div>
            </div>

            {/* Bottom bar */}
            <div className="px-6 py-4 sm:px-9 bg-[#EAE7DF]/75 border-t border-[#141413]/8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-[11.5px] text-[#5E5B54]">
              <p className="text-[#35332E]">{DISCLAIMER_TEXT}</p>
              <div className="flex items-center gap-3 shrink-0 tabular-nums">
                <span>© {new Date().getFullYear()} YaadSe</span>
                <span aria-hidden="true" className="text-[#141413]/25">·</span>
                <span>Any mobile or landline</span>
              </div>
            </div>
          </div>
        </ScrollReveal>
      </div>
    </footer>
  );
}
