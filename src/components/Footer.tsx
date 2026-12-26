import { Link, useLocation } from 'react-router-dom';
import { DISCLAIMER_TEXT } from '../data/content';
import { YaadSeLogo } from './YaadSeLogo';
import { ScrollReveal } from './Reveal';

const SITE_URL = 'https://yaadse.vercel.app';

const PRODUCT_LINKS = [
  { label: 'How it works', to: '/how-it-works', isRoute: true },
  { label: 'Features', to: '/features', isRoute: true },
  { label: 'Demo video', to: '/demo', isRoute: true },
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
                  <p className="mt-1.5 text-[12.5px] text-[#5E5B54] leading-relaxed max-w-[36ch]">
                    Reminds parents about medicines and tells you when they need to hear from you. Never replaces a family call.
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
            <div className="px-6 py-4 sm:px-9 bg-[#EAE7DF]/75 border-t border-[#141413]/8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 text-[11.5px] text-[#5E5B54]">
              <p className="text-[#35332E]">{DISCLAIMER_TEXT}</p>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 shrink-0 tabular-nums">
                <span>© {new Date().getFullYear()} YaadSe</span>
                <span aria-hidden="true" className="text-[#141413]/25">·</span>
                <span className="inline-flex items-center gap-2.5">
                  <span className="text-[#5E5B54]">by @anujsuteri</span>
                  <a
                    href="https://github.com/anujsuteri"
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Anuj Suteri on GitHub"
                    className="inline-flex items-center gap-1 text-[#141413] font-medium hover:underline underline-offset-4 transition-colors"
                  >
                    <svg
                      viewBox="0 0 24 24"
                      width="12"
                      height="12"
                      fill="currentColor"
                      aria-hidden="true"
                      className="shrink-0"
                    >
                      <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
                    </svg>
                    <span>GitHub</span>
                  </a>
                  <a
                    href="https://x.com/anujsuteri"
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Anuj Suteri on X"
                    className="inline-flex items-center gap-1 text-[#141413] font-medium hover:underline underline-offset-4 transition-colors"
                  >
                    <svg
                      viewBox="0 0 24 24"
                      width="11"
                      height="11"
                      fill="currentColor"
                      aria-hidden="true"
                      className="shrink-0"
                    >
                      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                    </svg>
                    <span>X</span>
                  </a>
                </span>
              </div>
            </div>
          </div>
        </ScrollReveal>
      </div>
    </footer>
  );
}
