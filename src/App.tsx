/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
import { BrowserRouter, Link, Route, Routes, Navigate, useLocation } from 'react-router-dom';
import { MotionConfig, motion } from 'motion/react';
import { HugeiconsIcon } from '@hugeicons/react';
import { Call02Icon, PlayIcon, TelephoneIcon } from '@hugeicons/core-free-icons';
import { Navbar } from './components/Navbar';
import { CallDemoCard } from './components/CallDemoCard';
import { Sticker } from './components/Sticker';
import { FeaturesSection } from './components/FeaturesSection';
import { HowItWorks } from './components/HowItWorks';
import { CallFamilySection } from './components/CallFamilySection';
import { DashboardPreview } from './components/DashboardPreview';
import { LanguagesSection } from './components/LanguagesSection';
import { FaqAccordion } from './components/FaqAccordion';
import { CtaSection } from './components/CtaSection';
import { Footer } from './components/Footer';
import { ReminderModal } from './components/ReminderModal';
import { OfflineIndicator } from './components/OfflineIndicator';
import { HapticsProvider } from './components/HapticsProvider';
import { RouteSeo } from './components/RouteSeo';
import { PageTransition, ParallaxFloat, ScrollReveal, YAADSE_EASE } from './components/Reveal';
import { DashboardLayout } from './components/dashboard/DashboardNav';
import { DashboardPage } from './pages/DashboardPage';
import { SchedulePage } from './pages/SchedulePage';
import { HistoryPage } from './pages/HistoryPage';
import { NotificationsPage } from './pages/NotificationsPage';
import { FamilyPage } from './pages/FamilyPage';
import { FeaturesPage } from './pages/FeaturesPage';
import { HowItWorksPage } from './pages/HowItWorksPage';
import { DemoPage } from './pages/DemoPage';
import { PrivacyPage } from './pages/PrivacyPage';
import { TermsPage } from './pages/TermsPage';
import { LanguagesPage } from './pages/LanguagesPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { LoginPage } from './pages/LoginPage';
import { SignupPage } from './pages/SignupPage';
import { ForgotPasswordPage } from './pages/ForgotPasswordPage';
import { ResetPasswordPage } from './pages/ResetPasswordPage';
import { ProfilePage } from './pages/ProfilePage';
import { AuthProvider } from './context/AuthContext';
import { RequireAuth } from './components/auth/RequireAuth';

