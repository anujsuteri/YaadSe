import { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { HugeiconsIcon } from '@hugeicons/react';
import { ArrowRight01Icon, Call02Icon } from '@hugeicons/core-free-icons';
import { Navbar } from '../components/Navbar';
import { Footer } from '../components/Footer';
import { ReminderModal } from '../components/ReminderModal';
import { FilledIcon, type FilledIconName } from '../components/dashboard/FilledIcon';
import { StatusBadge } from '../components/StatusBadge';
import { ScrollReveal, StaggerGroup, StaggerItem, YAADSE_EASE } from '../components/Reveal';
import { DISCLAIMER_TEXT, LANGUAGES } from '../data/content';

interface CapabilityItem {
  title: string;
  description: string;
  icon: FilledIconName;
  iconColor: string;
  availability: 'Preview ready' | 'Planned';
}

const CALL_CAPABILITIES: CapabilityItem[] = [
  {
    title: 'Medicine-name reminders',
    description:
      'Every reminder names the specific tablet or syrup so morning, afternoon, and night routines stay unmistakable.',
    icon: 'medicine',
    iconColor: 'text-[#D94E2A]',
    availability: 'Preview ready',
  },
  {
    title: 'Meal & timing instructions',
    description:
      'Include simple cues like "after breakfast" or "before dinner" alongside one or more daily call times.',
    icon: 'food',
    iconColor: 'text-[#2669AE]',
    availability: 'Preview ready',
  },
  {
    title: 'Any mobile or landline',
    description:
      'Designed around plain voice calls so parents never need to install an app, unlock a smartphone, or tap tiny buttons.',
    icon: 'phone',
    iconColor: 'text-[#141413]',
    availability: 'Preview ready',
  },
  {
    title: '12-language greeting previews',
    description:
      'Preview warm, clear greetings in English, Hindi, Bengali, Tamil, Telugu, Marathi, Gujarati, Kannada, Malayalam, Punjabi, Odia, and Assamese.',
    icon: 'chat',
    iconColor: 'text-[#736405]',
    availability: 'Preview ready',
  },
];

const SAFETY_CAPABILITIES: CapabilityItem[] = [
  {
    title: 'Gentle wellness check-in',
    description:
      'After confirming the dose, calls ask how they are feeling today — rested, tired, dizzy, or uncomfortable.',
    icon: 'heart',
    iconColor: 'text-[#B83E69]',
    availability: 'Preview ready',
  },
  {
    title: 'Plain-language statuses',
    description:
      'Every call maps to a clear status you can scan in seconds without reading long transcripts or medical jargon.',
    icon: 'checkCircle',
    iconColor: 'text-[#1E5C99]',
    availability: 'Preview ready',
  },
  {
    title: 'Problem alerts for family',
    description:
      'Skipped doses or reported discomfort surface immediately in the Alerts card with a direct tel: call link.',
    icon: 'alert',
    iconColor: 'text-[#C93B17]',
    availability: 'Preview ready',
  },
  {
    title: 'Retry & missed-call flow',
    description:
      'When the first ring goes unanswered, the schedule plans a gentle retry window before marking the dose No answer.',
    icon: 'callMissed',
    iconColor: 'text-[#A95308]',
    availability: 'Preview ready',
  },
];

const DASHBOARD_SCREENS: {
  title: string;
  routeLabel: string;
  description: string;
  to: string;
  icon: FilledIconName;
  iconColor: string;
}[] = [
  {
    title: 'Today overview',
    routeLabel: '/dashboard',
    description:
      'Plain-words status banner, active alerts, today’s dose list, latest call summary, and an interactive weekly EvilCharts bar chart.',
    to: '/dashboard',
    icon: 'home',
    iconColor: 'text-[#1E5C99]',
  },
  {
    title: 'Schedule builder',
    routeLabel: '/dashboard/schedule',
    description:
      'Elder details with +91 validation, call language selector, multi-time medicines, in-page delete confirmation, and live daily call count.',
    to: '/dashboard/schedule',
    icon: 'calendar',
    iconColor: 'text-[#736405]',
  },
  {
    title: 'Call history',
    routeLabel: '/dashboard/history',
    description:
      'Past calls grouped by date with All, Missed, and Problems filters, a mobile bottom sheet, desktop side panel, and Load more paging.',
    to: '/dashboard/history',
    icon: 'history',
    iconColor: 'text-[#A95308]',
  },
  {
    title: 'Family & alerts',
    routeLabel: '/dashboard/family',
    description:
      'Add, edit, or remove relatives, toggle problem and no-answer alerts per person, and preview device notification states.',
    to: '/dashboard/family',
    icon: 'family',
    iconColor: 'text-[#B83E69]',
  },
];

const ROADMAP_ITEMS: {
  title: string;
  description: string;
  icon: FilledIconName;
}[] = [
  {
    title: 'Live outbound calls via Sarvam Samvaad',
    description:
      'Connecting the reminder scheduler to real telephony and webhook summaries so calls ring parents automatically.',
    icon: 'callRinging',
  },
  {
    title: 'Past health-problem memory',
    description:
      'Bringing forward recent concerns like dizziness or knee stiffness so follow-up calls gently check if things improved.',
    icon: 'clock',
  },
  {
    title: 'Encrypted cloud database with row-level isolation',
    description:
      'Storing schedules, dose logs, call summaries, and family alert rules securely online with access restricted to authorised relatives.',
    icon: 'checkCircle',
  },
  {
    title: 'Push, WhatsApp & SMS alerts',
    description:
      'Delivering missed-call and problem alerts directly to each family member’s preferred device and channel.',
    icon: 'bell',
  },
];

export function FeaturesPage() {
  const [reminderOpen, setReminderOpen] = useState(false);

  return (
    <div id="top" className="min-h-screen bg-[#F3F1EB] text-[#141413]">
      <a
        href="#features-main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2 focus:rounded-full focus:bg-[#141413] focus:text-[#F3F1EB] focus:text-[13px]"
      >
        Skip to features content
      </a>

      <Navbar onOpenReminder={() => setReminderOpen(true)} />

      <main id="features-main" className="overflow-x-clip">
        {/* Hero */}
        <section className="pt-10 pb-10 sm:pt-14 sm:pb-12 relative">
          <div
            aria-hidden="true"
            className="hidden lg:block absolute top-10 right-0 w-44 h-24 ruled-lines-subtle pointer-events-none"
          />

          <div className="max-w-4xl mx-auto px-4 sm:px-6">
            <ScrollReveal className="text-center max-w-xl mx-auto">
              <p className="text-[12px] font-medium text-[#5E5B54] mb-2">
                Features
              </p>
              <h1 className="text-[30px] sm:text-[42px] font-normal leading-[1.06] tracking-[-0.03em] text-[#141413]">
                Thoughtful tools for calmer daily check-ins
              </h1>
              <p className="mt-3 text-[13.5px] sm:text-[14.5px] text-[#5E5B54] leading-relaxed">
                Explore what works in this interactive preview today and what is planned next for live automated calling.
              </p>
              <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                <motion.button
                  type="button"
                  whileHover={{ y: -1 }}
                  whileTap={{ scale: 0.97 }}
                  onClick={() => setReminderOpen(true)}
                  className="h-9 px-5 rounded-full yaadse-btn-dark text-[12.5px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <HugeiconsIcon icon={Call02Icon} size={13} strokeWidth={2} aria-hidden="true" />
                  <span>Set a reminder</span>
                </motion.button>
                <Link
                  to="/dashboard"
                  className="yaadse-arrow-link h-9 px-4 rounded-full yaadse-btn-soft text-[12.5px] font-medium inline-flex items-center gap-1.5"
                >
                  <span>Open dashboard</span>
                  <HugeiconsIcon
                    icon={ArrowRight01Icon}
                    size={13}
                    strokeWidth={2}
                    aria-hidden="true"
                    className="yaadse-arrow"
                  />
                </Link>
              </div>
            </ScrollReveal>

            {/* Matte gradient status legend frame */}
            <ScrollReveal delay={0.08} className="mt-8 sm:mt-10">
              <div className="ref-frame-gradient rounded-[22px] p-[6px]">
                <div className="rounded-[16px] yaadse-card px-5 py-5 sm:px-6 sm:py-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-[14px] font-medium text-[#141413]">
                      Four plain-language dose statuses
                    </p>
                    <p className="text-[12.5px] text-[#5E5B54] mt-0.5">
                      Every call summary resolves to one clear outcome across Today, History, and Alerts.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <StatusBadge status="taken" />
                    <StatusBadge status="not_taken" />
                    <StatusBadge status="no_answer" />
                    <StatusBadge status="upcoming" />
                  </div>
                </div>
              </div>
            </ScrollReveal>
          </div>
        </section>

        {/* Core reminder calls */}
        <section
          aria-labelledby="calls-heading"
          className="py-10 sm:py-14 bg-[#EAE7DF]/70 border-y border-[#141413]/7"
        >
          <div className="max-w-4xl mx-auto px-4 sm:px-6">
            <ScrollReveal className="mb-7 max-w-lg">
              <p className="text-[11.5px] font-medium uppercase tracking-[0.06em] text-[#5E5B54] mb-1.5">
                Core reminder calls
              </p>
              <h2
                id="calls-heading"
                className="text-[24px] sm:text-[30px] font-normal leading-[1.12] tracking-[-0.025em] text-[#141413]"
              >
                Built for ordinary phones and real routines
              </h2>
            </ScrollReveal>

            <StaggerGroup className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {CALL_CAPABILITIES.map((item) => (
                <StaggerItem key={item.title}>
                  <motion.article
                    whileHover={{ y: -2 }}
                    transition={{ duration: 0.2, ease: YAADSE_EASE }}
                    className="group h-full rounded-2xl yaadse-card p-5 flex flex-col justify-between gap-4 hover:border-[#141413]/15 transition-colors"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-2.5">
                        <span className="yaadse-icon-pop inline-flex">
                          <FilledIcon name={item.icon} size={17} className={item.iconColor} />
                        </span>
                        <span className="text-[11px] font-medium text-[#5E5B54]">
                          {item.availability}
                        </span>
                      </div>
                      <h3 className="text-[15.5px] font-medium text-[#141413] leading-snug">
                        {item.title}
                      </h3>
                      <p className="mt-1.5 text-[12.5px] text-[#5E5B54] leading-relaxed">
                        {item.description}
                      </p>
                    </div>
                  </motion.article>
                </StaggerItem>
              ))}
            </StaggerGroup>

            {/* Supported languages strip */}
            <ScrollReveal delay={0.08} className="mt-4">
              <div className="rounded-2xl yaadse-card px-4 py-3.5 sm:px-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px] text-[#141413]">
                  <span className="font-medium shrink-0">Languages previewed:</span>
                  <span className="text-[#5E5B54]">
                    {LANGUAGES.map((lang) => lang.name).join(' · ')}
                  </span>
                </div>
                <Link
                  to="/languages"
                  className="yaadse-arrow-link yaadse-underline text-[12px] font-medium text-[#141413] whitespace-nowrap shrink-0 inline-flex items-center gap-1"
                >
                  <span>Try greetings</span>
                  <HugeiconsIcon
                    icon={ArrowRight01Icon}
                    size={12}
                    strokeWidth={2}
                    aria-hidden="true"
                    className="yaadse-arrow"
                  />
                </Link>
              </div>
            </ScrollReveal>
          </div>
        </section>

        {/* Wellness & alert safety */}
        <section aria-labelledby="safety-heading" className="py-12 sm:py-16">
          <div className="max-w-4xl mx-auto px-4 sm:px-6">
            <ScrollReveal className="mb-7 max-w-lg">
              <p className="text-[11.5px] font-medium uppercase tracking-[0.06em] text-[#5E5B54] mb-1.5">
                Wellness &amp; alert safety
              </p>
              <h2
                id="safety-heading"
                className="text-[24px] sm:text-[30px] font-normal leading-[1.12] tracking-[-0.025em] text-[#141413]"
              >
                Know when a dose is missed or something feels off
              </h2>
            </ScrollReveal>

            <StaggerGroup className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {SAFETY_CAPABILITIES.map((item) => (
                <StaggerItem key={item.title}>
                  <motion.article
                    whileHover={{ y: -2 }}
                    transition={{ duration: 0.2, ease: YAADSE_EASE }}
                    className="group h-full rounded-2xl yaadse-card-sand p-5 flex flex-col gap-2 hover:border-[#141413]/15 transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2 mb-0.5">
                      <span className="yaadse-icon-pop inline-flex">
                        <FilledIcon name={item.icon} size={17} className={item.iconColor} />
                      </span>
                      <span className="text-[11px] font-medium text-[#5E5B54]">
                        {item.availability}
                      </span>
                    </div>
                    <h3 className="text-[15.5px] font-medium text-[#141413] leading-snug">
                      {item.title}
                    </h3>
                    <p className="text-[12.5px] text-[#5E5B54] leading-relaxed">
                      {item.description}
                    </p>
                  </motion.article>
                </StaggerItem>
              ))}
            </StaggerGroup>
          </div>
        </section>

        {/* Family dashboard screens */}
        <section
          aria-labelledby="dashboard-screens-heading"
          className="py-12 sm:py-16 bg-[#EAE7DF]/70 border-y border-[#141413]/7"
        >
          <div className="max-w-4xl mx-auto px-4 sm:px-6">
            <ScrollReveal className="mb-7 max-w-lg">
              <p className="text-[11.5px] font-medium uppercase tracking-[0.06em] text-[#5E5B54] mb-1.5">
                Family dashboard
              </p>
              <h2
                id="dashboard-screens-heading"
                className="text-[24px] sm:text-[30px] font-normal leading-[1.12] tracking-[-0.025em] text-[#141413]"
              >
                Four calm screens for checking in from anywhere
              </h2>
              <p className="mt-2 text-[13px] text-[#5E5B54] leading-relaxed">
                All four views are interactive in this preview using sample data and local React state.
              </p>
            </ScrollReveal>

            <StaggerGroup className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {DASHBOARD_SCREENS.map((screen) => (
                <StaggerItem key={screen.to}>
                  <Link
                    to={screen.to}
                    className="group yaadse-arrow-link yaadse-card-hover h-full rounded-2xl yaadse-card p-5 flex flex-col justify-between gap-4"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-2.5">
                        <span className="yaadse-icon-pop inline-flex">
                          <FilledIcon name={screen.icon} size={17} className={screen.iconColor} />
                        </span>
                        <span className="text-[11px] font-medium text-[#5E5B54] tabular-nums">
                          {screen.routeLabel}
                        </span>
                      </div>
                      <h3 className="text-[15.5px] font-medium text-[#141413] leading-snug">
                        {screen.title}
                      </h3>
                      <p className="mt-1.5 text-[12.5px] text-[#5E5B54] leading-relaxed">
                        {screen.description}
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1 text-[12px] font-medium text-[#141413]">
                      <span>Open screen</span>
                      <HugeiconsIcon
                        icon={ArrowRight01Icon}
                        size={12}
                        strokeWidth={2}
                        aria-hidden="true"
                        className="yaadse-arrow"
                      />
                    </span>
                  </Link>
                </StaggerItem>
              ))}
            </StaggerGroup>
          </div>
        </section>

        {/* Roadmap (Planned) */}
        <section aria-labelledby="roadmap-heading" className="py-12 sm:py-16">
          <div className="max-w-4xl mx-auto px-4 sm:px-6">
            <ScrollReveal className="mb-7 max-w-lg">
              <p className="text-[11.5px] font-medium uppercase tracking-[0.06em] text-[#5E5B54] mb-1.5">
                Planned for live calling
              </p>
              <h2
                id="roadmap-heading"
                className="text-[24px] sm:text-[30px] font-normal leading-[1.12] tracking-[-0.025em] text-[#141413]"
              >
                What we are connecting next
              </h2>
              <p className="mt-2 text-[13px] text-[#5E5B54] leading-relaxed">
                This repository is currently a frontend preview. Live telephony, database storage, and external alert delivery are not yet wired.
              </p>
            </ScrollReveal>

            <StaggerGroup className="rounded-2xl yaadse-card divide-y divide-[#141413]/7 overflow-hidden">
              {ROADMAP_ITEMS.map((item) => (
                <StaggerItem key={item.title} y={10}>
                  <div className="group px-5 py-4 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2.5 hover:bg-[#FAF9F5] transition-colors">
                    <div className="flex items-start gap-3 min-w-0">
                      <span className="yaadse-icon-pop inline-flex mt-0.5">
                        <FilledIcon name={item.icon} size={16} className="text-[#5E5B54]" />
                      </span>
                      <div className="min-w-0">
                        <h3 className="text-[14.5px] font-medium text-[#141413] leading-snug">
                          {item.title}
                        </h3>
                        <p className="mt-0.5 text-[12.5px] text-[#5E5B54] leading-relaxed max-w-[58ch]">
                          {item.description}
                        </p>
                      </div>
                    </div>
                    <span className="self-start shrink-0 px-2.5 py-0.5 rounded-full bg-[#EAE7DF] text-[11px] font-medium text-[#5E5B54]">
                      Planned
                    </span>
                  </div>
                </StaggerItem>
              ))}
            </StaggerGroup>

            {/* Bottom note & quick CTA */}
            <ScrollReveal delay={0.08} className="mt-10">
              <div className="ref-cta-gradient rounded-[24px] p-[6px]">
                <div className="rounded-[18px] yaadse-card px-6 py-8 sm:px-10 sm:py-10 text-center">
                  <h2 className="text-[22px] sm:text-[28px] font-normal tracking-[-0.025em] text-[#141413]">
                    Ready to try the reminder flow?
                  </h2>
                  <p className="mt-2 text-[13px] text-[#5E5B54] max-w-md mx-auto leading-relaxed">
                    {DISCLAIMER_TEXT}
                  </p>
                  <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                    <motion.button
                      type="button"
                      whileHover={{ y: -1 }}
                      whileTap={{ scale: 0.97 }}
                      onClick={() => setReminderOpen(true)}
                      className="h-9 px-5 rounded-full yaadse-btn-dark text-[12.5px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <HugeiconsIcon icon={Call02Icon} size={13} strokeWidth={2} aria-hidden="true" />
                      <span>Set a reminder</span>
                    </motion.button>
                    <Link
                      to="/dashboard"
                      className="yaadse-arrow-link h-9 px-4 rounded-full yaadse-btn-soft text-[12.5px] font-medium inline-flex items-center gap-1.5"
                    >
                      <span>Open dashboard</span>
                      <HugeiconsIcon
                        icon={ArrowRight01Icon}
                        size={13}
                        strokeWidth={2}
                        aria-hidden="true"
                        className="yaadse-arrow"
                      />
                    </Link>
                  </div>
                  <div className="mt-5 flex flex-wrap items-center justify-center gap-4 text-[12px] text-[#5E5B54]">
                    <Link to="/how-it-works" className="yaadse-underline hover:text-[#141413] transition-colors">
                      How it works
                    </Link>
                    <Link to="/privacy" className="yaadse-underline hover:text-[#141413] transition-colors">
                      Privacy Policy
                    </Link>
                    <Link to="/terms" className="yaadse-underline hover:text-[#141413] transition-colors">
                      Terms of Service
                    </Link>
                  </div>
                </div>
              </div>
            </ScrollReveal>
          </div>
        </section>
      </main>

      <Footer />

      <ReminderModal open={reminderOpen} onClose={() => setReminderOpen(false)} />
    </div>
  );
}
