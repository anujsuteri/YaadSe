import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { HugeiconsIcon } from '@hugeicons/react';
import {
  ArrowLeft01Icon,
  PlusSignIcon,
  TranslateIcon,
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
import { FilledIcon } from '@/components/dashboard/FilledIcon';
import { MedicineScanBox } from '@/components/dashboard/MedicineScanBox';
import { ScrollReveal } from '@/components/Reveal';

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

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [medForm, setMedForm] = useState<MedicineFormState>(EMPTY_MED_FORM);
  const [medError, setMedError] = useState<string>('');
  const [scanReview, setScanReview] = useState<{
    originalName: string;
    confirmed: boolean;
    confidence: number | null;
  } | null>(null);
  const [scanBoxKey, setScanBoxKey] = useState(0);

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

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
    setScanReview(null);
    setScanBoxKey((prev) => prev + 1);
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
    setScanReview(null);
    setScanBoxKey((prev) => prev + 1);
    setFormOpen(true);
    setConfirmDeleteId(null);
  };

  const closeMedForm = () => {
    setFormOpen(false);
    setEditingId(null);
    setMedError('');
    setScanReview(null);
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

    if (
      scanReview &&
      !scanReview.confirmed &&
      trimmedName === scanReview.originalName.trim()
    ) {
      setMedError('Please confirm or edit the scanned medicine name before saving.');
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
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-3.5 focus:py-2 focus:rounded-full focus:bg-[#141413] focus:text-[#F3F1EB] focus:text-[12.5px]"
      >
        Skip to schedule content
      </a>

      <DashboardNav activeSection="schedule" />

      <div className="flex-1 min-w-0 flex flex-col relative overflow-x-clip">
        <div
          aria-hidden="true"
          className="hidden lg:block absolute top-16 right-0 w-40 h-20 ruled-lines-subtle pointer-events-none"
        />

        {/* Slim header matched to landing page h-14 */}
        <header className="sticky top-0 z-30 bg-[#F3F1EB]/88 backdrop-blur-md border-b border-[#141413]/7">
          <div className="max-w-4xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 min-w-0">
              <Link
                to="/dashboard"
                aria-label="Back to Today dashboard"
                className="lg:hidden w-9 h-9 -ml-2 rounded-full inline-flex items-center justify-center text-[#141413] hover:bg-[#E6E3DA] transition-colors shrink-0"
              >
                <HugeiconsIcon
                  icon={ArrowLeft01Icon}
                  size={17}
                  strokeWidth={2}
                  aria-hidden="true"
                />
              </Link>
              <div className="min-w-0">
                <h1 className="text-[16px] sm:text-[17px] leading-tight text-[#141413] font-medium truncate">
                  Schedule
                </h1>
                <p className="text-[11.5px] text-[#5E5B54] leading-tight truncate">
                  Set up daily medicine calls
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={openAddForm}
              className="h-9 px-3.5 rounded-full yaadse-btn-dark text-[12px] font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <HugeiconsIcon icon={PlusSignIcon} size={13} strokeWidth={2.2} aria-hidden="true" />
              <span>Add medicine</span>
            </button>
          </div>
        </header>

        <main
          id="schedule-main"
          className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 pt-4 pb-24 lg:pt-5 lg:pb-10 flex flex-col gap-3.5"
        >
          {/* Live Summary Banner framed with matte coral-to-sky gradient */}
          <ScrollReveal y={14}>
          <section
            aria-live="polite"
            aria-label="Daily call summary"
            className="ref-frame-gradient rounded-2xl p-[5px]"
          >
            <div className="rounded-[12px] yaadse-card px-4 py-3.5 sm:px-5 sm:py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <FilledIcon name="clock" size={18} className="text-[#917F08]" />
                <div className="min-w-0">
                  <p className="text-[17px] sm:text-[19px] font-normal text-[#141413] leading-snug tabular-nums">
                    {summaryLabel}
                  </p>
                  <p className="text-[12px] text-[#5E5B54] truncate">
                    {elderName.trim() || 'Elder'} · {language} voice calls · {medicines.length}{' '}
                    {medicines.length === 1 ? 'medicine' : 'medicines'}
                  </p>
                </div>
              </div>
            </div>
          </section>
          </ScrollReveal>

          {/* Elder Details Card */}
          <ScrollReveal y={14} delay={0.04}>
          <section
            aria-labelledby="elder-details-heading"
            className="rounded-2xl yaadse-card p-4 sm:p-5"
          >
            <h2
              id="elder-details-heading"
              className="text-[15.5px] font-medium text-[#141413] mb-3"
            >
              Elder details
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <div className="flex flex-col gap-1">
                <label
                  htmlFor="elder-name"
                  className="text-[12px] font-medium text-[#141413] inline-flex items-center gap-1.5"
                >
                  <FilledIcon name="user" size={12} className="text-[#5E5B54]" />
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
                  className={`h-9 px-3 rounded-lg yaadse-well text-[13px] text-[#141413] placeholder:text-[#5E5B54]/70 ${
                    elderErrors.name ? '!border-[#9E3213]' : ''
                  }`}
                />
                {elderErrors.name ? (
                  <p id="elder-name-error" className="text-[11.5px] text-[#8F2D14]">
                    {elderErrors.name}
                  </p>
                ) : null}
              </div>

              <div className="flex flex-col gap-1">
                <label
                  htmlFor="elder-phone"
                  className="text-[12px] font-medium text-[#141413] inline-flex items-center gap-1.5"
                >
                  <FilledIcon name="phone" size={12} className="text-[#5E5B54]" />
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
                  className={`h-9 px-3 rounded-lg yaadse-well text-[13px] text-[#141413] placeholder:text-[#5E5B54]/70 tabular-nums ${
                    elderErrors.phone ? '!border-[#9E3213]' : ''
                  }`}
                />
                {elderErrors.phone ? (
                  <p id="elder-phone-error" className="text-[11.5px] text-[#8F2D14]">
                    {elderErrors.phone}
                  </p>
                ) : (
                  <p id="elder-phone-hint" className="text-[11px] text-[#5E5B54]">
                    Any Indian mobile or +91 number
                  </p>
                )}
              </div>

              <div className="flex flex-col gap-1 sm:col-span-2 lg:col-span-1">
                <label
                  htmlFor="elder-language"
                  className="text-[12px] font-medium text-[#141413] inline-flex items-center gap-1.5"
                >
                  <HugeiconsIcon icon={TranslateIcon} size={12} strokeWidth={2} aria-hidden="true" className="text-[#5E5B54]" />
                  <span>Call language</span>
                </label>
                <select
                  id="elder-language"
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  className="h-9 px-3 rounded-lg yaadse-well text-[13px] text-[#141413]"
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
          </ScrollReveal>

          {/* Inline Add / Edit Medicine Form */}
          {formOpen ? (
            <section
              aria-labelledby="med-form-heading"
              className="rounded-2xl yaadse-card-sand p-4 sm:p-5"
            >
              <div className="flex items-center justify-between gap-2 mb-3">
                <h2
                  id="med-form-heading"
                  className="text-[15px] font-medium text-[#141413]"
                >
                  {editingId ? 'Edit medicine' : 'Add medicine'}
                </h2>
                <button
                  type="button"
                  onClick={closeMedForm}
                  aria-label="Close medicine form"
                  className="w-8 h-8 -mr-1 rounded-full inline-flex items-center justify-center text-[#141413] hover:bg-[#FFFFFF]/70 transition-colors cursor-pointer"
                >
                  <HugeiconsIcon icon={Cancel01Icon} size={15} strokeWidth={2} aria-hidden="true" />
                </button>
              </div>

              <form onSubmit={handleSaveMedicine} noValidate className="flex flex-col gap-3">
                {medError ? (
                  <p
                    role="alert"
                    className="rounded-lg bg-[#FF7850]/20 border border-[#FF7850]/80 text-[#141413] px-3 py-2 text-[12.5px] font-medium flex items-center gap-2"
                  >
                    <FilledIcon name="alert" size={14} className="text-[#B93A18]" />
                    <span>{medError}</span>
                  </p>
                ) : null}

                <MedicineScanBox
                  key={scanBoxKey}
                  elderLanguage={language}
                  onScanSuccess={(medicineName, confidence) => {
                    setMedForm((prev) => ({ ...prev, medicine_name: medicineName }));
                    setScanReview({
                      originalName: medicineName,
                      confirmed: false,
                      confidence,
                    });
                    setMedError('');
                  }}
                  onClearScan={() => {
                    setScanReview(null);
                    setMedError('');
                  }}
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="flex flex-col gap-1">
                    <label htmlFor="med-name" className="text-[12px] font-medium text-[#141413]">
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
                      aria-describedby={scanReview ? 'med-scan-review' : undefined}
                      placeholder="For example, Vitamin D3 1000 IU"
                      className={`h-9 px-3 rounded-lg bg-[#FFFFFF] border text-[13px] text-[#141413] placeholder:text-[#5E5B54]/70 ${
                        scanReview &&
                        !scanReview.confirmed &&
                        medForm.medicine_name.trim() === scanReview.originalName.trim()
                          ? 'border-[#1E5C99]'
                          : 'border-[#141413]/12'
                      }`}
                    />
                    {scanReview ? (
                      medForm.medicine_name.trim() !== scanReview.originalName.trim() ? (
                        <p
                          id="med-scan-review"
                          className="mt-1 text-[11.5px] text-[#1E5C99] font-medium"
                        >
                          Edited from scan ({scanReview.originalName}) — ready to save.
                        </p>
                      ) : (
                        <label
                          id="med-scan-review"
                          className="mt-1.5 min-h-[32px] inline-flex items-center gap-2 text-[12px] text-[#141413] cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={scanReview.confirmed}
                            onChange={(e) => {
                              setScanReview((prev) =>
                                prev ? { ...prev, confirmed: e.target.checked } : prev
                              );
                              if (medError) setMedError('');
                            }}
                            className="w-4 h-4 accent-[#141413] cursor-pointer shrink-0"
                          />
                          <span>I checked this medicine name against the pack</span>
                        </label>
                      )
                    ) : null}
                  </div>

                  <div className="flex flex-col gap-1">
                    <label htmlFor="med-note" className="text-[12px] font-medium text-[#141413]">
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
                      className="h-9 px-3 rounded-lg bg-[#FFFFFF] border border-[#141413]/12 text-[13px] text-[#141413] placeholder:text-[#5E5B54]/70"
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  <span className="text-[12px] font-medium text-[#141413]">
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
                          className="flex-1 sm:flex-none sm:w-36 h-9 px-3 rounded-lg bg-[#FFFFFF] border border-[#141413]/12 text-[13px] text-[#141413] tabular-nums"
                        />
                        {medForm.call_times.length > 1 ? (
                          <button
                            type="button"
                            onClick={() => removeTimeSlot(index)}
                            aria-label={`Remove call time ${index + 1}`}
                            className="h-9 px-3 rounded-lg yaadse-btn-soft text-[12px] font-medium cursor-pointer whitespace-nowrap"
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
                      className="h-8 px-3 rounded-full yaadse-btn-soft text-[12px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <HugeiconsIcon icon={PlusSignIcon} size={12} strokeWidth={2.2} aria-hidden="true" />
                      <span>Add another time</span>
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="submit"
                    className="h-9 px-4 rounded-full yaadse-btn-dark text-[12.5px] font-medium cursor-pointer"
                  >
                    {editingId ? 'Update medicine' : 'Add to schedule'}
                  </button>
                  <button
                    type="button"
                    onClick={closeMedForm}
                    className="h-9 px-4 rounded-full yaadse-btn-soft text-[12.5px] font-medium cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            </section>
          ) : null}

          {/* Medicines List / Empty State */}
          <ScrollReveal y={14} delay={0.06}>
          <section
            aria-labelledby="medicines-heading"
            className="rounded-2xl yaadse-card p-4 sm:p-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h2
                id="medicines-heading"
                className="text-[15.5px] font-medium text-[#141413]"
              >
                Medicines
              </h2>
              {medicines.length > 0 ? (
                <button
                  type="button"
                  onClick={openAddForm}
                  className="h-8 px-3 rounded-full yaadse-btn-soft text-[12px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <HugeiconsIcon icon={PlusSignIcon} size={12} strokeWidth={2.2} aria-hidden="true" />
                  <span>Add medicine</span>
                </button>
              ) : null}
            </div>

            {medicines.length === 0 ? (
              <div className="rounded-xl yaadse-well p-6 text-center">
                <FilledIcon name="medicine" size={22} className="mx-auto text-[#141413] mb-2" />
                <h3 className="text-[15.5px] font-medium text-[#141413]">
                  Add the first medicine
                </h3>
                <p className="mt-1 text-[12.5px] text-[#5E5B54] max-w-sm mx-auto">
                  Enter a medicine name and at least one daily call time to set up reminders.
                </p>
                <button
                  type="button"
                  onClick={openAddForm}
                  className="mt-4 h-9 px-4 rounded-full yaadse-btn-dark text-[12.5px] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <HugeiconsIcon icon={PlusSignIcon} size={13} strokeWidth={2.2} aria-hidden="true" />
                  <span>Add medicine</span>
                </button>
              </div>
            ) : (
              <ul className="divide-y divide-[#141413]/7">
                {medicines.map((med) => {
                  const isConfirming = confirmDeleteId === med.id;
                  return (
                    <li
                      key={med.id}
                      className="py-3 first:pt-1 last:pb-1 flex flex-col gap-2.5"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
                        <div className="flex items-start gap-2.5 min-w-0">
                          <FilledIcon
                            name="medicine"
                            size={15}
                            className="text-[#2669AE] mt-0.5"
                          />
                          <div className="min-w-0">
                            <p className="text-[13.5px] font-medium text-[#141413] leading-snug">
                              {med.medicine_name}
                            </p>
                            <p className="mt-0.5 text-[12px] text-[#5E5B54] tabular-nums">
                              {med.call_times.map(formatTime12Hour).join(' · ')}
                              {med.note ? ` · ${med.note}` : ''}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => openEditForm(med)}
                            aria-label={`Edit ${med.medicine_name}`}
                            className="h-8 px-3 rounded-full yaadse-btn-soft text-[12px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <FilledIcon name="edit" size={12} className="text-[#141413]" />
                            <span>Edit</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(isConfirming ? null : med.id)}
                            aria-label={`Delete ${med.medicine_name}`}
                            aria-expanded={isConfirming}
                            className="h-8 px-3 rounded-full yaadse-btn-soft hover:!bg-[#FF7850]/18 text-[12px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <FilledIcon name="delete" size={12} className="text-[#B93A18]" />
                            <span>Delete</span>
                          </button>
                        </div>
                      </div>

                      {isConfirming ? (
                        <div
                          role="region"
                          aria-label={`Confirm deleting ${med.medicine_name}`}
                          className="rounded-xl bg-[#FF7850]/16 border border-[#FF7850]/75 px-3 py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
                        >
                          <p className="text-[12.5px] font-medium text-[#141413]">
                            Remove {med.medicine_name} from the daily schedule?
                          </p>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="h-8 px-3 rounded-full yaadse-btn-soft text-[12px] font-medium cursor-pointer"
                            >
                              Keep
                            </button>
                            <button
                              type="button"
                              onClick={() => handleConfirmDelete(med.id)}
                              className="h-8 px-3 rounded-full yaadse-btn-dark text-[12px] font-medium cursor-pointer"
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
          </ScrollReveal>

          {/* Save Schedule Bar */}
          <ScrollReveal y={14} delay={0.08}>
          <section
            aria-label="Save schedule"
            className="rounded-2xl yaadse-card p-4 flex flex-col gap-2.5"
          >
            {saveStatus === 'success' && saveMessage ? (
              <p
                role="status"
                className="rounded-lg bg-[#CFBD3D]/26 border border-[#CFBD3D] px-3 py-2 text-[12.5px] font-medium text-[#141413] flex items-center gap-2"
              >
                <FilledIcon name="checkCircle" size={14} className="text-[#6E5F04]" />
                <span>{saveMessage}</span>
              </p>
            ) : null}

            {saveStatus === 'error' && saveMessage ? (
              <p
                role="alert"
                className="rounded-lg bg-[#FF7850]/20 border border-[#FF7850]/80 px-3 py-2 text-[12.5px] font-medium text-[#141413] flex items-center gap-2"
              >
                <FilledIcon name="alert" size={14} className="text-[#B93A18]" />
                <span>{saveMessage}</span>
              </p>
            ) : null}

            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
              <div>
                <p className="text-[13px] font-medium text-[#141413] tabular-nums">
                  {summaryLabel}
                </p>
                <p className="text-[11.5px] text-[#5E5B54]">
                  Sample data only — saved locally in this preview.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleSaveSchedule(true)}
                  className="h-9 px-3.5 rounded-full yaadse-btn-soft text-[12px] font-medium cursor-pointer whitespace-nowrap"
                >
                  Test error
                </button>

                <button
                  type="button"
                  onClick={() => handleSaveSchedule(false)}
                  disabled={saveStatus === 'saving'}
                  className="h-9 px-4 rounded-full yaadse-btn-dark text-[12.5px] font-medium inline-flex items-center justify-center gap-1.5 disabled:opacity-65 cursor-pointer whitespace-nowrap"
                >
                  {saveStatus === 'saving' ? 'Saving…' : 'Save schedule'}
                </button>
              </div>
            </div>
          </section>
          </ScrollReveal>
        </main>
      </div>
    </div>
  );
}
