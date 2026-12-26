import { useEffect, useRef, useState, type FormEvent } from 'react';
import { HugeiconsIcon } from '@hugeicons/react';
import {
  Cancel01Icon,
  CheckmarkCircle02Icon,
  Call02Icon,
} from '@hugeicons/core-free-icons';
import { LANGUAGES } from '../data/content';
import { haptic } from '@/lib/haptics';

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
    const focusTimer = window.setTimeout(() => inputRef.current?.focus(), 20);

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

  if (!open) return null;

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
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#141413]/45 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="reminder-modal-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) handleResetAndClose();
      }}
    >
      <div className="w-full max-w-sm rounded-2xl bg-[#F3F1EB] border border-[#141413]/10 shadow-[0_20px_56px_rgba(20,20,19,0.22)] max-h-[92vh] overflow-y-auto">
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

          <button
            type="button"
            onClick={handleResetAndClose}
            aria-label="Close reminder dialog"
            className="w-8 h-8 rounded-full text-[#141413] inline-flex items-center justify-center hover:bg-[#E6E3DA] transition-colors cursor-pointer shrink-0"
          >
            <HugeiconsIcon icon={Cancel01Icon} size={16} strokeWidth={1.8} aria-hidden="true" />
          </button>
        </div>

        <div className="p-5">
          {submitted ? (
            <div className="text-center py-2">
              <div className="w-11 h-11 mx-auto rounded-full bg-[#E6F4EC] text-[#155233] border border-[#B2DEC5] flex items-center justify-center mb-3">
                <HugeiconsIcon icon={CheckmarkCircle02Icon} size={22} strokeWidth={1.8} aria-hidden="true" />
              </div>
              <h3 className="text-[20px] font-normal text-[#141413]">
                Preview ready
              </h3>
              <p className="mt-1.5 text-[13px] text-[#5E5B54] leading-relaxed">
                This home page preview shows what your reminder call will look like. No call has been placed.
              </p>

              <div className="mt-4 rounded-xl bg-[#FFFFFF] border border-[#141413]/8 p-3.5 text-left text-[13px] flex flex-col gap-1">
                <p className="font-medium text-[#141413]">
                  {form.medicineName} · {formattedTime}
                </p>
                <p className="text-[#5E5B54]">
                  Calling {form.personName} ({form.phone}) in {form.language}
                </p>
              </div>

              <button
                type="button"
                onClick={handleResetAndClose}
                className="mt-5 w-full min-h-[40px] rounded-full bg-[#141413] text-[#F3F1EB] text-[13px] font-medium hover:bg-[#2E2D2A] transition-colors cursor-pointer"
              >
                Done
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-3">
              <p className="text-[13px] text-[#5E5B54] leading-snug">
                Preview a gentle daily medicine call for your loved one.
              </p>

              {error ? (
                <p
                  role="alert"
                  className="rounded-lg bg-[#FFEBE4] border border-[#F8BCA8] text-[#8F2D14] px-3 py-2 text-[12px] font-medium"
                >
                  {error}
                </p>
              ) : null}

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
                  className="h-10 px-3 rounded-lg bg-[#FFFFFF] border border-[#141413]/14 text-[#141413] text-[14px] placeholder:text-[#5E5B54]/65"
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
                  className="h-10 px-3 rounded-lg bg-[#FFFFFF] border border-[#141413]/14 text-[#141413] text-[14px] placeholder:text-[#5E5B54]/65 tabular-nums"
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
                  className="h-10 px-3 rounded-lg bg-[#FFFFFF] border border-[#141413]/14 text-[#141413] text-[14px] placeholder:text-[#5E5B54]/65"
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
                    className="h-10 px-3 rounded-lg bg-[#FFFFFF] border border-[#141413]/14 text-[#141413] text-[14px] tabular-nums"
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
                    className="h-10 px-2.5 rounded-lg bg-[#FFFFFF] border border-[#141413]/14 text-[#141413] text-[14px]"
                  >
                    {LANGUAGES.map((lang) => (
                      <option key={lang.id} value={lang.name}>
                        {lang.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <button
                type="submit"
                data-haptic="off"
                className="mt-1.5 w-full min-h-[42px] rounded-full bg-[#141413] text-[#F3F1EB] text-[13px] font-medium hover:bg-[#2E2D2A] active:scale-[0.98] transition-[background-color,transform] cursor-pointer"
              >
                Preview reminder call
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
