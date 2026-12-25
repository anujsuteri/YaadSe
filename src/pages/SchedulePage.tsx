import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { HugeiconsIcon } from '@hugeicons/react';
import {
  ArrowLeft01Icon,
  PlusSignIcon,
  Edit02Icon,
  Delete02Icon,
  Clock01Icon,
  Medicine02Icon,
  CheckmarkCircle02Icon,
  Alert02Icon,
  TranslateIcon,
  UserIcon,
  TelephoneIcon,
  Cancel01Icon,
} from '@hugeicons/core-free-icons';
import { LANGUAGES } from '@/data/content';
import {
  INITIAL_SCHEDULE_SNAPSHOT,
  countDailyCalls,
  formatTime12Hour,
  validateIndiaPhone,
  type MedicineScheduleRow,
} from '@/data/schedule';
import { DashboardNav } from '@/components/dashboard/DashboardNav';

type SaveStatus = 'idle' | 'saving' | 'success' | 'error';

interface MedicineFormState {
  medicine_name: string;
  call_times: string[];
  note: string;
}

const EMPTY_MED_FORM: MedicineFormState = {
  medicine_name: '',
  call_times: ['08:00'],
  note: '',
};

export function SchedulePage() {
  const [elderName, setElderName] = useState(INITIAL_SCHEDULE_SNAPSHOT.elder.full_name);
  const [elderPhone, setElderPhone] = useState(INITIAL_SCHEDULE_SNAPSHOT.elder.phone_raw);
  const [language, setLanguage] = useState(INITIAL_SCHEDULE_SNAPSHOT.elder.preferred_language);
  const [medicines, setMedicines] = useState<MedicineScheduleRow[]>(
    INITIAL_SCHEDULE_SNAPSHOT.medicines
  );

  const [elderErrors, setElderErrors] = useState<{ name?: string; phone?: string }>({});

  // Inline medicine add/edit form
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [medForm, setMedForm] = useState<MedicineFormState>(EMPTY_MED_FORM);
  const [medError, setMedError] = useState<string>('');

  // In-page delete confirmation
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Save state
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle');
  const [saveMessage, setSaveMessage] = useState<string>('');

  const totalCalls = countDailyCalls(medicines);
  const summaryLabel =
    totalCalls === 1
      ? 'YaadSe will call 1 time a day'
      : `YaadSe will call ${totalCalls} times a day`;

  const openAddForm = () => {
    setEditingId(null);
    setMedForm(EMPTY_MED_FORM);
    setMedError('');
    setFormOpen(true);
    setConfirmDeleteId(null);
  };

  const openEditForm = (med: MedicineScheduleRow) => {
    setEditingId(med.id);
    setMedForm({
      medicine_name: med.medicine_name,
      call_times: [...med.call_times],
      note: med.note,
    });
    setMedError('');
    setFormOpen(true);
    setConfirmDeleteId(null);
  };

  const closeMedForm = () => {
    setFormOpen(false);
    setEditingId(null);
    setMedError('');
  };

  const updateTimeSlot = (index: number, value: string) => {
    setMedForm((prev) => ({
      ...prev,
      call_times: prev.call_times.map((t, i) => (i === index ? value : t)),
    }));
  };

  const addTimeSlot = () => {
    setMedForm((prev) => ({
      ...prev,
      call_times: [...prev.call_times, '20:00'],
    }));
  };

  const removeTimeSlot = (index: number) => {
    setMedForm((prev) => ({
      ...prev,
      call_times: prev.call_times.filter((_, i) => i !== index),
    }));
  };

  const handleSaveMedicine = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmedName = medForm.medicine_name.trim();
    if (!trimmedName) {
      setMedError('Please enter a medicine name.');
      return;
    }

    const cleanTimes = medForm.call_times.filter((t) => /^\d{2}:\d{2}$/.test(t));
    if (cleanTimes.length === 0) {
      setMedError('Add at least one valid call time.');
      return;
    }

    const uniqueSortedTimes = Array.from(new Set(cleanTimes)).sort();
    if (uniqueSortedTimes.length !== cleanTimes.length) {
      setMedError('Remove duplicate call times for the same medicine.');
      return;
    }

    if (editingId) {
      setMedicines((prev) =>
        prev.map((med) =>
          med.id === editingId
            ? {
                ...med,
                medicine_name: trimmedName,
                call_times: uniqueSortedTimes,
                note: medForm.note.trim(),
              }
            : med
        )
      );
    } else {
      setMedicines((prev) => [
        ...prev,
        {
          id: `sched_${Date.now()}`,
          elder_id: INITIAL_SCHEDULE_SNAPSHOT.elder.id,
          medicine_name: trimmedName,
          call_times: uniqueSortedTimes,
          note: medForm.note.trim(),
        },
      ]);
    }

    setSaveStatus('idle');
    setSaveMessage('');
    closeMedForm();
  };

  const handleConfirmDelete = (id: string) => {
    setMedicines((prev) => prev.filter((med) => med.id !== id));
    setConfirmDeleteId(null);
    if (editingId === id) {
      closeMedForm();
    }
    setSaveStatus('idle');
    setSaveMessage('');
  };

  const handleSaveSchedule = (forceError = false) => {
    const nextErrors: { name?: string; phone?: string } = {};

    if (!elderName.trim()) {
      nextErrors.name = 'Please enter your elder’s name.';
    }

    const normalized = validateIndiaPhone(elderPhone);
    if (!normalized) {
      nextErrors.phone = 'Enter a valid +91 10-digit Indian phone number.';
    }

    setElderErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      setSaveStatus('error');
      setSaveMessage('Please fix the highlighted elder details before saving.');
      return;
    }

    if (normalized) {
      setElderPhone(normalized);
    }

    setSaveStatus('saving');
    setSaveMessage('');

    window.setTimeout(() => {
      if (forceError) {
        setSaveStatus('error');
        setSaveMessage(
          'Could not save the schedule right now. Check your connection and try again.'
        );
      } else {
        setSaveStatus('success');
        setSaveMessage(
          `Saved sample schedule for ${elderName.trim()} (${totalCalls} ${
            totalCalls === 1 ? 'call' : 'calls'
          } a day in ${language}).`
        );
      }
    }, 650);
  };

  return (
    <div className="dashboard-theme min-h-screen flex flex-col lg:flex-row">
      <a
        href="#schedule-main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2 focus:rounded-full focus:bg-[#141413] focus:text-[#F3F1EB] focus:text-[14px]"
      >
        Skip to schedule content
      </a>

      <DashboardNav activeSection="schedule" />

      <div className="flex-1 min-w-0 flex flex-col relative overflow-x-clip">
        <div
          aria-hidden="true"
          className="hidden lg:block absolute top-20 right-0 w-40 h-24 ruled-lines-subtle pointer-events-none"
        />

        {/* Header matching landing page proportions */}
        <header className="sticky top-0 z-30 bg-[#F3F1EB]/92 backdrop-blur-md border-b border-[#141413]/8">
          <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <Link
                to="/dashboard"
                aria-label="Back to Today dashboard"
                className="lg:hidden w-11 h-11 -ml-2 rounded-full inline-flex items-center justify-center text-[#141413] hover:bg-[#E8E5DC] transition-colors shrink-0"
              >
                <HugeiconsIcon
                  icon={ArrowLeft01Icon}
                  size={19}
                  strokeWidth={1.8}
                  aria-hidden="true"
                />
              </Link>
              <div className="min-w-0">
                <h1 className="text-[20px] sm:text-[24px] leading-tight text-[#141413] truncate">
                  Schedule
                </h1>
                <p className="text-[13px] text-[#5E5B54] leading-tight truncate">
                  Set up daily medicine calls · Sample data
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={openAddForm}
              className="min-h-[44px] px-4 rounded-full bg-[#141413] text-[#F3F1EB] text-[13px] font-medium inline-flex items-center justify-center gap-1.5 hover:bg-[#2E2D2A] active:scale-[0.98] transition-[background-color,transform] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <HugeiconsIcon icon={PlusSignIcon} size={15} strokeWidth={2} aria-hidden="true" />
              <span>Add medicine</span>
            </button>
          </div>
        </header>

        <main
          id="schedule-main"
          className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 lg:px-8 pt-5 pb-24 lg:pt-7 lg:pb-12 flex flex-col gap-5"
        >
          {/* Live Summary Banner framed with locked Coral-to-Sky ring */}
          <section
            aria-live="polite"
            aria-label="Daily call summary"
            className="ref-frame-gradient rounded-2xl p-[6px]"
          >
            <div className="rounded-[12px] bg-[#FFFFFF] px-4 py-4 sm:px-6 sm:py-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-9 h-9 rounded-xl bg-[#CFBD3D] text-[#141413] inline-flex items-center justify-center shrink-0">
                  <HugeiconsIcon icon={Clock01Icon} size={18} strokeWidth={1.9} aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-[19px] sm:text-[22px] font-normal text-[#141413] leading-snug tabular-nums">
                    {summaryLabel}
                  </p>
                  <p className="text-[14px] text-[#5E5B54] truncate">
                    {elderName.trim() || 'Elder'} · {language} voice calls · Sample data
                  </p>
                </div>
              </div>
              <span className="text-[13px] font-medium text-[#141413] bg-[#EAE7DF] px-3 py-1 rounded-full self-start sm:self-center whitespace-nowrap tabular-nums">
                {medicines.length} {medicines.length === 1 ? 'medicine' : 'medicines'}
              </span>
            </div>
          </section>

          {/* Elder Details Card */}
          <section
            aria-labelledby="elder-details-heading"
            className="rounded-2xl bg-[#FFFFFF] border border-[#141413]/8 p-5 sm:p-6"
          >
            <h2
              id="elder-details-heading"
              className="text-[20px] font-normal text-[#141413] mb-4"
            >
              Elder details
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="elder-name"
                  className="text-[14px] font-medium text-[#141413] inline-flex items-center gap-1.5"
                >
                  <HugeiconsIcon icon={UserIcon} size={14} strokeWidth={1.8} aria-hidden="true" />
                  <span>Name</span>
                </label>
                <input
                  id="elder-name"
                  type="text"
                  value={elderName}
                  onChange={(e) => {
                    setElderName(e.target.value);
                    if (elderErrors.name) {
                      setElderErrors((prev) => ({ ...prev, name: undefined }));
                    }
                  }}
                  aria-invalid={Boolean(elderErrors.name)}
                  aria-describedby={elderErrors.name ? 'elder-name-error' : undefined}
                  placeholder="Kamala Devi (Amma)"
                  className={`min-h-[46px] px-3.5 rounded-xl bg-[#F3F1EB] border text-[15px] text-[#141413] placeholder:text-[#5E5B54]/70 ${
                    elderErrors.name ? 'border-[#9E3213]' : 'border-[#141413]/12'
                  }`}
                />
                {elderErrors.name ? (
                  <p id="elder-name-error" className="text-[13px] text-[#8F2D14]">
                    {elderErrors.name}
                  </p>
                ) : null}
              </div>

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="elder-phone"
                  className="text-[14px] font-medium text-[#141413] inline-flex items-center gap-1.5"
                >
                  <HugeiconsIcon icon={TelephoneIcon} size={14} strokeWidth={1.8} aria-hidden="true" />
                  <span>Phone (+91)</span>
                </label>
                <input
                  id="elder-phone"
                  type="tel"
                  value={elderPhone}
                  onChange={(e) => {
                    setElderPhone(e.target.value);
                    if (elderErrors.phone) {
                      setElderErrors((prev) => ({ ...prev, phone: undefined }));
                    }
                  }}
                  aria-invalid={Boolean(elderErrors.phone)}
                  aria-describedby={elderErrors.phone ? 'elder-phone-error' : 'elder-phone-hint'}
                  placeholder="+91 98765 43210"
                  className={`min-h-[46px] px-3.5 rounded-xl bg-[#F3F1EB] border text-[15px] text-[#141413] placeholder:text-[#5E5B54]/70 tabular-nums ${
                    elderErrors.phone ? 'border-[#9E3213]' : 'border-[#141413]/12'
                  }`}
                />
                {elderErrors.phone ? (
                  <p id="elder-phone-error" className="text-[13px] text-[#8F2D14]">
                    {elderErrors.phone}
                  </p>
                ) : (
                  <p id="elder-phone-hint" className="text-[12px] text-[#5E5B54]">
                    Any Indian mobile or +91 number
                  </p>
                )}
              </div>

              <div className="flex flex-col gap-1.5 sm:col-span-2 lg:col-span-1">
                <label
                  htmlFor="elder-language"
                  className="text-[14px] font-medium text-[#141413] inline-flex items-center gap-1.5"
                >
                  <HugeiconsIcon icon={TranslateIcon} size={14} strokeWidth={1.8} aria-hidden="true" />
                  <span>Call language</span>
                </label>
                <select
                  id="elder-language"
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  className="min-h-[46px] px-3.5 rounded-xl bg-[#F3F1EB] border border-[#141413]/12 text-[15px] text-[#141413]"
                >
                  {LANGUAGES.map((lang) => (
                    <option key={lang.id} value={lang.name}>
                      {lang.name} ({lang.nativeName})
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </section>

          {/* Inline Add / Edit Medicine Form */}
          {formOpen ? (
            <section
              aria-labelledby="med-form-heading"
              className="rounded-2xl bg-[#E8E5DC] border border-[#141413]/10 p-5 sm:p-6"
            >
              <div className="flex items-center justify-between gap-2 mb-4">
                <h2
                  id="med-form-heading"
                  className="text-[19px] font-normal text-[#141413]"
                >
                  {editingId ? 'Edit medicine' : 'Add medicine'}
                </h2>
                <button
                  type="button"
                  onClick={closeMedForm}
                  aria-label="Close medicine form"
                  className="w-11 h-11 -mr-2 rounded-full inline-flex items-center justify-center text-[#141413] hover:bg-[#FFFFFF]/70 transition-colors cursor-pointer"
                >
                  <HugeiconsIcon icon={Cancel01Icon} size={18} strokeWidth={1.8} aria-hidden="true" />
                </button>
              </div>

              <form onSubmit={handleSaveMedicine} noValidate className="flex flex-col gap-4">
                {medError ? (
                  <p
                    role="alert"
                    className="rounded-xl bg-[#FF7850]/22 border border-[#FF7850] text-[#141413] px-3.5 py-2.5 text-[14px] font-medium flex items-center gap-2"
                  >
                    <HugeiconsIcon icon={Alert02Icon} size={16} strokeWidth={2} aria-hidden="true" className="shrink-0" />
                    <span>{medError}</span>
                  </p>
                ) : null}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="med-name" className="text-[14px] font-medium text-[#141413]">
                      Medicine name
                    </label>
                    <input
                      id="med-name"
                      type="text"
                      value={medForm.medicine_name}
                      onChange={(e) => {
                        setMedForm((prev) => ({ ...prev, medicine_name: e.target.value }));
                        if (medError) setMedError('');
                      }}
                      placeholder="For example, Vitamin D3 1000 IU"
                      className="min-h-[46px] px-3.5 rounded-xl bg-[#FFFFFF] border border-[#141413]/12 text-[15px] text-[#141413] placeholder:text-[#5E5B54]/70"
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="med-note" className="text-[14px] font-medium text-[#141413]">
                      Optional note
                    </label>
                    <input
                      id="med-note"
                      type="text"
                      value={medForm.note}
                      onChange={(e) =>
                        setMedForm((prev) => ({ ...prev, note: e.target.value }))
                      }
                      placeholder="After food"
                      className="min-h-[46px] px-3.5 rounded-xl bg-[#FFFFFF] border border-[#141413]/12 text-[15px] text-[#141413] placeholder:text-[#5E5B54]/70"
                    />
                  </div>
                </div>

                {/* One or more call times */}
                <div className="flex flex-col gap-2">
                  <span className="text-[14px] font-medium text-[#141413]">
                    Call times
                  </span>

                  <div className="flex flex-col gap-2">
                    {medForm.call_times.map((timeValue, index) => (
                      <div key={index} className="flex items-center gap-2">
                        <label htmlFor={`med-time-${index}`} className="sr-only">
                          Call time {index + 1}
                        </label>
                        <input
                          id={`med-time-${index}`}
                          type="time"
                          value={timeValue}
                          onChange={(e) => updateTimeSlot(index, e.target.value)}
                          className="flex-1 sm:flex-none sm:w-44 min-h-[46px] px-3.5 rounded-xl bg-[#FFFFFF] border border-[#141413]/12 text-[15px] text-[#141413] tabular-nums"
                        />
                        {medForm.call_times.length > 1 ? (
                          <button
                            type="button"
                            onClick={() => removeTimeSlot(index)}
                            aria-label={`Remove call time ${index + 1}`}
                            className="min-h-[46px] px-3.5 rounded-xl bg-[#FFFFFF] border border-[#141413]/12 text-[#141413] text-[13px] font-medium hover:bg-[#FF7850]/18 transition-colors cursor-pointer whitespace-nowrap"
                          >
                            Remove
                          </button>
                        ) : null}
                      </div>
                    ))}
                  </div>

                  <div>
                    <button
                      type="button"
                      onClick={addTimeSlot}
                      className="min-h-[44px] px-4 rounded-full border border-[#141413]/18 bg-[#FFFFFF] text-[#141413] text-[13px] font-medium inline-flex items-center gap-1.5 hover:bg-[#F3F1EB] transition-colors cursor-pointer"
                    >
                      <HugeiconsIcon icon={PlusSignIcon} size={14} strokeWidth={2} aria-hidden="true" />
                      <span>Add another time</span>
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 pt-2">
                  <button
                    type="submit"
                    className="min-h-[46px] px-5 rounded-full bg-[#141413] text-[#F3F1EB] text-[14px] font-medium hover:bg-[#2E2D2A] active:scale-[0.98] transition-[background-color,transform] cursor-pointer"
                  >
                    {editingId ? 'Update medicine' : 'Add to schedule'}
                  </button>
                  <button
                    type="button"
                    onClick={closeMedForm}
                    className="min-h-[46px] px-5 rounded-full border border-[#141413]/16 bg-[#FFFFFF] text-[#141413] text-[14px] font-medium hover:bg-[#F3F1EB] transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            </section>
          ) : null}

          {/* Medicines List / Empty State */}
          <section
            aria-labelledby="medicines-heading"
            className="rounded-2xl bg-[#FFFFFF] border border-[#141413]/8 p-5 sm:p-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <h2
                id="medicines-heading"
                className="text-[20px] font-normal text-[#141413]"
              >
                Medicines
              </h2>
              {medicines.length > 0 ? (
                <button
                  type="button"
                  onClick={openAddForm}
                  className="min-h-[44px] px-4 rounded-full bg-[#E8E5DC] text-[#141413] text-[13px] font-medium inline-flex items-center gap-1.5 hover:bg-[#DBD6C9] transition-colors cursor-pointer"
                >
                  <HugeiconsIcon icon={PlusSignIcon} size={14} strokeWidth={2} aria-hidden="true" />
                  <span>Add medicine</span>
                </button>
              ) : null}
            </div>

            {medicines.length === 0 ? (
              <div className="rounded-2xl bg-[#F3F1EB] p-8 text-center">
                <span className="w-11 h-11 mx-auto rounded-xl bg-[#E8E5DC] text-[#141413] inline-flex items-center justify-center mb-3">
                  <HugeiconsIcon icon={Medicine02Icon} size={20} strokeWidth={1.8} aria-hidden="true" />
                </span>
                <h3 className="text-[20px] font-normal text-[#141413]">
                  Add the first medicine
                </h3>
                <p className="mt-1.5 text-[15px] text-[#5E5B54] max-w-sm mx-auto">
                  Enter a medicine name and at least one daily call time to set up reminders.
                </p>
                <button
                  type="button"
                  onClick={openAddForm}
                  className="mt-5 min-h-[46px] px-6 rounded-full bg-[#141413] text-[#F3F1EB] text-[14px] font-medium inline-flex items-center justify-center gap-1.5 hover:bg-[#2E2D2A] transition-colors cursor-pointer"
                >
                  <HugeiconsIcon icon={PlusSignIcon} size={15} strokeWidth={2} aria-hidden="true" />
                  <span>Add medicine</span>
                </button>
              </div>
            ) : (
              <ul className="flex flex-col gap-3">
                {medicines.map((med) => {
                  const isConfirming = confirmDeleteId === med.id;
                  return (
                    <li
                      key={med.id}
                      className="rounded-2xl bg-[#F3F1EB] border border-[#141413]/7 p-4 flex flex-col gap-3"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                        <div className="flex items-start gap-3 min-w-0">
                          <span className="w-10 h-10 rounded-xl bg-[#FFFFFF] border border-[#141413]/8 text-[#141413] inline-flex items-center justify-center shrink-0 mt-0.5">
                            <HugeiconsIcon
                              icon={Medicine02Icon}
                              size={18}
                              strokeWidth={1.8}
                              aria-hidden="true"
                            />
                          </span>
                          <div className="min-w-0">
                            <p className="text-[16px] font-medium text-[#141413] leading-snug">
                              {med.medicine_name}
                            </p>
                            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13.5px] text-[#141413] tabular-nums">
                              {med.call_times.map((t) => (
                                <span
                                  key={t}
                                  className="px-2.5 py-0.5 rounded-full bg-[#83BEF8]/30 text-[#141413] font-medium"
                                >
                                  {formatTime12Hour(t)}
                                </span>
                              ))}
                            </div>
                            {med.note ? (
                              <p className="mt-1.5 text-[14px] text-[#5E5B54]">
                                {med.note}
                              </p>
                            ) : null}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => openEditForm(med)}
                            aria-label={`Edit ${med.medicine_name}`}
                            className="min-h-[44px] px-3.5 rounded-full bg-[#FFFFFF] border border-[#141413]/12 text-[#141413] text-[13px] font-medium inline-flex items-center gap-1.5 hover:bg-[#E8E5DC] transition-colors cursor-pointer"
                          >
                            <HugeiconsIcon icon={Edit02Icon} size={14} strokeWidth={1.8} aria-hidden="true" />
                            <span>Edit</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(isConfirming ? null : med.id)}
                            aria-label={`Delete ${med.medicine_name}`}
                            aria-expanded={isConfirming}
                            className="min-h-[44px] px-3.5 rounded-full bg-[#FFFFFF] border border-[#141413]/12 text-[#141413] text-[13px] font-medium inline-flex items-center gap-1.5 hover:bg-[#FF7850]/22 transition-colors cursor-pointer"
                          >
                            <HugeiconsIcon icon={Delete02Icon} size={14} strokeWidth={1.8} aria-hidden="true" />
                            <span>Delete</span>
                          </button>
                        </div>
                      </div>

                      {/* In-page delete confirmation */}
                      {isConfirming ? (
                        <div
                          role="region"
                          aria-label={`Confirm deleting ${med.medicine_name}`}
                          className="rounded-xl bg-[#FF7850]/20 border border-[#FF7850] px-3.5 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5"
                        >
                          <p className="text-[14px] font-medium text-[#141413]">
                            Remove {med.medicine_name} from the daily schedule?
                          </p>
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="min-h-[44px] px-4 rounded-full bg-[#FFFFFF] border border-[#141413]/14 text-[#141413] text-[13px] font-medium hover:bg-[#F3F1EB] transition-colors cursor-pointer"
                            >
                              Keep
                            </button>
                            <button
                              type="button"
                              onClick={() => handleConfirmDelete(med.id)}
                              className="min-h-[44px] px-4 rounded-full bg-[#141413] text-[#F3F1EB] text-[13px] font-medium hover:bg-[#2E2D2A] transition-colors cursor-pointer"
                            >
                              Remove
                            </button>
                          </div>
                        </div>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* Save Schedule Bar + Saving / Success / Error Feedback */}
          <section
            aria-label="Save schedule"
            className="rounded-2xl bg-[#FFFFFF] border border-[#141413]/8 p-5 flex flex-col gap-3"
          >
            {saveStatus === 'success' && saveMessage ? (
              <p
                role="status"
                className="rounded-xl bg-[#CFBD3D]/28 border border-[#CFBD3D] px-3.5 py-2.5 text-[14px] font-medium text-[#141413] flex items-center gap-2"
              >
                <HugeiconsIcon icon={CheckmarkCircle02Icon} size={17} strokeWidth={2} aria-hidden="true" className="shrink-0" />
                <span>{saveMessage}</span>
              </p>
            ) : null}

            {saveStatus === 'error' && saveMessage ? (
              <p
                role="alert"
                className="rounded-xl bg-[#FF7850]/22 border border-[#FF7850] px-3.5 py-2.5 text-[14px] font-medium text-[#141413] flex items-center gap-2"
              >
                <HugeiconsIcon icon={Alert02Icon} size={17} strokeWidth={2} aria-hidden="true" className="shrink-0" />
                <span>{saveMessage}</span>
              </p>
            ) : null}

            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <p className="text-[15px] font-medium text-[#141413] tabular-nums">
                  {summaryLabel}
                </p>
                <p className="text-[13px] text-[#5E5B54]">
                  Sample data only — saved locally in this preview.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleSaveSchedule(true)}
                  className="min-h-[44px] px-4 rounded-full border border-[#141413]/14 bg-[#F3F1EB] text-[#141413] text-[13px] font-medium hover:bg-[#E8E5DC] transition-colors cursor-pointer whitespace-nowrap"
                >
                  Test error
                </button>

                <button
                  type="button"
                  onClick={() => handleSaveSchedule(false)}
                  disabled={saveStatus === 'saving'}
                  className="min-h-[46px] px-6 rounded-full bg-[#141413] text-[#F3F1EB] text-[14px] font-medium inline-flex items-center justify-center gap-2 hover:bg-[#2E2D2A] disabled:opacity-65 active:scale-[0.98] transition-[background-color,transform,opacity] cursor-pointer whitespace-nowrap"
                >
                  {saveStatus === 'saving' ? 'Saving…' : 'Save schedule'}
                </button>
              </div>
            </div>
          </section>
        </main>
      </div>
    </div>
  );
}
