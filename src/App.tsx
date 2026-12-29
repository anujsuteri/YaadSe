/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { lazy, Suspense, useEffect, useState } from 'react';
import { BrowserRouter, Link, Route, Routes, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { MotionConfig, motion } from 'motion/react';
import { HugeiconsIcon } from '@hugeicons/react';
import { PlayIcon, TelephoneIcon } from '@hugeicons/core-free-icons';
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
import { OfflineIndicator } from './components/OfflineIndicator';
import { HapticsProvider } from './components/HapticsProvider';
import { RouteSeo } from './components/RouteSeo';
import { PageTransition, ParallaxFloat, ScrollReveal, YAADSE_EASE } from './components/Reveal';
import { AuthProvider, useAuth } from './context/AuthContext';
import { RequireAuth } from './components/auth/RequireAuth';

const DashboardLayout = lazy(() =>
  import('./components/dashboard/DashboardNav').then((m) => ({ default: m.DashboardLayout }))
);
const DashboardPage = lazy(() =>
  import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage }))
);
const SchedulePage = lazy(() =>
  import('./pages/SchedulePage').then((m) => ({ default: m.SchedulePage }))
);
const HistoryPage = lazy(() =>
  import('./pages/HistoryPage').then((m) => ({ default: m.HistoryPage }))
);
const NotificationsPage = lazy(() =>
  import('./pages/NotificationsPage').then((m) => ({ default: m.NotificationsPage }))
);
const FamilyPage = lazy(() =>
  import('./pages/FamilyPage').then((m) => ({ default: m.FamilyPage }))
);
const ProfilePage = lazy(() =>
  import('./pages/ProfilePage').then((m) => ({ default: m.ProfilePage }))
);
const FeaturesPage = lazy(() =>
  import('./pages/FeaturesPage').then((m) => ({ default: m.FeaturesPage }))
);
const HowItWorksPage = lazy(() =>
  import('./pages/HowItWorksPage').then((m) => ({ default: m.HowItWorksPage }))
);
const DemoPage = lazy(() =>
  import('./pages/DemoPage').then((m) => ({ default: m.DemoPage }))
);
const LanguagesPage = lazy(() =>
  import('./pages/LanguagesPage').then((m) => ({ default: m.LanguagesPage }))
);
const PrivacyPage = lazy(() =>
  import('./pages/PrivacyPage').then((m) => ({ default: m.PrivacyPage }))
);
const TermsPage = lazy(() =>
  import('./pages/TermsPage').then((m) => ({ default: m.TermsPage }))
);
const LoginPage = lazy(() =>
  import('./pages/LoginPage').then((m) => ({ default: m.LoginPage }))
);
const SignupPage = lazy(() =>
  import('./pages/SignupPage').then((m) => ({ default: m.SignupPage }))
);
const ForgotPasswordPage = lazy(() =>
  import('./pages/ForgotPasswordPage').then((m) => ({ default: m.ForgotPasswordPage }))
);
const ResetPasswordPage = lazy(() =>
  import('./pages/ResetPasswordPage').then((m) => ({ default: m.ResetPasswordPage }))
);
const NotFoundPage = lazy(() =>
  import('./pages/NotFoundPage').then((m) => ({ default: m.NotFoundPage }))
);

