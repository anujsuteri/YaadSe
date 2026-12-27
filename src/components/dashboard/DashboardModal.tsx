import { useEffect, useId, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { HugeiconsIcon } from '@hugeicons/react';
import { Cancel01Icon } from '@hugeicons/core-free-icons';
import { YAADSE_EASE } from '@/components/Reveal';

interface DashboardModalProps {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  closeLabel?: string;
  maxWidthClass?: string;
  children: ReactNode;
}

export function DashboardModal({
  open,
  title,
  subtitle,
  onClose,
  closeLabel = 'Close popup',
  maxWidthClass = 'sm:max-w-lg',
  children,
}: DashboardModalProps) {
  const titleId = useId();

  useEffect(() => {
    if (!open) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [open, onClose]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {open ? (
        <motion.div
          key="dashboard-modal-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16, ease: YAADSE_EASE }}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              onClose();
            }
          }}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-[#141413]/45 backdrop-blur-xs"
        >
          <motion.div
            key="dashboard-modal-panel"
            initial={{ opacity: 0, y: 18, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
            transition={{ duration: 0.2, ease: YAADSE_EASE }}
            className={`w-full ${maxWidthClass} max-h-[90dvh] rounded-t-2xl sm:rounded-2xl yaadse-card-elevated bg-[#F6F4EE] flex flex-col overflow-hidden pb-[env(safe-area-inset-bottom)] sm:pb-0`}
          >
            <div className="shrink-0 flex items-start justify-between gap-3 px-4 py-3 sm:px-5 sm:py-3.5 border-b border-[#141413]/8 bg-[#FAF8F4]">
              <div className="min-w-0">
                <h2 id={titleId} className="text-[15.5px] font-medium text-[#141413] leading-snug">
                  {title}
                </h2>
                {subtitle ? (
                  <p className="text-[11.5px] text-[#5E5B54] mt-0.5 leading-snug">
                    {subtitle}
                  </p>
                ) : null}
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label={closeLabel}
                className="w-8 h-8 -mr-1 -mt-0.5 rounded-full inline-flex items-center justify-center text-[#141413] hover:bg-[#E6E3DA] transition-colors shrink-0 cursor-pointer"
              >
                <HugeiconsIcon icon={Cancel01Icon} size={15} strokeWidth={2} aria-hidden="true" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto overscroll-contain px-4 py-3.5 sm:px-5 sm:py-4">
              {children}
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body
  );
}
