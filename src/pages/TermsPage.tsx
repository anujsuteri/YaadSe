import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { Navbar } from '../components/Navbar';
import { Footer } from '../components/Footer';
import { ReminderModal } from '../components/ReminderModal';
import { ScrollReveal, SPRING_SNAPPY } from '../components/Reveal';
import { DISCLAIMER_TEXT } from '../data/content';

const SECTIONS = [
  { id: 'acceptance', label: '1. Acceptance of terms' },
  { id: 'medical', label: '2. Not medical or emergency care' },
  { id: 'service', label: '3. Service description & limits' },
  { id: 'consent', label: '4. Eligibility & call consent' },
  { id: 'accuracy', label: '5. Schedule accuracy' },
  { id: 'acceptable-use', label: '6. Acceptable use' },
  { id: 'privacy', label: '7. Privacy' },
  { id: 'ip', label: '8. Intellectual property' },
  { id: 'liability', label: '9. Disclaimers & liability' },
  { id: 'termination', label: '10. Pausing & termination' },
  { id: 'changes', label: '11. Changes to these terms' },
  { id: 'law', label: '12. Governing law & contact' },
];

export function TermsPage() {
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
              Terms of Service
            </h1>
            <p className="mt-3 text-[14px] text-[#5E5B54] max-w-2xl leading-relaxed">
              These Terms of Service set out the straightforward rules and boundaries for using YaadSe’s medicine reminder calls and family dashboard.
            </p>
          </ScrollReveal>

          {/* Prominent safety callout */}
          <ScrollReveal className="mt-6">
            <div className="rounded-2xl bg-[#FF7850]/18 border border-[#FF7850]/35 px-4 py-4 sm:px-5 text-[13px] text-[#141413] leading-relaxed">
              <strong className="font-medium">Not medical advice or emergency services:</strong>{' '}
              {DISCLAIMER_TEXT} If a family member experiences severe symptoms, a fall, chest pain, or any medical emergency, contact local emergency services immediately (for example, <strong>112</strong> in India) or a licensed doctor. Do not wait for a YaadSe reminder or alert.
            </div>
          </ScrollReveal>

          <ScrollReveal className="mt-3">
            <div className="rounded-xl bg-[#EAE7DF] border border-[#141413]/10 px-4 py-3 text-[12px] text-[#5E5B54] leading-relaxed">
              <strong>Pre-launch draft note:</strong> Bracketed placeholders below must be completed with the operator’s real legal entity, governing jurisdiction, and support contact before commercial release.
            </div>
          </ScrollReveal>

          <div className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8">
            <aside className="lg:col-span-4">
              <div className="lg:sticky lg:top-20 rounded-2xl yaadse-card p-4">
                <p className="text-[12px] font-medium text-[#141413] mb-2.5">
                  On this page
                </p>
                <nav aria-label="Terms of service sections" className="flex flex-col gap-1">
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
                            layoutId="terms-toc-dot"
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

            <div className="lg:col-span-8 flex flex-col gap-6 text-[13.5px] text-[#2F2D29] leading-relaxed">
              <ScrollReveal y={14}>
                <section id="acceptance" className="scroll-mt-20 rounded-2xl yaadse-card p-5 sm:p-6">
                  <h2 className="text-[17px] font-medium text-[#141413] mb-2">
                    1. Acceptance of terms
                  </h2>
                  <p>
                    By accessing or using YaadSe, operated by <strong>[Operator / Legal Entity Name]</strong>, you agree to these Terms of Service. If you do not agree with these terms, please do not use the service.
                  </p>
                </section>
              </ScrollReveal>

              <ScrollReveal y={14}>
                <section id="medical" className="scroll-mt-20 rounded-2xl yaadse-card p-5 sm:p-6">
                  <h2 className="text-[17px] font-medium text-[#141413] mb-2">
                    2. Not medical advice or emergency care
                  </h2>
                  <p>
                    YaadSe is strictly a scheduling, reminder-call, and family communication aid. It does not provide medical advice, diagnosis, clinical monitoring, or treatment, and it does not verify prescriptions or safe dosage amounts.
                  </p>
                  <p className="mt-2.5 text-[#5E5B54]">
                    Always follow the instructions of a qualified healthcare professional when setting or changing medicine times.
                  </p>
                </section>
              </ScrollReveal>

              <ScrollReveal y={14}>
                <section id="service" className="scroll-mt-20 rounded-2xl yaadse-card p-5 sm:p-6">
                  <h2 className="text-[17px] font-medium text-[#141413] mb-2">
                    3. Service description &amp; operational limits
                  </h2>
                  <p>
                    When live calling is active, YaadSe places automated voice calls to the phone number you configure, asks whether the scheduled dose was taken, performs a brief wellness check-in, and summarizes the response for authorised family contacts.
                  </p>
                  <p className="mt-2.5 text-[#5E5B54]">
                    Call timing and delivery depend on external telecom networks, mobile reception, Do-Not-Disturb settings, call blockers, and third-party voice infrastructure. Calls can occasionally be delayed, dropped, misheard, or unanswered. YaadSe should never be relied upon as the sole safeguard for life-critical medication.
                  </p>
                </section>
              </ScrollReveal>

              <ScrollReveal y={14}>
                <section id="consent" className="scroll-mt-20 rounded-2xl yaadse-card p-5 sm:p-6">
                  <h2 className="text-[17px] font-medium text-[#141413] mb-2">
                    4. Eligibility &amp; recipient consent
                  </h2>
                  <p>
                    You must be legally capable of agreeing to these terms in your jurisdiction. Before scheduling calls to any phone number, you confirm that you have the recipient’s permission (or lawful authority to act on their behalf) to:
                  </p>
                  <ul className="mt-2.5 flex flex-col gap-1.5 list-disc pl-5 text-[#35332E]">
                    <li>Receive automated reminder and check-in phone calls from YaadSe; and</li>
                    <li>Share short call summaries and alert notifications with the family members you add.</li>
                  </ul>
                </section>
              </ScrollReveal>

              <ScrollReveal y={14}>
                <section id="accuracy" className="scroll-mt-20 rounded-2xl yaadse-card p-5 sm:p-6">
                  <h2 className="text-[17px] font-medium text-[#141413] mb-2">
                    5. Account &amp; schedule accuracy
                  </h2>
                  <p>
                    You are responsible for keeping phone numbers, medicine names, meal instructions, call times, time zones, and language settings accurate and up to date. Review any new or edited schedule carefully after saving it, and keep family contact numbers current so alerts reach the right person.
                  </p>
                </section>
              </ScrollReveal>

              <ScrollReveal y={14}>
                <section id="acceptable-use" className="scroll-mt-20 rounded-2xl yaadse-card p-5 sm:p-6">
                  <h2 className="text-[17px] font-medium text-[#141413] mb-2">
                    6. Acceptable use
                  </h2>
                  <p>You agree not to use YaadSe to:</p>
                  <ul className="mt-2.5 flex flex-col gap-1.5 list-disc pl-5 text-[#35332E]">
                    <li>Place unsolicited, harassing, spam, or deceptive calls to anyone without consent.</li>
                    <li>Enter false emergency information or impersonate medical authorities.</li>
                    <li>Interfere with, probe, or attempt to disrupt the service or its underlying networks.</li>
                  </ul>
                </section>
              </ScrollReveal>

              <ScrollReveal y={14}>
                <section id="privacy" className="scroll-mt-20 rounded-2xl yaadse-card p-5 sm:p-6">
                  <h2 className="text-[17px] font-medium text-[#141413] mb-2">
                    7. Privacy
                  </h2>
                  <p>
                    Our collection and use of information is described in the{' '}
                    <Link to="/privacy" className="text-[#141413] font-medium underline underline-offset-4">
                      Privacy Policy
                    </Link>
                    . By using YaadSe, you acknowledge how information is handled as set out there.
                  </p>
                </section>
              </ScrollReveal>

              <ScrollReveal y={14}>
                <section id="ip" className="scroll-mt-20 rounded-2xl yaadse-card p-5 sm:p-6">
                  <h2 className="text-[17px] font-medium text-[#141413] mb-2">
                    8. Intellectual property
                  </h2>
                  <p>
                    The YaadSe name, logo, interface design, and original copy belong to <strong>[Operator / Legal Entity Name]</strong> or its licensors. Third-party trademarks and wordmarks (such as partner logos shown for attribution) remain the property of their respective owners.
                  </p>
                </section>
              </ScrollReveal>

              <ScrollReveal y={14}>
                <section id="liability" className="scroll-mt-20 rounded-2xl yaadse-card p-5 sm:p-6">
                  <h2 className="text-[17px] font-medium text-[#141413] mb-2">
                    9. Disclaimers &amp; limitation of liability
                  </h2>
                  <p>
                    To the maximum extent permitted by applicable law, YaadSe is provided &ldquo;as is&rdquo; and &ldquo;as available&rdquo; without warranties of uninterrupted availability, complete accuracy of automated speech recognition, or fitness for medical purposes.
                  </p>
                  <p className="mt-2.5 text-[#5E5B54]">
                    To the extent permitted by law, YaadSe and its operator will not be liable for indirect, incidental, or consequential damages arising from missed, delayed, or misclassified reminder calls, carrier outages, or inaccurate schedule entries. Nothing in these terms limits liability that cannot legally be excluded.
                  </p>
                </section>
              </ScrollReveal>

              <ScrollReveal y={14}>
                <section id="termination" className="scroll-mt-20 rounded-2xl yaadse-card p-5 sm:p-6">
                  <h2 className="text-[17px] font-medium text-[#141413] mb-2">
                    10. Pausing, suspension &amp; termination
                  </h2>
                  <p>
                    You may pause or remove scheduled reminders at any time. We may suspend or restrict access if a number opts out of calls, if we suspect misuse or spam, or if required to protect service reliability or comply with law.
                  </p>
                </section>
              </ScrollReveal>

              <ScrollReveal y={14}>
                <section id="changes" className="scroll-mt-20 rounded-2xl yaadse-card p-5 sm:p-6">
                  <h2 className="text-[17px] font-medium text-[#141413] mb-2">
                    11. Changes to these terms
                  </h2>
                  <p>
                    We may revise these terms from time to time as features evolve. Material changes will be reflected by updating the date at the top of this page. Continued use of YaadSe after updated terms take effect means you accept the revised terms.
                  </p>
                </section>
              </ScrollReveal>

              <ScrollReveal y={14}>
                <section id="law" className="scroll-mt-20 rounded-2xl yaadse-card-sand p-5 sm:p-6">
                  <h2 className="text-[17px] font-medium text-[#141413] mb-2">
                    12. Governing law &amp; contact
                  </h2>
                  <p>
                    These terms are governed by the laws of <strong>[Jurisdiction / Country]</strong>, subject to mandatory consumer protections where applicable.
                  </p>
                  <dl className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[12.5px]">
                    <div>
                      <dt className="text-[#5E5B54]">Operator</dt>
                      <dd className="text-[#141413] font-medium">[Operator / Legal Entity Name]</dd>
                    </div>
                    <div>
                      <dt className="text-[#5E5B54]">Support email</dt>
                      <dd className="text-[#141413] font-medium">[support@yourdomain.com]</dd>
                    </div>
                  </dl>
                </section>
              </ScrollReveal>

              <ScrollReveal y={10}>
                <div className="pt-2 flex flex-wrap items-center justify-between gap-3 text-[12.5px] text-[#5E5B54]">
                  <Link to="/privacy" className="yaadse-underline text-[#141413] transition-colors">
                    Privacy Policy
                  </Link>
                  <Link to="/how-it-works" className="yaadse-underline text-[#141413] transition-colors">
                    How YaadSe works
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