function RouteFallback() {
  return <div className="min-h-screen bg-[#F3F1EB]" aria-hidden="true" />;
}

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
    <ScrollReveal y={8} delay={0.04} className="max-w-5xl mx-auto px-4 sm:px-6">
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
  const [demoLoading, setDemoLoading] = useState(false);
  const [demoError, setDemoError] = useState('');
  const { loginAsDemo, isAuthenticated } = useAuth();
  const navigate = useNavigate();

  const handleOpenDemoDashboard = async () => {
    if (isAuthenticated) {
      navigate('/dashboard');
      return;
    }
    setDemoLoading(true);
    setDemoError('');
    try {
      await loginAsDemo();
      navigate('/dashboard');
    } catch (err) {
      setDemoError(err instanceof Error ? err.message : 'Could not open demo workspace.');
    } finally {
      setDemoLoading(false);
    }
  };

  return (
    <div id="top" className="min-h-screen bg-[#F3F1EB] text-[#141413]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2 focus:rounded-full focus:bg-[#141413] focus:text-[#F3F1EB] focus:text-[13px]"
      >
        Skip to content
      </a>

      <Navbar hideReminderCta />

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
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.28, ease: YAADSE_EASE }}
                className="text-[28px] sm:text-[44px] lg:text-[52px] font-normal leading-[1.06] tracking-[-0.032em] text-[#141413]"
              >
                Every dose remembered. Every call that matters.
              </motion.h1>

              <motion.p
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.26, delay: 0.04, ease: YAADSE_EASE }}
                className="mt-2.5 sm:mt-3 text-[13px] sm:text-[14.5px] text-[#5E5B54] max-w-md mx-auto leading-relaxed"
              >
                YaadSe tells you when your parents need to hear from you. It reminds them about medicines, checks how they feel, and lets you know when and why to call.
              </motion.p>

              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.24, delay: 0.08, ease: YAADSE_EASE }}
                className="mt-4 sm:mt-5 flex flex-wrap items-center justify-center gap-2.5 sm:gap-3"
              >
                {isAuthenticated ? (
                  <motion.div whileHover={{ y: -1 }} whileTap={{ scale: 0.97 }}>
                    <Link
                      to="/dashboard"
                      className="min-h-[40px] sm:min-h-[42px] px-6 sm:px-7 rounded-full yaadse-btn-black-premium text-[12.5px] sm:text-[13px] font-medium tracking-[-0.01em] inline-flex items-center justify-center whitespace-nowrap"
                    >
                      Open dashboard
                    </Link>
                  </motion.div>
                ) : (
                  <>
                    <motion.div whileHover={{ y: -1 }} whileTap={{ scale: 0.97 }}>
                      <Link
                        to="/login"
                        className="min-h-[40px] sm:min-h-[42px] px-6 sm:px-7 rounded-full yaadse-btn-black-premium text-[12.5px] sm:text-[13px] font-medium tracking-[-0.01em] inline-flex items-center justify-center whitespace-nowrap"
                      >
                        Sign in
                      </Link>
                    </motion.div>
                    <motion.button
                      type="button"
                      whileHover={{ y: -1 }}
                      whileTap={{ scale: 0.97 }}
                      disabled={demoLoading}
                      onClick={() => void handleOpenDemoDashboard()}
                      className="min-h-[40px] sm:min-h-[42px] px-6 sm:px-7 rounded-full yaadse-btn-black-premium text-[12.5px] sm:text-[13px] font-medium tracking-[-0.01em] inline-flex items-center justify-center cursor-pointer whitespace-nowrap disabled:opacity-60"
                    >
                      <span>{demoLoading ? 'Opening demo…' : 'Try demo'}</span>
                    </motion.button>
                  </>
                )}
              </motion.div>
              {demoError ? (
                <p role="alert" className="mt-2 text-[12px] text-[#8E241E]">
                  {demoError}
                </p>
              ) : null}

              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.24, delay: 0.1, ease: YAADSE_EASE }}
                className="mt-2.5 flex justify-center"
              >
                <Link
                  to="/demo"
                  className="group inline-flex items-center gap-1 text-[12px] text-[#5E5B54] hover:text-[#141413] transition-colors whitespace-nowrap"
                >
                  <HugeiconsIcon
                    icon={PlayIcon}
                    size={11}
                    strokeWidth={2}
                    aria-hidden="true"
                  />
                  <span className="underline underline-offset-4">Watch video walkthrough</span>
                </Link>
              </motion.div>
            </div>

            <motion.div
              id="call-demo"
              initial={{ opacity: 0, y: 12, scale: 0.99 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.32, delay: 0.08, ease: YAADSE_EASE }}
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
        <CtaSection
          isAuthenticated={isAuthenticated}
          demoLoading={demoLoading}
          onTryDemo={() => void handleOpenDemoDashboard()}
        />
      </main>

      <Footer />
    </div>
  );
}

function AnimatedRoutes() {
  return (
    <Suspense fallback={<RouteFallback />}>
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
    </Suspense>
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