function ScrollToTop() {
  const { pathname, hash } = useLocation();

  useEffect(() => {
    if (hash) {
      const target = document.getElementById(hash.slice(1));
      if (target) {
        target.scrollIntoView({ behavior: 'smooth' });
        return;
      }
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [pathname, hash]);

  return null;
}

function SupportedBySarvam() {
  const [imgError, setImgError] = useState(false);

  return (
    <ScrollReveal y={8} delay={0.08} className="max-w-5xl mx-auto px-4 sm:px-6">
      <div className="pt-5 pb-1 sm:pt-6 sm:pb-2 flex flex-wrap items-center justify-center gap-x-2 gap-y-1.5">
        <span className="text-[10.5px] sm:text-[11px] font-normal tracking-[0.015em] text-[#5E5B54]">
          Supported by
        </span>
        {imgError ? (
          <span className="text-[12.5px] font-medium tracking-[-0.02em] text-[#141413]">
            sarvam
          </span>
        ) : (
          <img
            src="/assets/sarvam-wordmark-dark.png"
            alt="Sarvam"
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="h-[11px] sm:h-[12.5px] w-auto object-contain block opacity-90"
          />
        )}
      </div>
    </ScrollReveal>
  );
}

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
          className="relative pt-6 pb-0 sm:pt-12 overflow-x-clip"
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
                <ParallaxFloat offset={14} rotateOffset={3}>
                  <Sticker
                    label="Any phone works"
                    tone="mustard"
                    rotation="left"
                    icon={TelephoneIcon}
                  />
                </ParallaxFloat>
              </div>

              <div
                aria-hidden="true"
                className="hidden md:block absolute -right-16 top-2 pointer-events-none"
              >
                <ParallaxFloat offset={18}>
                  <div className="w-8 h-8 rounded-full bg-[#E994B0] opacity-90" />
                </ParallaxFloat>
              </div>
              <div
                aria-hidden="true"
                className="hidden md:block absolute -right-24 top-10 pointer-events-none"
              >
                <ParallaxFloat offset={-12} rotateOffset={6}>
                  <div className="w-5 h-5 rotate-12 rounded-[3px] bg-[#83BEF8] opacity-90" />
                </ParallaxFloat>
              </div>

              <motion.h1
                id="hero-heading"
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.56, ease: YAADSE_EASE }}
                className="text-[28px] sm:text-[44px] lg:text-[52px] font-normal leading-[1.06] tracking-[-0.032em] text-[#141413]"
              >
                Every dose remembered. Every call that matters.
              </motion.h1>

              <motion.p
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.54, delay: 0.08, ease: YAADSE_EASE }}
                className="mt-2.5 sm:mt-3 text-[13px] sm:text-[14.5px] text-[#5E5B54] max-w-md mx-auto leading-relaxed"
              >
                YaadSe tells you when your parents need to hear from you. It reminds them about medicines, checks how they feel, and lets you know when and why to call.
              </motion.p>

              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.48, delay: 0.16, ease: YAADSE_EASE }}
                className="mt-4 sm:mt-5 flex flex-wrap items-center justify-center gap-2 sm:gap-2.5"
              >
                <motion.button
                  type="button"
                  whileHover={{ y: -1 }}
                  whileTap={{ scale: 0.97 }}
                  onClick={openReminder}
                  className="min-h-[36px] sm:min-h-[38px] px-4 sm:px-5 rounded-full yaadse-btn-dark text-[12px] sm:text-[12.5px] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <HugeiconsIcon icon={Call02Icon} size={13} strokeWidth={2} aria-hidden="true" />
                  <span>Set a reminder</span>
                </motion.button>
                <Link
                  to="/demo"
                  className="group min-h-[36px] sm:min-h-[38px] px-3.5 sm:px-4 rounded-full yaadse-btn-soft text-[12px] sm:text-[12.5px] font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                >
                  <HugeiconsIcon
                    icon={PlayIcon}
                    size={13}
                    strokeWidth={2}
                    aria-hidden="true"
                    className="transition-transform duration-180 group-hover:scale-110 group-hover:translate-x-0.5"
                  />
                  <span>Watch demo</span>
                </Link>
              </motion.div>
            </div>

            <motion.div
              id="call-demo"
              initial={{ opacity: 0, y: 20, scale: 0.985 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.65, delay: 0.2, ease: YAADSE_EASE }}
              className="relative mt-6 sm:mt-10 scroll-mt-20 ref-hero-gradient rounded-2xl sm:rounded-[26px] px-2.5 py-4 sm:px-8 sm:py-10 lg:py-12 border border-[#141413]/10 overflow-hidden"
            >
              {/* Translucent fluted glass texture overlay */}
              <div
                aria-hidden="true"
                className="absolute inset-0 glass-ribs opacity-45 pointer-events-none"
              />
              <div
                aria-hidden="true"
                className="absolute -top-16 left-1/2 -translate-x-1/2 w-[520px] h-40 rounded-full bg-[#FFFFFF]/28 blur-3xl pointer-events-none"
              />
              <div className="relative z-10">
                <CallDemoCard />
              </div>
            </motion.div>
          </div>

          <SupportedBySarvam />
        </section>

        <FeaturesSection />
        <HowItWorks />
        <CallFamilySection />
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

function AnimatedRoutes() {
  return (
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="/features" element={<PageTransition key="/features"><FeaturesPage /></PageTransition>} />
      <Route path="/how-it-works" element={<PageTransition key="/how-it-works"><HowItWorksPage /></PageTransition>} />
      <Route path="/demo" element={<PageTransition key="/demo"><DemoPage /></PageTransition>} />
      <Route path="/languages" element={<PageTransition key="/languages"><LanguagesPage /></PageTransition>} />
      <Route path="/privacy" element={<PageTransition key="/privacy"><PrivacyPage /></PageTransition>} />
      <Route path="/terms" element={<PageTransition key="/terms"><TermsPage /></PageTransition>} />
      <Route path="/login" element={<PageTransition key="/login"><LoginPage /></PageTransition>} />
      <Route path="/signup" element={<PageTransition key="/signup"><SignupPage /></PageTransition>} />
      <Route path="/forgot-password" element={<PageTransition key="/forgot-password"><ForgotPasswordPage /></PageTransition>} />
      <Route path="/reset-password" element={<PageTransition key="/reset-password"><ResetPasswordPage /></PageTransition>} />
      <Route path="/tos" element={<Navigate to="/terms" replace />} />
      <Route
        element={
          <RequireAuth>
            <DashboardLayout />
          </RequireAuth>
        }
      >
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/dashboard/schedule" element={<SchedulePage />} />
        <Route path="/dashboard/history" element={<HistoryPage />} />
        <Route path="/dashboard/notifications" element={<NotificationsPage />} />
        <Route path="/dashboard/family" element={<FamilyPage />} />
        <Route path="/dashboard/profile" element={<ProfilePage />} />
      </Route>
      <Route path="*" element={<PageTransition key="/404"><NotFoundPage /></PageTransition>} />
    </Routes>
  );
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <AuthProvider>
        <BrowserRouter>
          <ScrollToTop />
          <RouteSeo />
          <AnimatedRoutes />
          <OfflineIndicator />
          <HapticsProvider />
        </BrowserRouter>
      </AuthProvider>
    </MotionConfig>
  );
}
