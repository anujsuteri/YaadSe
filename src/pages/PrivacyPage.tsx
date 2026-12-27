import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { Navbar } from '../components/Navbar';
import { Footer } from '../components/Footer';
import { ReminderModal } from '../components/ReminderModal';
import { ScrollReveal, SPRING_SNAPPY } from '../components/Reveal';

const SECTIONS = [
  { id: 'scope', label: '1. Scope & preview status' },
  { id: 'collected', label: '2. Information we collect' },
  { id: 'use', label: '3. How we use information' },
  { id: 'calls', label: '4. Automated calls & voice' },
  { id: 'consent', label: '5. Elder consent' },
  { id: 'sharing', label: '6. Service providers & sharing' },
  { id: 'retention', label: '7. Retention & deletion' },
  { id: 'security', label: '8. Security practices' },
  { id: 'choices', label: '9. Your choices & rights' },
  { id: 'changes', label: '10. Changes to this policy' },
  { id: 'contact', label: '11. Contact' },
];

export function PrivacyPage() {
  const [reminderOpen, setReminderOpen] = useState(false);
  const [activeId, setActiveId] = useState(SECTIONS[0].id);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]?.target.id) {
          setActiveId(visible[0].target.id);
        }
      },
      { rootMargin: '-18% 0px -65% 0px', threshold: 0 }
    );
    SECTIONS.forEach(({ id }) => {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    });
    return () => observer.disconnect();
  }, []);

  return (
    <div className="min-h-screen bg-[#F3F1EB] text-[#141413]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2 focus:rounded-full focus:bg-[#141413] focus:text-[#F3F1EB] focus:text-[13px]"
      >
        Skip to content
      </a>

      <Navbar onOpenReminder={() => setReminderOpen(true)} />

      <main id="main-content" className="py-10 sm:py-14">
        <div className="max-w-4xl mx-auto px-4 sm:px-6">
          <ScrollReveal>
            <p className="text-[12px] font-medium text-[#5E5B54] mb-2">
              Legal · Last updated: Draft (pre-launch review)
            </p>
            <h1 className="text-[32px] sm:text-[42px] font-normal leading-[1.08] tracking-[-0.03em] text-[#141413]">
              Privacy Policy
            </h1>
            <p className="mt-3 text-[14px] text-[#5E5B54] max-w-2xl leading-relaxed">
              This policy explains how YaadSe intends to handle personal and medicine-reminder information when operating live calling services, and what applies in this current web preview.
            </p>
          </ScrollReveal>

          <ScrollReveal className="mt-6">
            <div className="rounded-xl bg-[#EAE7DF] border border-[#141413]/10 px-4 py-3.5 text-[12.5px] text-[#35332E] leading-relaxed">
              <strong>Preview notice:</strong> This application currently displays sample data in the browser for demonstration purposes. Before accepting real patient or family phone numbers in production, the service operator should replace the bracketed placeholders below (legal entity name, address, and contact email) and have this draft reviewed by qualified legal counsel.
            </div>
          </ScrollReveal>

          <div className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8">
            {/* Compact TOC */}
            <aside className="lg:col-span-4">
              <div className="lg:sticky lg:top-20 rounded-2xl yaadse-card p-4">
                <p className="text-[12px] font-medium text-[#141413] mb-2.5">
                  On this page
                </p>
                <nav aria-label="Privacy policy sections" className="flex flex-col gap-1">
                  {SECTIONS.map((section) => {
                    const isActive = activeId === section.id;
                    return (
                      <a
                        key={section.id}
                        href={`#${section.id}`}
                        onClick={() => setActiveId(section.id)}
                        className={`relative pl-3 text-[12px] py-0.5 transition-[color,transform] duration-150 hover:translate-x-0.5 ${
                          isActive
                            ? 'text-[#141413] font-medium'
                            : 'text-[#5E5B54] hover:text-[#141413]'
                        }`}
                      >
                        {isActive ? (
                          <motion.span
                            layoutId="privacy-toc-dot"
                            transition={SPRING_SNAPPY}
                            className="absolute left-0 top-1/2 -mt-[3px] w-1.5 h-1.5 rounded-full bg-[#FF7850]"
                          />
                        ) : null}
                        {section.label}
                      </a>
                    );
                  })}
                </nav>
              </div>
            </aside>

            {/* Editorial policy body */}
            <div className="lg:col-span-8 flex flex-col gap-6 text-[13.5px] text-[#2F2D29] leading-relaxed">
              <ScrollReveal y={14}>
                <section id="scope" className="scroll-mt-20 rounded-2xl yaadse-card p-5 sm:p-6">
                  <h2 className="text-[17px] font-medium text-[#141413] mb-2">
                    1. Scope &amp; preview status
                  </h2>
                  <p>
                    This Privacy Policy describes information practices for the YaadSe website, family dashboard, and scheduled voice-call reminder service operated by <strong>[Operator / Legal Entity Name]</strong> (&ldquo;YaadSe&rdquo;, &ldquo;we&rdquo;, &ldquo;us&rdquo;).
                  </p>
                  <p className="mt-2.5 text-[#5E5B54]">
                    In the current interactive preview, edits made on the schedule, history, or family screens are stored only in your browser session (or local preview state) and do not place live telephone calls.
                  </p>
                </section>
              </ScrollReveal>

              <ScrollReveal y={14}>
                <section id="collected" className="scroll-mt-20 rounded-2xl yaadse-card p-5 sm:p-6">
                  <h2 className="text-[17px] font-medium text-[#141413] mb-2">
                    2. Information we collect
                  </h2>
                  <p>When live calling features are enabled, YaadSe may collect only the information needed to deliver reminders and family updates:</p>
                  <ul className="mt-2.5 flex flex-col gap-1.5 list-disc pl-5 text-[#35332E]">
                    <li><strong>Elder profile details:</strong> name (or preferred form of address), phone number, and preferred call language.</li>
                    <li><strong>Reminder schedule details:</strong> medicine names, scheduled call times, and optional notes such as meal instructions (&ldquo;after breakfast&rdquo;).</li>
                    <li><strong>Call outcome summaries:</strong> timestamp, call duration, attempt count, dose status (Taken, Not taken, No answer), brief wellness response, and any discomfort reported during the call.</li>
                    <li><strong>Family member details:</strong> name, relation, phone number, and alert preferences (problem alerts, no-answer alerts).</li>
                    <li><strong>Device &amp; technical metadata:</strong> basic browser information, notification permission state, and error logs needed to keep the site reliable.</li>
                  </ul>
                </section>
              </ScrollReveal>

              <ScrollReveal y={14}>
                <section id="use" className="scroll-mt-20 rounded-2xl yaadse-card p-5 sm:p-6">
                  <h2 className="text-[17px] font-medium text-[#141413] mb-2">
                    3. How we use information
                  </h2>
                  <ul className="flex flex-col gap-1.5 list-disc pl-5 text-[#35332E]">
                    <li>Place scheduled medicine reminder calls and retry unanswered calls.</li>
                    <li>Generate plain-language call summaries and surface missed-call or problem alerts to authorised family members.</li>
                    <li>Respect language preferences and schedule updates made by the family.</li>
                    <li>Maintain service reliability, prevent misuse, and respond to support requests.</li>
                  </ul>
                  <p className="mt-2.5 text-[#5E5B54]">
                    We do not sell personal information or health-related reminder details to advertisers or data brokers.
                  </p>
                </section>
              </ScrollReveal>

              <ScrollReveal y={14}>
                <section id="calls" className="scroll-mt-20 rounded-2xl yaadse-card p-5 sm:p-6">
                  <h2 className="text-[17px] font-medium text-[#141413] mb-2">
                    4. Automated calls &amp; voice processing
                  </h2>
                  <p>
                    To hold spoken conversations in multiple languages, live reminder calls rely on telephony carriers and speech/language processing infrastructure (including speech recognition, text-to-speech, and language models). Audio or transcripts are processed strictly to understand whether the dose was taken, note reported feelings, and create the family summary.
                  </p>
                  <p className="mt-2.5 text-[#5E5B54]">
                    Where call recordings are not required for the core reminder flow, operators should keep recording off by default or clearly inform call recipients before enabling it.
                  </p>
                </section>
              </ScrollReveal>

              <ScrollReveal y={14}>
                <section id="consent" className="scroll-mt-20 rounded-2xl yaadse-card p-5 sm:p-6">
                  <h2 className="text-[17px] font-medium text-[#141413] mb-2">
                    5. Elder consent &amp; family responsibilities
                  </h2>
                  <p>
                    Because YaadSe places automated phone calls to another person, the family member who sets up a schedule must confirm that the call recipient knows about and consents to receiving automated reminder calls and having brief call summaries shared with selected family contacts.
                  </p>
                  <p className="mt-2.5 text-[#5E5B54]">
                    Call recipients may ask a family member to pause or stop calls at any time, and any live deployment should honour opt-out requests promptly.
                  </p>
                </section>
              </ScrollReveal>

              <ScrollReveal y={14}>
                <section id="sharing" className="scroll-mt-20 rounded-2xl yaadse-card p-5 sm:p-6">
                  <h2 className="text-[17px] font-medium text-[#141413] mb-2">
                    6. Service providers &amp; sharing
                  </h2>
                  <p>We share information only in these limited cases:</p>
                  <ul className="mt-2.5 flex flex-col gap-1.5 list-disc pl-5 text-[#35332E]">
                    <li><strong>Selected family members:</strong> dose statuses, wellness summaries, and alerts are visible only to contacts added to that family’s dashboard.</li>
                    <li><strong>Infrastructure providers:</strong> cloud hosting, database, notification, telephony, and voice/AI vendors (for example, speech services such as Sarvam when configured in production) strictly to operate the service on our behalf.</li>
                    <li><strong>Legal obligations:</strong> if required by applicable law, court order, or to protect someone from serious harm.</li>
                  </ul>
                </section>
              </ScrollReveal>

              <ScrollReveal y={14}>
                <section id="retention" className="scroll-mt-20 rounded-2xl yaadse-card p-5 sm:p-6">
                  <h2 className="text-[17px] font-medium text-[#141413] mb-2">
                    7. Data retention &amp; deletion
                  </h2>
                  <p>
                    Reminder schedules and call summaries are kept only for as long as needed to provide the service and display recent call history, or until you request deletion. When an account or elder profile is deleted, active schedules stop and associated records are removed from active systems within a reasonable operational window, subject to any legal retention obligations.
                  </p>
                </section>
              </ScrollReveal>

              <ScrollReveal y={14}>
                <section id="security" className="scroll-mt-20 rounded-2xl yaadse-card p-5 sm:p-6">
                  <h2 className="text-[17px] font-medium text-[#141413] mb-2">
                    8. Security practices
                  </h2>
                  <p>
                    We aim to use reasonable administrative and technical safeguards appropriate to the data handled, such as encrypted transport (HTTPS), restricted access controls, and minimal data collection.
                  </p>
                  <p className="mt-2.5 text-[#5E5B54]">
                    No online or telephone service can guarantee absolute security. YaadSe does not currently claim third-party certifications such as HIPAA, SOC 2, or ISO 27001.
                  </p>
                </section>
              </ScrollReveal>

              <ScrollReveal y={14}>
                <section id="choices" className="scroll-mt-20 rounded-2xl yaadse-card p-5 sm:p-6">
                  <h2 className="text-[17px] font-medium text-[#141413] mb-2">
                    9. Your choices &amp; rights
                  </h2>
                  <p>
                    Depending on applicable law (such as India’s Digital Personal Data Protection Act, 2023, where applicable), you may have the right to access, correct, or delete personal information, withdraw consent for automated calls, or raise a grievance about how information is handled.
                  </p>
                  <p className="mt-2.5 text-[#5E5B54]">
                    Family members can also control browser notification permissions directly in their device settings at any time.
                  </p>
                </section>
              </ScrollReveal>

              <ScrollReveal y={14}>
                <section id="changes" className="scroll-mt-20 rounded-2xl yaadse-card p-5 sm:p-6">
                  <h2 className="text-[17px] font-medium text-[#141413] mb-2">
                    10. Changes to this policy
                  </h2>
                  <p>
                    We may update this policy as YaadSe evolves from preview to live calling or as legal requirements change. When we make meaningful changes, we will update the date at the top of this page and provide clear notice inside the app.
                  </p>
                </section>
              </ScrollReveal>

              <ScrollReveal y={14}>
                <section id="contact" className="scroll-mt-20 rounded-2xl yaadse-card-sand p-5 sm:p-6">
                  <h2 className="text-[17px] font-medium text-[#141413] mb-2">
                    11. Contact
                  </h2>
                  <p>
                    Before launching live user accounts, insert your verified privacy / grievance contact details here:
                  </p>
                  <dl className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[12.5px]">
                    <div>
                      <dt className="text-[#5E5B54]">Operator</dt>
                      <dd className="text-[#141413] font-medium">[Operator / Legal Entity Name]</dd>
                    </div>
                    <div>
                      <dt className="text-[#5E5B54]">Privacy email</dt>
                      <dd className="text-[#141413] font-medium">[privacy@yourdomain.com]</dd>
                    </div>
                    <div>
                      <dt className="text-[#5E5B54]">Location</dt>
                      <dd className="text-[#141413] font-medium">[City, State, Country]</dd>
                    </div>
                  </dl>
                </section>
              </ScrollReveal>

              <ScrollReveal y={10}>
                <div className="pt-2 flex flex-wrap items-center justify-between gap-3 text-[12.5px] text-[#5E5B54]">
                  <Link to="/how-it-works" className="yaadse-underline text-[#141413] transition-colors">
                    How YaadSe works
                  </Link>
                  <Link to="/terms" className="yaadse-underline text-[#141413] transition-colors">
                    Read Terms of Service
                  </Link>
                </div>
              </ScrollReveal>
            </div>
          </div>
        </div>
      </main>

      <Footer />
      <ReminderModal open={reminderOpen} onClose={() => setReminderOpen(false)} />
    </div>
  );
}
