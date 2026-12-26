import { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { HugeiconsIcon } from '@hugeicons/react';
import {
  ArrowRight01Icon,
  Call02Icon,
  Download04Icon,
  PauseIcon,
  PlayIcon,
} from '@hugeicons/core-free-icons';
import { Navbar } from '../components/Navbar';
import { Footer } from '../components/Footer';
import { ReminderModal } from '../components/ReminderModal';
import { FilledIcon, type FilledIconName } from '../components/dashboard/FilledIcon';
import { ScrollReveal, StaggerGroup, StaggerItem } from '../components/Reveal';
import { haptic } from '../lib/haptics';

const DEMO_VIDEO_SRC = '/assets/aistudio/yaadse-launch_0ed6273a.mp4';

interface VideoChapter {
  id: string;
  timeLabel: string;
  seconds: number;
  title: string;
  caption: string;
  icon: FilledIconName;
  iconColor: string;
}

const VIDEO_CHAPTERS: VideoChapter[] = [
  {
    id: 'ch-scheduled',
    timeLabel: '0:00',
    seconds: 0,
    title: '8:00 AM reminder',
    caption: 'Amma’s tablet is due while you’re in a meeting — YaadSe calls her landline.',
    icon: 'calendar',
    iconColor: 'text-[#2669AE]',
  },
  {
    id: 'ch-call',
    timeLabel: '0:08',
    seconds: 8,
    title: 'Calm voice check-in',
    caption: 'Confirms morning Amlodipine 5 mg after breakfast and asks how she feels.',
    icon: 'callRinging',
    iconColor: 'text-[#D94E2A]',
  },
  {
    id: 'ch-summary',
    timeLabel: '0:24',
    seconds: 24,
    title: 'Daily family summary',
    caption: 'Logs every dose and surfaces “Call Amma” with the reason when something is off.',
    icon: 'alert',
    iconColor: 'text-[#C76512]',
  },
  {
    id: 'ch-closing',
    timeLabel: '0:33',
    seconds: 33,
    title: 'Every call that matters',
    caption: 'Never replaces a family call — tells you the right moment to pick up.',
    icon: 'home',
    iconColor: 'text-[#4D4508]',
  },
];

const NEXT_DESTINATIONS: {
  title: string;
  description: string;
  to: string;
  cta: string;
  icon: FilledIconName;
}[] = [
  {
    title: 'Today dashboard',
    description: 'See live dose statuses, active follow-up prompts, and place a test call.',
    to: '/dashboard',
    cta: 'Open Today',
    icon: 'home',
  },
  {
    title: 'Schedule & voice preview',
    description: 'Pick from 12 languages, preview 9 Sarvam voices, or scan a medicine label.',
    to: '/dashboard/schedule',
    cta: 'Open Schedule',
    icon: 'calendar',
  },
  {
    title: 'Bilingual call history',
    description: 'Search past calls across Hindi & English and view recurring problem notes.',
    to: '/dashboard/history',
    cta: 'Open History',
    icon: 'history',
  },
];

export function DemoPage() {
  const [reminderOpen, setReminderOpen] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const activeChapterId = useMemo(() => {
    let active = VIDEO_CHAPTERS[0].id;
    for (const ch of VIDEO_CHAPTERS) {
      if (currentTime >= ch.seconds) active = ch.id;
    }
    return active;
  }, [currentTime]);

  const handleSeekChapter = (chapter: VideoChapter) => {
    haptic.selection();
    const video = videoRef.current;
    if (!video) return;
    video.currentTime = chapter.seconds;
    setCurrentTime(chapter.seconds);
    void video.play().catch(() => {
      // Browser autoplay policy fallback: controls remain accessible
    });
  };

  const handleTogglePlay = () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused || video.ended) {
      haptic.medium();
      void video.play().catch(() => {});
    } else {
      haptic.soft();
      video.pause();
    }
  };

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
        {/* Hero & Video Theater */}
        <section className="relative pt-8 pb-10 sm:pt-12 sm:pb-14 overflow-x-clip">
          <div
            aria-hidden="true"
            className="hidden lg:block absolute top-10 left-0 w-40 h-24 ruled-lines-subtle pointer-events-none"
          />
          <div
            aria-hidden="true"
            className="hidden lg:block absolute top-12 right-0 w-40 h-24 ruled-lines-subtle pointer-events-none"
          />

          <div className="max-w-5xl mx-auto px-4 sm:px-6">
            <ScrollReveal className="text-center max-w-2xl mx-auto">
              <p className="text-[12px] font-medium text-[#5E5B54] mb-2">
                Product demo · 0:39
              </p>
              <h1 className="text-[32px] sm:text-[42px] lg:text-[48px] font-normal leading-[1.06] tracking-[-0.03em] text-[#141413]">
                See how YaadSe works in 39 seconds.
              </h1>
              <p className="mt-3 text-[14px] sm:text-[15px] text-[#5E5B54] max-w-xl mx-auto leading-relaxed">
                From an 8:00 AM scheduled tablet to a calm voice check-in on Amma’s landline and a clear family summary when something needs your call.
              </p>

              <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  data-haptic="off"
                  onClick={handleTogglePlay}
                  className="min-h-[38px] px-5 rounded-full yaadse-btn-dark text-[12.5px] font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <HugeiconsIcon
                    icon={isPlaying ? PauseIcon : PlayIcon}
                    size={13}
                    strokeWidth={2}
                    aria-hidden="true"
                  />
                  <span>{isPlaying ? 'Pause video' : 'Play demo video'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setReminderOpen(true)}
                  className="min-h-[38px] px-5 rounded-full yaadse-btn-soft text-[12.5px] font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <HugeiconsIcon icon={Call02Icon} size={13} strokeWidth={2} aria-hidden="true" />
                  <span>Set a reminder</span>
                </button>
              </div>
            </ScrollReveal>

            {/* Video showcase card */}
            <ScrollReveal delay={0.08} className="mt-7 sm:mt-9">
              <div className="relative ref-hero-gradient rounded-2xl sm:rounded-[26px] p-3 sm:p-5 lg:p-6 border border-[#141413]/10 overflow-hidden">
                <div
                  aria-hidden="true"
                  className="absolute inset-0 glass-ribs opacity-40 pointer-events-none"
                />

                <div className="relative z-10 rounded-xl sm:rounded-2xl bg-[#FFFFFF] border border-[#141413]/10 shadow-[0_24px_54px_-24px_rgba(20,20,19,0.3)] overflow-hidden">
                  {/* Editorial window bar */}
                  <div className="px-3.5 py-2.5 bg-[#F8F6F1] border-b border-[#141413]/8 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center gap-1" aria-hidden="true">
                        <span className="w-2.5 h-2.5 rounded-full bg-[#FF7850]" />
                        <span className="w-2.5 h-2.5 rounded-full bg-[#FFAA55]" />
                        <span className="w-2.5 h-2.5 rounded-full bg-[#83BEF8]" />
                      </span>
                      <span className="text-[12px] font-medium text-[#141413] ml-1">
                        YaadSe Launch Walkthrough
                      </span>
                    </div>

                    <a
                      href={DEMO_VIDEO_SRC}
                      download="yaadse-demo.mp4"
                      onClick={() => haptic.light()}
                      className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[#5E5B54] hover:text-[#141413] transition-colors"
                    >
                      <HugeiconsIcon icon={Download04Icon} size={13} strokeWidth={2} aria-hidden="true" />
                      <span>Download MP4</span>
                    </a>
                  </div>

                  {/* Embedded video */}
                  <div className="bg-[#141413]">
                    <video
                      ref={videoRef}
                      src={DEMO_VIDEO_SRC}
                      controls
                      playsInline
                      preload="metadata"
                      onPlay={() => setIsPlaying(true)}
                      onPause={() => setIsPlaying(false)}
                      onEnded={() => setIsPlaying(false)}
                      onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
                      className="w-full aspect-video block max-h-[600px] mx-auto"
                    >
                      Your browser does not support HTML5 video playback.{' '}
                      <a href={DEMO_VIDEO_SRC} className="underline text-[#F3F1EB]">
                        Download the demo video
                      </a>
                      .
                    </video>
                  </div>
                </div>
              </div>
            </ScrollReveal>

            {/* Interactive chapter scrubber */}
            <div className="mt-5">
              <div className="flex items-center justify-between px-1 mb-2.5">
                <h2 className="text-[12.5px] font-medium text-[#5E5B54]">
                  Jump to a moment in the video
                </h2>
                <span className="text-[11.5px] text-[#5E5B54] tabular-nums">
                  4 chapters · click to seek
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {VIDEO_CHAPTERS.map((chapter) => {
                  const active = chapter.id === activeChapterId;
                  return (
                    <button
                      key={chapter.id}
                      type="button"
                      data-haptic="off"
                      onClick={() => handleSeekChapter(chapter)}
                      aria-current={active ? 'time' : undefined}
                      className={`text-left rounded-2xl p-3.5 transition-all cursor-pointer border ${
                        active
                          ? 'bg-[#FFFFFF] border-[#141413]/35 shadow-[0_10px_24px_-16px_rgba(20,20,19,0.28)]'
                          : 'bg-[#FFFFFF]/75 border-[#141413]/8 hover:bg-[#FFFFFF]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <span className="inline-flex items-center gap-1.5">
                          <FilledIcon name={chapter.icon} size={14} className={chapter.iconColor} />
                          <span className="text-[12.5px] font-medium text-[#141413]">
                            {chapter.title}
                          </span>
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10.5px] font-medium tabular-nums ${
                            active
                              ? 'bg-[#141413] text-[#F3F1EB]'
                              : 'bg-[#ECE9E1] text-[#5E5B54]'
                          }`}
                        >
                          {chapter.timeLabel}
                        </span>
                      </div>
                      <p className="text-[12px] text-[#5E5B54] leading-snug">
                        {chapter.caption}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* Next steps */}
        <section className="py-10 sm:py-14 bg-[#EAE7DF]/65 border-y border-[#141413]/7">
          <div className="max-w-5xl mx-auto px-4 sm:px-6">
            <ScrollReveal className="mb-6 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-2">
              <div>
                <h2 className="text-[22px] sm:text-[26px] font-normal tracking-[-0.02em] text-[#141413]">
                  Try what you just watched
                </h2>
                <p className="mt-1 text-[13px] text-[#5E5B54]">
                  Every screen in the demo is live inside your YaadSe family workspace.
                </p>
              </div>
              <Link
                to="/how-it-works"
                className="text-[12.5px] font-medium text-[#141413] inline-flex items-center gap-1 hover:underline underline-offset-4 w-fit"
              >
                <span>Read full walkthrough</span>
                <HugeiconsIcon icon={ArrowRight01Icon} size={13} strokeWidth={2} aria-hidden="true" />
              </Link>
            </ScrollReveal>

            <StaggerGroup className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
              {NEXT_DESTINATIONS.map((item) => (
                <StaggerItem key={item.to}>
                  <Link
                    to={item.to}
                    onClick={() => haptic.light()}
                    className="h-full rounded-2xl yaadse-card p-5 flex flex-col justify-between gap-3 hover:-translate-y-0.5 transition-transform"
                  >
                    <div>
                      <FilledIcon name={item.icon} size={18} className="text-[#141413]" />
                      <h3 className="mt-2.5 text-[15px] font-medium text-[#141413]">
                        {item.title}
                      </h3>
                      <p className="mt-1 text-[12.5px] text-[#5E5B54] leading-relaxed">
                        {item.description}
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1 text-[12.5px] font-medium text-[#141413]">
                      <span>{item.cta}</span>
                      <HugeiconsIcon icon={ArrowRight01Icon} size={12} strokeWidth={2} aria-hidden="true" />
                    </span>
                  </Link>
                </StaggerItem>
              ))}
            </StaggerGroup>
          </div>
        </section>
      </main>

      <Footer />
      <ReminderModal open={reminderOpen} onClose={() => setReminderOpen(false)} />
    </div>
  );
}
