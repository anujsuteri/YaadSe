import { useEffect, useRef, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { HugeiconsIcon } from '@hugeicons/react';
import {
  Cancel01Icon,
  CheckmarkCircle02Icon,
  Call02Icon,
} from '@hugeicons/core-free-icons';
import { LANGUAGES } from '../data/content';
import { haptic } from '@/lib/haptics';
import { YAADSE_EASE, SPRING_SNAPPY } from './Reveal';

interface ReminderModalProps {
  open: boolean;
  onClose: () => void;
}

interface ReminderForm {
  personName: string;
  phone: string;
  medicineName: string;
  time: string;
  language: string;
}

const INITIAL_FORM: ReminderForm = {
  personName: '',
  phone: '',
  medicineName: '',
  time: '08:00',
  language: 'English',
};

export function ReminderModal({ open, onClose }: ReminderModalProps) {
  const [form, setForm] = useState<ReminderForm>(INITIAL_FORM);
  const [error, setError] = useState<string>('');
  const [submitted, setSubmitted] = useState<boolean>(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    const focusTimer = window.setTimeout(() => inputRef.current?.focus(), 60);

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [open, onClose]);

  const handleResetAndClose = () => {
    setSubmitted(false);
    setError('');
    setForm(INITIAL_FORM);
    onClose();
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!form.personName.trim()) {
      setError('Please enter who we should call.');
      haptic.error();
      return;
    }
    if (form.phone.replace(/\D/g, '').length < 7) {
      setError('Please enter a valid mobile or landline phone number.');
      haptic.error();
      return;
    }
    if (!form.medicineName.trim()) {
      setError('Please enter the medicine name.');
      haptic.error();
      return;
    }
    setError('');
    setSubmitted(true);
    haptic.success();
  };

  const formattedTime = (() => {
    const [hStr, mStr] = form.time.split(':');
    const hour = Number(hStr);
    if (Number.isNaN(hour)) return form.time;
    const suffix = hour >= 12 ? 'PM' : 'AM';
    const hour12 = hour % 12 === 0 ? 12 : hour % 12;
    return `${hour12}:${mStr} ${suffix}`;
  })();

  return (
    <AnimatePresence>
      {open ? (
        <motion.div
          key="reminder-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18, ease: YAADSE_EASE }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#141413]/45 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="reminder-modal-title"
          onClick={(event) => {
            if (event.target === event.currentTarget) handleResetAndClose();
          }}
        >
          <motion.div
            key="reminder-dialog"
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 8 }}
            transition={{ duration: 0.22, ease: YAADSE_EASE }}
            className="w-full max-w-sm rounded-2xl bg-[#F3F1EB] border border-[#141413]/10 shadow-[0_20px_56px_rgba(20,20,19,0.22)] max-h-[92vh] overflow-y-auto"
          >
            <div className="px-5 py-3.5 border-b border-[#141413]/8 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="w-7 h-7 rounded-md bg-gradient-to-br from-[#FF7850] to-[#FFAA55] text-[#FFFFFF] inline-flex items-center justify-center shrink-0">
                  <HugeiconsIcon icon={Call02Icon} size={14} strokeWidth={1.9} aria-hidden="true" />
                </span>
                <h2
                  id="reminder-modal-title"
                  className="text-[16px] font-medium text-[#141413]"
                >
                  Set a reminder
                </h2>
              </div>

              <motion.button
                type="button"
                whileTap={{ scale: 0.9 }}
                onClick={handleResetAndClose}
                aria-label="Close reminder dialog"
                className="w-8 h-8 rounded-full text-[#141413] inline-flex items-center justify-center hover:bg-[#E6E3DA] transition-colors cursor-pointer shrink-0"
              >
                <HugeiconsIcon icon={Cancel01Icon} size={16} strokeWidth={1.8} aria-hidden="true" />
              </motion.button>
            </div>

            <div className="p-5">
              <AnimatePresence mode="wait">
                {submitted ? (
                  <motion.div
                    key="submitted"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.22, ease: YAADSE_EASE }}
                    className="text-center py-2"
                  >
                    <motion.div
                      initial={{ scale: 0.65, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      transition={{ ...SPRING_SNAPPY, delay: 0.05 }}
                      className="w-11 h-11 mx-auto rounded-full bg-[#E6F4EC] text-[#155233] border border-[#B2DEC5] flex items-center justify-center mb-3"
                    >
                      <HugeiconsIcon icon={CheckmarkCircle02Icon} size={22} strokeWidth={1.8} aria-hidden="true" />
                    </motion.div>
                    <h3 className="text-[20px] font-normal text-[#141413]">
                      Preview ready
                    </h3>
                    <p className="mt-1.5 text-[13px] text-[#5E5B54] leading-relaxed">
                      This home page preview shows what your reminder call will look like. No call has been placed.
                    </p>

                    <motion.div
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.22, delay: 0.1, ease: YAADSE_EASE }}
                      className="mt-4 rounded-xl bg-[#FFFFFF] border border-[#141413]/8 p-3.5 text-left text-[13px] flex flex-col gap-1"
                    >
                      <p className="font-medium text-[#141413]">
                        {form.medicineName} · {formattedTime}
                      </p>
                      <p className="text-[#5E5B54]">
                        Calling {form.personName} ({form.phone}) in {form.language}
                      </p>
                    </motion.div>

                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.97 }}
                      onClick={handleResetAndClose}
                      className="mt-5 w-full min-h-[40px] rounded-full yaadse-btn-dark text-[13px] font-medium cursor-pointer"
                    >
                      Done
                    </motion.button>
                  </motion.div>
                ) : (
                  <motion.form
                    key="form"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.16 }}
                    onSubmit={handleSubmit}
                    noValidate
                    className="flex flex-col gap-3"
                  >
                    <p className="text-[13px] text-[#5E5B54] leading-snug">
                      Preview a gentle daily medicine call for your loved one.
                    </p>

                    <AnimatePresence initial={false}>
                      {error ? (
                        <motion.p
                          key={error}
                          role="alert"
                          initial={{ opacity: 0, y: -4, x: -3 }}
                          animate={{ opacity: 1, y: 0, x: [0, 3, -3, 1.5, 0] }}
                          exit={{ opacity: 0, y: -4 }}
                          transition={{ duration: 0.24, ease: YAADSE_EASE }}
                          className="rounded-lg bg-[#FFEBE4] border border-[#F8BCA8] text-[#8F2D14] px-3 py-2 text-[12px] font-medium"
                        >
                          {error}
                        </motion.p>
                      ) : null}
                    </AnimatePresence>

                    <div className="flex flex-col gap-1">
                      <label htmlFor="reminder-person" className="text-[12px] font-medium text-[#141413]">
                        Who should we call?
                      </label>
                      <input
                        ref={inputRef}
                        id="reminder-person"
                        type="text"
                        placeholder="Amma or Dad"
                        value={form.personName}
                        onChange={(e) => setForm((prev) => ({ ...prev, personName: e.target.value }))}
                        className="yaadse-input h-10 px-3 rounded-lg bg-[#FFFFFF] border border-[#141413]/14 text-[#141413] text-[14px] placeholder:text-[#5E5B54]/65"
                      />
                    </div>

                    <div className="flex flex-col gap-1">
                      <label htmlFor="reminder-phone" className="text-[12px] font-medium text-[#141413]">
                        Phone number (mobile or landline)
                      </label>
                      <input
                        id="reminder-phone"
                        type="tel"
                        placeholder="Enter phone number"
                        value={form.phone}
                        onChange={(e) => setForm((prev) => ({ ...prev, phone: e.target.value }))}
                        className="yaadse-input h-10 px-3 rounded-lg bg-[#FFFFFF] border border-[#141413]/14 text-[#141413] text-[14px] placeholder:text-[#5E5B54]/65 tabular-nums"
                      />
                    </div>

                    <div className="flex flex-col gap-1">
                      <label htmlFor="reminder-medicine" className="text-[12px] font-medium text-[#141413]">
                        Medicine name
                      </label>
                      <input
                        id="reminder-medicine"
                        type="text"
                        placeholder="Amlodipine 5 mg"
                        value={form.medicineName}
                        onChange={(e) => setForm((prev) => ({ ...prev, medicineName: e.target.value }))}
                        className="yaadse-input h-10 px-3 rounded-lg bg-[#FFFFFF] border border-[#141413]/14 text-[#141413] text-[14px] placeholder:text-[#5E5B54]/65"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div className="flex flex-col gap-1">
                        <label htmlFor="reminder-time" className="text-[12px] font-medium text-[#141413]">
                          Call time
                        </label>
                        <input
                          id="reminder-time"
                          type="time"
                          value={form.time}
                          onChange={(e) => setForm((prev) => ({ ...prev, time: e.target.value }))}
                          className="yaadse-input h-10 px-3 rounded-lg bg-[#FFFFFF] border border-[#141413]/14 text-[#141413] text-[14px] tabular-nums"
                        />
                      </div>

                      <div className="flex flex-col gap-1">
                        <label htmlFor="reminder-language" className="text-[12px] font-medium text-[#141413]">
                          Language
                        </label>
                        <select
                          id="reminder-language"
                          value={form.language}
                          onChange={(e) => setForm((prev) => ({ ...prev, language: e.target.value }))}
                          className="yaadse-input h-10 px-2.5 rounded-lg bg-[#FFFFFF] border border-[#141413]/14 text-[#141413] text-[14px]"
                        >
                          {LANGUAGES.map((lang) => (
                            <option key={lang.id} value={lang.name}>
                              {lang.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <motion.button
                      type="submit"
                      data-haptic="off"
                      whileHover={{ y: -0.5 }}
                      whileTap={{ scale: 0.975 }}
                      className="mt-1.5 w-full min-h-[42px] rounded-full yaadse-btn-dark text-[13px] font-medium cursor-pointer"
                    >
                      Preview reminder call
                    </motion.button>
                  </motion.form>
                )}
              </AnimatePresence>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
