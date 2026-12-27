import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { HugeiconsIcon } from '@hugeicons/react';
import { Cancel01Icon, Download04Icon } from '@hugeicons/core-free-icons';
import { usePWAInstall } from '@/hooks/usePWAInstall';
import { haptic } from '@/lib/haptics';
import { YAADSE_EASE } from './Reveal';

interface PWAInstallButtonProps {
  variant?: 'header' | 'sidebar' | 'menu';
}

export function PWAInstallButton({ variant = 'header' }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  const canShow = isInstallable || isIOS;
  if (!canShow) return null;

  const handleClick = () => {
    if (isInstallable) {
      haptic.medium();
      void install().then((accepted) => {
        if (accepted) haptic.success();
      });
    } else if (isIOS) {
      haptic.light();
      setShowIOSGuide(true);
    }
  };

  const label = isInstallable ? 'Install app' : 'Add to home';

  const buttonClass =
    variant === 'sidebar'
      ? 'h-9 px-2.5 rounded-lg inline-flex items-center gap-2 text-[12px] font-medium text-[#141413] bg-[#FFFFFF]/80 border border-[#141413]/10 hover:bg-[#FFFFFF] transition-colors w-full whitespace-nowrap cursor-pointer'
      : variant === 'menu'
        ? 'min-h-[44px] w-full flex items-center gap-2 text-[14.5px] font-medium text-[#141413] border-b border-[#141413]/8 hover:text-[#5E5B54] transition-colors cursor-pointer'
        : 'hidden sm:inline-flex items-center justify-center gap-1.5 h-8 px-3 rounded-full yaadse-btn-soft text-[12px] font-medium whitespace-nowrap shrink-0 cursor-pointer';

  return (
    <>
      <motion.button
        type="button"
        whileTap={{ scale: 0.96 }}
        onClick={handleClick}
        className={buttonClass}
      >
        <HugeiconsIcon icon={Download04Icon} size={13} strokeWidth={2} aria-hidden="true" />
        <span>{label}</span>
      </motion.button>

      <AnimatePresence>
        {showIOSGuide ? (
          <motion.div
            key="ios-backdrop"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-install-title"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18, ease: YAADSE_EASE }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#141413]/45 backdrop-blur-xs p-4"
            onClick={() => setShowIOSGuide(false)}
          >
            <motion.div
              key="ios-dialog"
              initial={{ opacity: 0, scale: 0.96, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: 8 }}
              transition={{ duration: 0.2, ease: YAADSE_EASE }}
              className="w-full max-w-sm rounded-2xl yaadse-card-elevated p-5 text-[#141413]"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <img
                    src="/apple-touch-icon.png"
                    alt="YaadSe icon"
                    className="w-10 h-10 rounded-xl border border-[#141413]/10 shrink-0"
                  />
                  <div>
                    <h2 id="ios-install-title" className="text-[16px] font-medium leading-tight">
                      Install YaadSe
                    </h2>
                    <p className="text-[12px] text-[#5E5B54]">iPhone &amp; iPad Safari</p>
                  </div>
                </div>
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.9 }}
                  aria-label="Close install instructions"
                  onClick={() => setShowIOSGuide(false)}
                  className="w-8 h-8 -mr-1 -mt-1 rounded-full inline-flex items-center justify-center text-[#5E5B54] hover:bg-[#EAE7DF] cursor-pointer"
                >
                  <HugeiconsIcon icon={Cancel01Icon} size={15} strokeWidth={2} aria-hidden="true" />
                </motion.button>
              </div>

              <ol className="mt-4 space-y-2.5 text-[13px] text-[#141413] list-decimal list-inside">
                <li>
                  Tap the <strong>Share</strong> button in Safari&apos;s toolbar.
                </li>
                <li>
                  Scroll down and choose <strong>Add to Home Screen</strong>.
                </li>
                <li>
                  Tap <strong>Add</strong> to launch YaadSe full screen.
                </li>
              </ol>

              <motion.button
                type="button"
                whileTap={{ scale: 0.97 }}
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 h-9 w-full rounded-full yaadse-btn-dark text-[12.5px] font-medium cursor-pointer"
              >
                Got it
              </motion.button>
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </>
  );
}
