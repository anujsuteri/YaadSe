/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState } from 'react';
import { BrowserRouter, Route, Routes, Navigate } from 'react-router-dom';
import { HugeiconsIcon } from '@hugeicons/react';
import { Call02Icon, TelephoneIcon } from '@hugeicons/core-free-icons';
import { Navbar } from './components/Navbar';
import { CallDemoCard } from './components/CallDemoCard';
import { Sticker } from './components/Sticker';
import { FeaturesSection } from './components/FeaturesSection';
import { HowItWorks } from './components/HowItWorks';
import { DashboardPreview } from './components/DashboardPreview';
import { LanguagesSection } from './components/LanguagesSection';
import { FaqAccordion } from './components/FaqAccordion';
import { CtaSection } from './components/CtaSection';
import { Footer } from './components/Footer';
import { ReminderModal } from './components/ReminderModal';
import { DashboardPage } from './pages/DashboardPage';
import { SchedulePage } from './pages/SchedulePage';

function HomePage() {
  const [reminderOpen, setReminderOpen] = useState(false);

  const openReminder = () => setReminderOpen(true);
  const closeReminder = () => setReminderOpen(false);

  return (
    <div id="top" className="min-h-screen bg-[#F3F1EB] text-[#141413]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2 focus:rounded-full focus:bg-[#141413] focus:text-[#F3F1EB] focus:text-[13px]"
      >
        Skip to content
      </a>

      <Navbar onOpenReminder={openReminder} />

      <main id="main-content">
        <section
          aria-labelledby="hero-heading"
          className="relative pt-8 pb-0 sm:pt-12 overflow-x-clip"
        >
          <div
            aria-hidden="true"
            className="hidden lg:block absolute top-8 left-0 w-44 h-28 ruled-lines pointer-events-none"
          />
          <div
            aria-hidden="true"
            className="hidden lg:block absolute top-14 right-0 w-44 h-24 ruled-lines pointer-events-none"
          />

          <div className="max-w-5xl mx-auto px-4 sm:px-6">
            <div className="relative max-w-xl mx-auto text-center">
              <div className="hidden md:block absolute -left-24 bottom-2 pointer-events-none">
                <Sticker
                  label="Any phone works"
                  tone="mustard"
                  rotation="left"
                  icon={TelephoneIcon}
                />
              </div>

              <div
                aria-hidden="true"
                className="hidden md:block absolute -right-16 top-2 w-8 h-8 rounded-full bg-[#E994B0] opacity-90 pointer-events-none"
              />
              <div
                aria-hidden="true"
                className="hidden md:block absolute -right-24 top-10 w-5 h-5 rotate-12 rounded-[3px] bg-[#83BEF8] opacity-90 pointer-events-none"
              />

              <h1
                id="hero-heading"
                className="text-[32px] sm:text-[44px] lg:text-[52px] font-normal leading-[1.06] tracking-[-0.03em] text-[#141413]"
              >
                Every dose remembered. Every family reassured.
              </h1>

              <p className="mt-3.5 text-[14px] sm:text-[15px] text-[#5E5B54] max-w-md mx-auto leading-relaxed">
                YaadSe calls your loved ones at medicine time, checks how they feel and keeps you updated.
              </p>

              <div className="mt-5 flex items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={openReminder}
                  className="min-h-[40px] px-5 rounded-full bg-[#141413] text-[#F3F1EB] text-[13px] font-medium inline-flex items-center justify-center gap-1.5 hover:bg-[#2E2D2A] active:scale-[0.98] transition-[background-color,transform] cursor-pointer whitespace-nowrap"
                >
                  <HugeiconsIcon icon={Call02Icon} size={13} strokeWidth={2} aria-hidden="true" />
                  <span>Set a reminder</span>
                </button>
              </div>
            </div>

            <div
              id="call-demo"
              className="mt-8 sm:mt-10 scroll-mt-20 ref-hero-gradient rounded-2xl sm:rounded-3xl px-3 py-6 sm:px-8 sm:py-10 lg:py-12 border border-[#141413]/8"
            >
              <CallDemoCard />
            </div>
          </div>
        </section>

        <FeaturesSection />
        <HowItWorks />
        <DashboardPreview />
        <LanguagesSection />
        <FaqAccordion />
        <CtaSection onOpenReminder={openReminder} />
      </main>

      <Footer />

      <ReminderModal open={reminderOpen} onClose={closeReminder} />
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/dashboard/schedule" element={<SchedulePage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
