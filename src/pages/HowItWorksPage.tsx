import { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { HugeiconsIcon } from '@hugeicons/react';
import {
  ArrowRight01Icon,
  Call02Icon,
  CheckmarkCircle02Icon,
  CancelCircleIcon,
} from '@hugeicons/core-free-icons';
import { Navbar } from '../components/Navbar';
import { Footer } from '../components/Footer';
import { ReminderModal } from '../components/ReminderModal';
import { FilledIcon, type FilledIconName } from '../components/dashboard/FilledIcon';
import { ScrollReveal, StaggerGroup, StaggerItem, YAADSE_EASE } from '../components/Reveal';
import { StatusBadge } from '../components/StatusBadge';
import { DISCLAIMER_TEXT } from '../data/content';

interface WorkflowStep {
  number: string;
  title: string;
  summary: string;
  icon: FilledIconName;
  iconColor: string;
  points: string[];
}

const WORKFLOW_STEPS: WorkflowStep[] = [
  {
    number: '01',
    title: 'Set up their reminder schedule',
    summary:
      'Add the elder’s phone number (+91 mobile or landline), preferred language, and each medicine with its meal note.',
    icon: 'calendar',
    iconColor: 'text-[#2669AE]',
    points: [
      'No app installation or smartphone required on their side.',
      'Group multiple call times under one medicine or add separate routines.',
      'Update times, meal notes, or pause calls whenever plans change.',
    ],
  },
  {
    number: '02',
    title: 'YaadSe places a calm voice call',
    summary:
      'At the scheduled time, an automated voice call greets your loved one clearly in the language they speak comfortably.',
    icon: 'callRinging',
    iconColor: 'text-[#D94E2A]',
    points: [
      'Names the exact medicine and whether it is before or after food.',
      'Listens for a simple confirmation — taken, not taken, or waiting to eat.',
      'Follows up with a brief wellness check asking how they are feeling today.',
    ],
  },
  {
    number: '03',
    title: 'Gentle retry if they miss the ring',
    summary:
      'People step away from their phone or rest during the day. YaadSe retries after a short interval before alerting you.',
    icon: 'callMissed',
    iconColor: 'text-[#C76512]',
    points: [
      'If unanswered on the first attempt, a retry call is placed on a gentle window.',
      'If there is still no answer, the dose is logged as "No answer".',
      'Family members with missed-call alerts enabled are prompted to check in directly.',
    ],
  },
  {
    number: '04',
    title: 'You read a plain-language summary',
    summary:
      'Immediately after each call, the dashboard records the outcome so family members know how today is going in seconds.',
    icon: 'chat',
    iconColor: 'text-[#4D4508]',
    points: [
      'Statuses use clear labels: Taken, Not taken, No answer, or Upcoming.',
      'Call notes highlight reported mood, meals, and any discomfort mentioned.',
      'If a dose is skipped or a problem is reported, a problem alert surfaces at the top.',
    ],
  },
];

const DASHBOARD_PAGES: {
  title: string;
  description: string;
  to: string;
  icon: FilledIconName;
}[] = [
  {
    title: 'Today',
    description: 'At-a-glance status card, active alerts, today’s doses, and weekly chart.',
    to: '/dashboard',
    icon: 'home',
  },
  {
    title: 'Schedule',
    description: 'Manage the elder’s phone number, language, medicines, and daily call times.',
    to: '/dashboard/schedule',
    icon: 'calendar',
  },
  {
    title: 'History',
    description: 'Browse past calls grouped by date with filters for missed and problem calls.',
    to: '/dashboard/history',
    icon: 'history',
  },
  {
    title: 'Family',
    description: 'Choose which family members receive problem alerts and missed-call alerts.',
    to: '/dashboard/family',
    icon: 'family',
  },
];

const DOES_LIST = [
  'Places scheduled voice calls to regular mobile or landline numbers.',
  'Reminds the listener by medicine name and optional meal instruction.',
  'Asks simple confirmation and wellness questions in their chosen language.',
  'Logs outcomes clearly and surfaces alerts for family follow-up.',
];

const DOES_NOT_LIST = [
  'Does not prescribe, change, or verify medication dosages.',
  'Does not diagnose symptoms or replace a doctor, nurse, or pharmacist.',
  'Does not act as an emergency dispatch or fall-detection service.',
  'Does not guarantee call delivery during carrier outages or blocked numbers.',
];

export function HowItWorksPage() {
  const [reminderOpen, setReminderOpen] = useState(false);

  return (
    <div className="min-h-screen bg-[#F3F1EB] text-[#141413]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2 focus:rounded-full focus:bg-[#141413] focus:text-[#F3F1EB] focus:text-[13px]"
      >
        Skip to content
      </a>

      <Navbar onOpenReminder={() => setReminderOpen(true)} />

      <main id="main-content">
        {/* Hero */}
        <section className="relative pt-10 pb-10 sm:pt-14 sm:pb-14 overflow-x-clip">
          <div
            aria-hidden="true"
            className="hidden lg:block absolute top-10 right-0 w-44 h-24 ruled-lines-subtle pointer-events-none"
          />
          <div className="max-w-4xl mx-auto px-4 sm:px-6 text-center">
            <ScrollReveal>
              <p className="text-[12px] font-medium text-[#5E5B54] mb-2">
                How YaadSe works
              </p>
              <h1 className="text-[32px] sm:text-[42px] lg:text-[48px] font-normal leading-[1.06] tracking-[-0.03em] text-[#141413] max-w-2xl mx-auto">
                Simple phone calls that keep everyone in the loop.
              </h1>
              <p className="mt-3 text-[14px] sm:text-[15px] text-[#5E5B54] max-w-xl mx-auto leading-relaxed">
                Designed for older adults who prefer answering a familiar phone call over navigating another app, and for families living away who want calm clarity.
              </p>

              <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
                <motion.button
                  type="button"
                  whileHover={{ y: -1 }}
                  whileTap={{ scale: 0.97 }}
                  onClick={() => setReminderOpen(true)}
                  className="min-h-[38px] px-5 rounded-full yaadse-btn-dark text-[12.5px] font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <HugeiconsIcon icon={Call02Icon} size={13} strokeWidth={2} aria-hidden="true" />
                  <span>Set a reminder</span>
                </motion.button>
                <Link
                  to="/dashboard"
                  className="yaadse-arrow-link min-h-[38px] px-5 rounded-full yaadse-btn-soft text-[12.5px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <span>Preview dashboard</span>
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
          </div>
        </section>

        {/* Detailed 4-step workflow */}
        <section className="py-10 sm:py-14 bg-[#EAE7DF]/75 border-y border-[#141413]/7">
          <div className="max-w-4xl mx-auto px-4 sm:px-6">
            <ScrollReveal className="mb-8">
              <h2 className="text-[24px] sm:text-[30px] font-normal tracking-[-0.025em] text-[#141413]">
                From schedule to family update
              </h2>
              <p className="mt-1.5 text-[13.5px] text-[#5E5B54] max-w-lg">
                Every scheduled reminder follows the same predictable, gentle sequence.
              </p>
            </ScrollReveal>

            <StaggerGroup className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {WORKFLOW_STEPS.map((step) => (
                <StaggerItem key={step.number}>
                  <motion.article
                    whileHover={{ y: -2 }}
                    transition={{ duration: 0.2, ease: YAADSE_EASE }}
                    className="group h-full rounded-2xl yaadse-card p-5 sm:p-6 flex flex-col gap-3 hover:border-[#141413]/15 transition-colors"
                  >
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-2">
                        <span className="yaadse-icon-pop inline-flex">
                          <FilledIcon name={step.icon} size={18} className={step.iconColor} />
                        </span>
                        <span className="text-[11.5px] font-medium text-[#5E5B54] tabular-nums">
                          Step {step.number}
                        </span>
                      </span>
                    </div>

                    <h3 className="text-[16.5px] font-medium text-[#141413] leading-snug">
                      {step.title}
                    </h3>
                    <p className="text-[13px] text-[#5E5B54] leading-relaxed">
                      {step.summary}
                    </p>

                    <ul className="mt-1 pt-3 border-t border-[#141413]/7 flex flex-col gap-1.5 text-[12.5px] text-[#35332E]">
                      {step.points.map((point) => (
                        <li key={point} className="flex items-start gap-2">
                          <span
                            aria-hidden="true"
                            className="w-1.5 h-1.5 rounded-full bg-[#141413]/45 mt-1.5 shrink-0"
                          />
                          <span>{point}</span>
                        </li>
                      ))}
                    </ul>
                  </motion.article>
                </StaggerItem>
              ))}
            </StaggerGroup>
          </div>
        </section>

        {/* Status labels explained */}
        <section className="py-12 sm:py-16">
          <div className="max-w-4xl mx-auto px-4 sm:px-6">
            <ScrollReveal>
              <div className="rounded-2xl yaadse-card-elevated p-5 sm:p-7">
                <h2 className="text-[20px] sm:text-[24px] font-normal tracking-[-0.02em] text-[#141413]">
                  How call outcomes are labelled
                </h2>
                <p className="mt-1.5 text-[13px] text-[#5E5B54] max-w-lg">
                  Every call produces one clear status so you can scan the day without reading long transcripts.
                </p>

                <StaggerGroup className="mt-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3" stagger={0.055}>
                  <StaggerItem y={12}>
                    <motion.div
                      whileHover={{ y: -2 }}
                      transition={{ duration: 0.18, ease: YAADSE_EASE }}
                      className="h-full rounded-xl bg-[#F8F6F1] border border-[#141413]/8 p-3.5 flex flex-col gap-2 hover:border-[#141413]/16 transition-colors"
                    >
                      <StatusBadge status="taken" />
                      <p className="text-[12px] text-[#5E5B54] leading-snug">
                        They answered and confirmed taking the scheduled dose.
                      </p>
                    </motion.div>
                  </StaggerItem>
                  <StaggerItem y={12}>
                    <motion.div
                      whileHover={{ y: -2 }}
                      transition={{ duration: 0.18, ease: YAADSE_EASE }}
                      className="h-full rounded-xl bg-[#F8F6F1] border border-[#141413]/8 p-3.5 flex flex-col gap-2 hover:border-[#141413]/16 transition-colors"
                    >
                      <StatusBadge status="not_taken" />
                      <p className="text-[12px] text-[#5E5B54] leading-snug">
                        They answered but skipped, delayed, or reported discomfort.
                      </p>
                    </motion.div>
                  </StaggerItem>
                  <StaggerItem y={12}>
                    <motion.div
                      whileHover={{ y: -2 }}
                      transition={{ duration: 0.18, ease: YAADSE_EASE }}
                      className="h-full rounded-xl bg-[#F8F6F1] border border-[#141413]/8 p-3.5 flex flex-col gap-2 hover:border-[#141413]/16 transition-colors"
                    >
                      <StatusBadge status="no_answer" />
                      <p className="text-[12px] text-[#5E5B54] leading-snug">
                        No answer after the initial call and retry window.
                      </p>
                    </motion.div>
                  </StaggerItem>
                  <StaggerItem y={12}>
                    <motion.div
                      whileHover={{ y: -2 }}
                      transition={{ duration: 0.18, ease: YAADSE_EASE }}
                      className="h-full rounded-xl bg-[#F8F6F1] border border-[#141413]/8 p-3.5 flex flex-col gap-2 hover:border-[#141413]/16 transition-colors"
                    >
                      <StatusBadge status="scheduled" />
                      <p className="text-[12px] text-[#5E5B54] leading-snug">
                        Queued for a later call time today.
                      </p>
                    </motion.div>
                  </StaggerItem>
                </StaggerGroup>
              </div>
            </ScrollReveal>
          </div>
        </section>

        {/* Dashboard guide */}
        <section className="py-10 sm:py-14 bg-[#EAE7DF]/55 border-y border-[#141413]/7">
          <div className="max-w-4xl mx-auto px-4 sm:px-6">
            <ScrollReveal className="mb-6">
              <h2 className="text-[24px] sm:text-[30px] font-normal tracking-[-0.025em] text-[#141413]">
                Explore the family dashboard
              </h2>
              <p className="mt-1.5 text-[13.5px] text-[#5E5B54]">
                The interactive preview currently uses sample data so you can explore every screen before setting up live calls.
              </p>
            </ScrollReveal>

            <StaggerGroup className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {DASHBOARD_PAGES.map((page) => (
                <StaggerItem key={page.to}>
                  <Link
                    to={page.to}
                    className="group yaadse-arrow-link yaadse-card-hover h-full rounded-2xl yaadse-card p-4 flex flex-col justify-between gap-3"
                  >
                    <div>
                      <span className="yaadse-icon-pop inline-flex">
                        <FilledIcon name={page.icon} size={18} className="text-[#141413]" />
                      </span>
                      <h3 className="mt-2.5 text-[14.5px] font-medium text-[#141413]">
                        {page.title}
                      </h3>
                      <p className="mt-1 text-[12px] text-[#5E5B54] leading-relaxed">
                        {page.description}
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1 text-[12px] font-medium text-[#141413]">
                      <span>Open</span>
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

        {/* Honest boundaries */}
        <section className="py-12 sm:py-16">
          <div className="max-w-4xl mx-auto px-4 sm:px-6">
            <ScrollReveal className="mb-6">
              <h2 className="text-[24px] sm:text-[30px] font-normal tracking-[-0.025em] text-[#141413]">
                What YaadSe does — and does not do
              </h2>
            </ScrollReveal>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <ScrollReveal>
                <div className="h-full rounded-2xl yaadse-card p-5 sm:p-6">
                  <h3 className="text-[15px] font-medium text-[#141413] inline-flex items-center gap-2 mb-3">
                    <HugeiconsIcon
                      icon={CheckmarkCircle02Icon}
                      size={16}
                      strokeWidth={2}
                      className="text-[#4D4508]"
                      aria-hidden="true"
                    />
                    <span>What it does</span>
                  </h3>
                  <ul className="flex flex-col gap-2 text-[13px] text-[#35332E] leading-relaxed">
                    {DOES_LIST.map((item) => (
                      <li key={item} className="flex items-start gap-2">
                        <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-[#CFBD3D] mt-2 shrink-0" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </ScrollReveal>

              <ScrollReveal delay={0.08}>
                <div className="h-full rounded-2xl yaadse-card-sand p-5 sm:p-6">
                  <h3 className="text-[15px] font-medium text-[#141413] inline-flex items-center gap-2 mb-3">
                    <HugeiconsIcon
                      icon={CancelCircleIcon}
                      size={16}
                      strokeWidth={2}
                      className="text-[#8F2D14]"
                      aria-hidden="true"
                    />
                    <span>What it does not do</span>
                  </h3>
                  <ul className="flex flex-col gap-2 text-[13px] text-[#35332E] leading-relaxed">
                    {DOES_NOT_LIST.map((item) => (
                      <li key={item} className="flex items-start gap-2">
                        <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-[#FF7850] mt-2 shrink-0" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </ScrollReveal>
            </div>

            <ScrollReveal className="mt-6">
              <div className="rounded-xl bg-[#EAE7DF] border border-[#141413]/10 px-4 py-3 text-[12.5px] text-[#35332E] leading-relaxed">
                <strong>Important notice:</strong> {DISCLAIMER_TEXT} In an urgent medical situation, please call your local emergency number directly (for example, <strong>112</strong> in India).
              </div>
            </ScrollReveal>

            <ScrollReveal className="mt-8 flex flex-wrap items-center justify-between gap-3 pt-6 border-t border-[#141413]/10 text-[12.5px] text-[#5E5B54]">
              <span>Questions about how call data is handled?</span>
              <div className="flex items-center gap-4">
                <Link to="/privacy" className="yaadse-underline text-[#141413] transition-colors">
                  Privacy Policy
                </Link>
                <Link to="/terms" className="yaadse-underline text-[#141413] transition-colors">
                  Terms of Service
                </Link>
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
