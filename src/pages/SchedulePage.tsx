import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { HugeiconsIcon } from '@hugeicons/react';
import {
  PlusSignIcon,
  TranslateIcon,
} from '@hugeicons/core-free-icons';
import { LANGUAGES } from '@/data/content';
import {
  countDailyCalls,
  formatTime12Hour,
  validateIndiaPhone,
  type MedicineScheduleRow,
} from '@/data/schedule';
import { FilledIcon } from '@/components/dashboard/FilledIcon';
import { DashboardModal } from '@/components/dashboard/DashboardModal';
import { MedicineScanBox } from '@/components/dashboard/MedicineScanBox';
import { MedicineVoiceBox } from '@/components/dashboard/MedicineVoiceBox';
import { VoicePreviewButton } from '@/components/dashboard/VoicePreviewButton';
import { LanguagePickerCard } from '@/components/dashboard/LanguagePickerCard';
import { SarvamStatusPanel } from '@/components/dashboard/SarvamStatusPanel';
import {
  buildReminderPreviewText,
  BULBUL_V4_VOICES,
  fetchAgentVoice,
  fetchVoicePreference,
  getSavedTtsSpeaker,
  hasSavedTtsSpeaker,
  peekAgentVoice,
  peekVoicePreference,
  saveTtsSpeaker,
  saveVoicePreference,
  type AgentVoiceInfo,
} from '@/lib/sarvamExtras';
import { haptic } from '@/lib/haptics';
import { AnimatePresence, motion } from 'motion/react';
import { ScrollReveal, YAADSE_EASE } from '@/components/Reveal';
import {
  clearSchedule,
  deleteMedicine,
  fetchElders,
  fetchMedicinesWithTimes,
  formatPhoneDisplay,
  getIstTodayParts,
  peekElders,
  peekMedicinesWithTimes,
  peekPrimaryElder,
  saveMedicineWithTimes,
  upsertElder,
  type ElderRecord,
} from '@/lib/yaadseDb';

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
  const initialElders = peekElders();
  const initialElder = peekPrimaryElder();
  const initialMeds = peekMedicinesWithTimes(initialElder?.id);
  const initialAgentVoice = peekAgentVoice();
  const initialVoicePref = peekVoicePreference();
  const hasWarmCache = Boolean(initialElders && (!initialElder || initialMeds));

  const [loading, setLoading] = useState(!hasWarmCache);
  const [elders, setElders] = useState<ElderRecord[]>(() => initialElders ?? []);
  const [selectedElderId, setSelectedElderId] = useState<string | null>(() => initialElder?.id ?? null);
  const [elder, setElder] = useState<ElderRecord | null>(() => initialElder);
  const [elderName, setElderName] = useState(() => initialElder?.full_name ?? '');
  const [childName, setChildName] = useState(() => initialElder?.child_name || '');
  const [elderPhone, setElderPhone] = useState(() =>
    initialElder ? formatPhoneDisplay(initialElder.phone_e164) : ''
  );
  const [language, setLanguage] = useState(() => initialElder?.preferred_language ?? 'Hindi');
  const [speaker, setSpeaker] = useState<string>(
    () => initialVoicePref || getSavedTtsSpeaker()
  );
  const [agentVoice, setAgentVoice] = useState<AgentVoiceInfo | null>(() => initialAgentVoice);
  const [consentGiven, setConsentGiven] = useState(() => Boolean(initialElder?.consent_given));
  const [consentNote, setConsentNote] = useState(() => initialElder?.consent_note ?? '');
  const [callsPaused, setCallsPaused] = useState(() => Boolean(initialElder?.calls_paused));
  const [medicines, setMedicines] = useState<MedicineScheduleRow[]>(() =>
    (initialMeds ?? []).map((m) => ({
      id: m.id,
      elder_id: m.elder_id,
      medicine_name: m.medicine_name,
      call_times: m.call_times,
      note: m.note,
    }))
  );

  const [elderErrors, setElderErrors] = useState<{ name?: string; phone?: string }>({});

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [medForm, setMedForm] = useState<MedicineFormState>(EMPTY_MED_FORM);
  const [medError, setMedError] = useState<string>('');
  const [medSaving, setMedSaving] = useState(false);
  const [scanReview, setScanReview] = useState<{
    originalName: string;
    confirmed: boolean;
    confidence: number | null;
    source: 'scan' | 'voice';
  } | null>(null);
  const [scanBoxKey, setScanBoxKey] = useState(0);

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmClearSchedule, setConfirmClearSchedule] = useState(false);
  const [clearingSchedule, setClearingSchedule] = useState(false);

  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle');
  const [saveMessage, setSaveMessage] = useState<string>('');
  const [istTimeHHMM, setIstTimeHHMM] = useState<string>(() => getIstTodayParts().timeHHMM);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setIstTimeHHMM(getIstTodayParts().timeHHMM);
    }, 10_000);
    return () => window.clearInterval(timer);
  }, []);

  const loadSchedule = useCallback(
    async (overrideElderId?: string | null) => {
      const preferred = overrideElderId ?? selectedElderId;
      const eagerElderId = preferred ?? peekPrimaryElder()?.id;
      if (!overrideElderId && !hasWarmCache) {
        setLoading(true);
      }
      try {
        const [list, eagerMeds] = await Promise.all([
          fetchElders(),
          fetchMedicinesWithTimes(eagerElderId),
        ]);
        setElders(list);
        const active =
          (preferred ? list.find((e) => e.id === preferred) : undefined) ?? list[0] ?? null;
        setElder(active);
        setSelectedElderId(active?.id ?? null);
        if (active) {
          setElderName(active.full_name);
          setChildName(active.child_name || '');
          setElderPhone(formatPhoneDisplay(active.phone_e164));
          setLanguage(active.preferred_language);
          setConsentGiven(active.consent_given);
          setConsentNote(active.consent_note ?? '');
          setCallsPaused(active.calls_paused);
          const meds =
            active.id === eagerElderId || (!eagerElderId && active.id === list[0]?.id)
              ? eagerMeds
              : await fetchMedicinesWithTimes(active.id);
          setMedicines(
            meds.map((m) => ({
              id: m.id,
              elder_id: m.elder_id,
              medicine_name: m.medicine_name,
              call_times: m.call_times,
              note: m.note,
            }))
          );
        } else {
          setMedicines([]);
        }
      } catch (err) {
        setSaveStatus('error');
        setSaveMessage(err instanceof Error ? err.message : 'Could not load schedule.');
      } finally {
        setLoading(false);
      }
    },
    [selectedElderId, hasWarmCache]
  );

  useEffect(() => {
    void loadSchedule();
    let cancelled = false;
    const hadLocalSpeaker = hasSavedTtsSpeaker();
    void Promise.all([fetchVoicePreference(), fetchAgentVoice()]).then(
      ([serverSpeaker, agentInfo]) => {
        if (cancelled) return;
        if (agentInfo) setAgentVoice(agentInfo);
        if (serverSpeaker) {
          setSpeaker(serverSpeaker);
          saveTtsSpeaker(serverSpeaker);
          return;
        }
        if (
          !hadLocalSpeaker &&
          agentInfo &&
          (agentInfo.syncedFromAgent || agentInfo.source === 'env')
        ) {
          setSpeaker(agentInfo.speaker);
        }
      }
    );
    return () => {
      cancelled = true;
    };
  }, [loadSchedule]);

  const totalCalls = countDailyCalls(medicines);
  const summaryLabel =
    totalCalls === 1
      ? 'YaadSe will call 1 time a day'
      : `YaadSe will call ${totalCalls} times a day`;

  const ensureElderSaved = async (): Promise<ElderRecord | null> => {
    if (elder) return elder;
    const saved = await upsertElder({
      id: null,
      fullName: elderName,
      childName: childName || 'Family',
      phoneInput: elderPhone,
      preferredLanguage: language,
      consentGiven,
      consentNote,
      callsPaused,
    });
    setElder(saved);
    return saved;
  };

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

  const closeMedForm = useCallback(() => {
    setFormOpen(false);
    setEditingId(null);
    setMedError('');
    setScanReview(null);
  }, []);

  const updateTimeSlot = (index: number, value: string) => {
    setMedForm((prev) => ({
      ...prev,
      call_times: prev.call_times.map((t, i) => (i === index ? value : t)),
    }));
  };

  const addTimeSlot = () => {
    setMedForm((prev) => ({ ...prev, call_times: [...prev.call_times, '20:00'] }));
  };

  const removeTimeSlot = (index: number) => {
    setMedForm((prev) => ({
      ...prev,
      call_times: prev.call_times.filter((_, i) => i !== index),
    }));
  };

  const handleSaveMedicine = async (event: FormEvent<HTMLFormElement>) => {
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
      setMedError(
        scanReview.source === 'voice'
          ? 'Please confirm or edit the spoken medicine name before saving.'
          : 'Please confirm or edit the scanned medicine name before saving.'
      );
      return;
    }

    const cleanTimes = medForm.call_times.filter((t) => /^\d{2}:\d{2}$/.test(t));
    if (cleanTimes.length === 0) {
      setMedError('Add at least one valid call time.');
      haptic.error();
      return;
    }

    const uniqueSortedTimes = Array.from(new Set(cleanTimes)).sort();
    if (uniqueSortedTimes.length !== cleanTimes.length) {
      setMedError('Remove duplicate call times for the same medicine.');
      haptic.error();
      return;
    }

    setMedSaving(true);
    setMedError('');
    try {
      const activeElder = await ensureElderSaved();
      if (!activeElder) throw new Error('Save elder details (name and +91 phone) first.');
      const saved = await saveMedicineWithTimes({
        id: editingId,
        elderId: activeElder.id,
        medicineName: trimmedName,
        note: medForm.note.trim(),
        callTimes: uniqueSortedTimes,
      });

      setMedicines((prev) => {
        const mapped: MedicineScheduleRow = {
          id: saved.id,
          elder_id: saved.elder_id,
          medicine_name: saved.medicine_name,
          call_times: saved.call_times,
          note: saved.note,
        };
        if (editingId) {
          return prev.map((m) => (m.id === editingId ? mapped : m));
        }
        return [...prev, mapped];
      });
      const currentIstNow = getIstTodayParts().timeHHMM;
      setIstTimeHHMM(currentIstNow);
      setSaveStatus('success');
      setSaveMessage(
        saved.call_times.includes(currentIstNow)
          ? `Saved ${saved.medicine_name} — scheduled for right now (${formatTime12Hour(currentIstNow)} IST), dialing shortly.`
          : `Saved ${saved.medicine_name}.`
      );
      haptic.success();
      closeMedForm();
    } catch (err) {
      setMedError(err instanceof Error ? err.message : 'Could not save medicine.');
      haptic.error();
    } finally {
      setMedSaving(false);
    }
  };

  const handleConfirmDelete = async (id: string) => {
    try {
      await deleteMedicine(id);
      setMedicines((prev) => prev.filter((med) => med.id !== id));
      setConfirmDeleteId(null);
      if (editingId === id) closeMedForm();
      setSaveStatus('success');
      setSaveMessage('Medicine removed from schedule.');
      haptic.deleteConfirmed();
    } catch (err) {
      setSaveStatus('error');
      setSaveMessage(err instanceof Error ? err.message : 'Could not delete medicine.');
      haptic.error();
    }
  };

  const handleSaveElder = async () => {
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
      haptic.error();
      return;
    }

    setSaveStatus('saving');
    setSaveMessage('');
    try {
      const saved = await upsertElder({
        id: elder?.id ?? null,
        fullName: elderName,
        childName: childName || 'Family',
        phoneInput: normalized!,
        preferredLanguage: language,
        consentGiven,
        consentNote,
        previousConsentAt: elder?.consent_recorded_at,
        callsPaused,
        pausedReason: callsPaused ? (elder?.paused_reason ?? 'Paused from Schedule screen') : null,
      });
      setElder(saved);
      setElderPhone(formatPhoneDisplay(saved.phone_e164));
      setSaveStatus('success');
      setSaveMessage(
        `Saved ${saved.full_name} (${saved.consent_given ? 'consent recorded' : 'consent required before calls'}).`
      );
      haptic.success();
    } catch (err) {
      setSaveStatus('error');
      setSaveMessage(err instanceof Error ? err.message : 'Could not save elder details.');
      haptic.error();
    }
  };

  const handleSelectAndSaveLanguage = async (nextLanguage: string) => {
    setLanguage(nextLanguage);
    if (!elder) {
      setSaveStatus('success');
      setSaveMessage(`Call language set to ${nextLanguage}. Save elder details to keep it.`);
      haptic.success();
      return;
    }

    setSaveStatus('saving');
    setSaveMessage('');
    try {
      const saved = await upsertElder({
        id: elder.id,
        fullName: elderName.trim() || elder.full_name,
        childName: childName.trim() || elder.child_name || 'Family',
        phoneInput: validateIndiaPhone(elderPhone) || elder.phone_e164,
        preferredLanguage: nextLanguage,
        consentGiven,
        consentNote,
        previousConsentAt: elder.consent_recorded_at,
        callsPaused,
        pausedReason: callsPaused ? (elder.paused_reason ?? 'Paused from Schedule screen') : null,
      });
      setElder(saved);
      setSaveStatus('success');
      setSaveMessage(`Call language updated to ${nextLanguage}.`);
      haptic.success();
    } catch (err) {
      setSaveStatus('error');
      setSaveMessage(err instanceof Error ? err.message : 'Could not update language.');
      haptic.error();
    }
  };

  const handleClearSchedule = async (clearElderProfile: boolean) => {
    setClearingSchedule(true);
    setSaveMessage('');
    try {
      const res = await clearSchedule({ clearElder: clearElderProfile });
      setMedicines([]);
      setConfirmClearSchedule(false);
      setConfirmDeleteId(null);
      closeMedForm();
      if (clearElderProfile && res.clearedElder) {
        setElder(null);
        setElderName('');
        setChildName('');
        setElderPhone('');
        setConsentGiven(false);
        setConsentNote('');
        setCallsPaused(false);
        setSaveStatus('success');
        setSaveMessage('Schedule and elder profile deleted.');
      } else {
        setSaveStatus('success');
        setSaveMessage(
          res.removedMedicines === 1
            ? 'Removed 1 medicine from schedule.'
            : `Removed ${res.removedMedicines} medicines from schedule.`
        );
      }
      haptic.deleteConfirmed();
    } catch (err) {
      setSaveStatus('error');
      setSaveMessage(err instanceof Error ? err.message : 'Could not delete schedule.');
      haptic.error();
    } finally {
      setClearingSchedule(false);
    }
  };

  return (
    <div className="flex-1 min-w-0 flex flex-col relative overflow-x-clip">
      <a
        href="#schedule-main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-3.5 focus:py-2 focus:rounded-full focus:bg-[#141413] focus:text-[#F3F1EB] focus:text-[12.5px]"
      >
        Skip to schedule content
      </a>
        <div aria-hidden="true" className="hidden lg:block absolute top-16 right-0 w-40 h-20 ruled-lines-subtle pointer-events-none" />

        <header className="sticky top-0 z-30 bg-[#F3F1EB]/88 backdrop-blur-md border-b border-[#141413]/7">
          <div className="max-w-4xl mx-auto px-3 sm:px-6 h-13 sm:h-14 flex items-center justify-between gap-2.5 sm:gap-3">
            <div className="flex items-center gap-1 sm:gap-1.5 min-w-0">
              <div className="min-w-0">
                <h1 className="text-[15.5px] sm:text-[17px] leading-tight text-[#141413] font-medium truncate">
                  Schedule
                </h1>
                <p className="text-[11px] sm:text-[11.5px] text-[#5E5B54] leading-tight truncate">
                  Daily IST medicine calls &amp; consent
                </p>
              </div>
            </div>

            <motion.button
              type="button"
              whileTap={{ scale: 0.96 }}
              onClick={openAddForm}
              className="h-8.5 sm:h-9 px-3 sm:px-3.5 rounded-full yaadse-btn-dark text-[11.5px] sm:text-[12px] font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <HugeiconsIcon icon={PlusSignIcon} size={13} strokeWidth={2.2} aria-hidden="true" />
              <span>Add medicine</span>
            </motion.button>
          </div>
        </header>

        <main
          id="schedule-main"
          className="flex-1 max-w-4xl w-full mx-auto px-3 sm:px-6 pt-3.5 pb-[calc(5.25rem+env(safe-area-inset-bottom))] lg:pt-5 lg:pb-10 flex flex-col gap-3 sm:gap-3.5"
        >
          {loading ? (
            <p className="text-[13px] text-[#5E5B54]">Loading schedule…</p>
          ) : (
            <>
              {elders.length > 1 ? (
                <div role="tablist" aria-label="Select parent" className="flex flex-wrap items-center gap-1.5">
                  {elders.map((item) => {
                    const active = item.id === elder?.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => {
                          if (item.id === elder?.id) return;
                          haptic.selection();
                          setSelectedElderId(item.id);
                          setSaveStatus('idle');
                          setSaveMessage('');
                          void loadSchedule(item.id);
                        }}
                        className={`h-8 px-3.5 rounded-full text-[12px] font-medium transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#141413] text-[#F3F1EB]'
                            : 'bg-[#FFFFFF]/80 border border-[#141413]/12 text-[#141413] hover:bg-[#FFFFFF]'
                        }`}
                      >
                        {item.display_name} · {item.preferred_language}
                      </button>
                    );
                  })}
                </div>
              ) : null}

              <ScrollReveal y={14}>
                <section aria-live="polite" className="ref-frame-gradient rounded-2xl p-[4px] sm:p-[5px]">
                  <div className="rounded-[12px] yaadse-card px-3.5 py-3 sm:px-5 sm:py-4 flex items-center gap-2.5">
                    <FilledIcon name="clock" size={18} className="text-[#917F08] shrink-0" />
                    <div className="min-w-0">
                      <p key={totalCalls} className="soft-pop text-[15.5px] sm:text-[19px] font-normal text-[#141413] tabular-nums">
                        {summaryLabel}
                      </p>
                      <p className="text-[11.5px] sm:text-[12px] text-[#5E5B54] truncate tabular-nums">
                        {elderName.trim() || 'Elder'} · {language} · IST now {formatTime12Hour(istTimeHHMM)} ({istTimeHHMM}) · {medicines.length}{' '}
                        {medicines.length === 1 ? 'medicine' : 'medicines'}
                      </p>
                    </div>
                  </div>
                </section>
              </ScrollReveal>

              {/* Elder Details + Consent */}
              <ScrollReveal y={14} delay={0.04}>
                <section className="rounded-2xl yaadse-card p-3.5 sm:p-5 flex flex-col gap-3">
                  <h2 className="text-[15.5px] font-medium text-[#141413]">Elder details &amp; consent</h2>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <div className="flex flex-col gap-1">
                      <label htmlFor="elder-name" className="text-[12px] font-medium text-[#141413]">
                        Elder name
                      </label>
                      <input
                        id="elder-name"
                        type="text"
                        value={elderName}
                        onChange={(e) => {
                          setElderName(e.target.value);
                          if (elderErrors.name) setElderErrors((p) => ({ ...p, name: undefined }));
                        }}
                        placeholder="Kamala Devi (Amma)"
                        className="yaadse-input h-9 px-3 rounded-lg yaadse-well text-[13px] text-[#141413]"
                      />
                      {elderErrors.name ? <p className="text-[11px] text-[#8F2D14]">{elderErrors.name}</p> : null}
                    </div>

                    <div className="flex flex-col gap-1">
                      <label htmlFor="child-name" className="text-[12px] font-medium text-[#141413]">
                        Your name (child_name)
                      </label>
                      <input
                        id="child-name"
                        type="text"
                        value={childName}
                        onChange={(e) => setChildName(e.target.value)}
                        placeholder="Rohan"
                        className="yaadse-input h-9 px-3 rounded-lg yaadse-well text-[13px] text-[#141413]"
                      />
                    </div>

                    <div className="flex flex-col gap-1">
                      <label htmlFor="elder-phone" className="text-[12px] font-medium text-[#141413]">
                        Phone (+91)
                      </label>
                      <input
                        id="elder-phone"
                        type="tel"
                        value={elderPhone}
                        onChange={(e) => {
                          setElderPhone(e.target.value);
                          if (elderErrors.phone) setElderErrors((p) => ({ ...p, phone: undefined }));
                        }}
                        placeholder="+91 98765 43210"
                        className="yaadse-input h-9 px-3 rounded-lg yaadse-well text-[13px] text-[#141413] tabular-nums"
                      />
                      {elderErrors.phone ? <p className="text-[11px] text-[#8F2D14]">{elderErrors.phone}</p> : null}
                    </div>

                    <div className="flex flex-col gap-1">
                      <label htmlFor="elder-language" className="text-[12px] font-medium text-[#141413] inline-flex items-center gap-1.5">
                        <HugeiconsIcon icon={TranslateIcon} size={12} strokeWidth={2} aria-hidden="true" className="text-[#5E5B54]" />
                        <span>Call language</span>
                      </label>
                      <select
                        id="elder-language"
                        value={language}
                        onChange={(e) => setLanguage(e.target.value)}
                        className="yaadse-input h-9 px-3 rounded-lg yaadse-well text-[13px] text-[#141413]"
                      >
                        {LANGUAGES.map((lang) => (
                          <option key={lang.id} value={lang.name}>
                            {lang.name} ({lang.nativeName})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
                    <p className="text-[11.5px] text-[#5E5B54]">
                      Hear how a medicine reminder sounds in {language} using Sarvam Bulbul TTS.
                    </p>
                    <VoicePreviewButton
                      compact
                      language={language}
                      speaker={speaker}
                      label="Preview voice"
                      text={buildReminderPreviewText({
                        elderName: elder?.display_name || elderName.trim() || 'Amma',
                        medicineName: medicines[0]?.medicine_name || 'Vitamin D3',
                        note: medicines[0]?.note || '',
                        language,
                      })}
                    />
                  </div>

                  <div className="pt-2 border-t border-[#141413]/8 flex flex-col gap-2">
                    <label className="inline-flex items-start gap-2.5 text-[12.5px] text-[#141413] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={consentGiven}
                        onChange={(e) => setConsentGiven(e.target.checked)}
                        className="mt-0.5 w-4 h-4 accent-[#141413]"
                      />
                      <span>
                        <strong>Recorded consent:</strong> My elder knows about YaadSe and agreed to receive automated medicine reminder calls.
                        {elder?.consent_recorded_at ? (
                          <span className="block text-[11px] text-[#5E5B54] tabular-nums">
                            Recorded on {new Date(elder.consent_recorded_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}
                          </span>
                        ) : null}
                      </span>
                    </label>

                    <label className="inline-flex items-center gap-2.5 text-[12.5px] text-[#141413] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={callsPaused}
                        onChange={(e) => setCallsPaused(e.target.checked)}
                        className="w-4 h-4 accent-[#141413]"
                      />
                      <span>Pause future automated calls for this elder</span>
                    </label>
                  </div>
                </section>
              </ScrollReveal>

              {/* Compact Language & Voice Dropdowns */}
              <ScrollReveal y={14} delay={0.05}>
                <LanguagePickerCard
                  selectedLanguage={language}
                  selectedSpeaker={speaker}
                  agentVoice={agentVoice}
                  elderName={elder?.display_name || elderName}
                  sampleMedicineName={medicines[0]?.medicine_name || 'Vitamin D3'}
                  sampleNote={medicines[0]?.note || ''}
                  canSaveDirectly={Boolean(elder)}
                  saving={saveStatus === 'saving'}
                  onSpeakerChange={(nextSpeaker) => {
                    setSpeaker(nextSpeaker);
                    saveTtsSpeaker(nextSpeaker);
                    const voiceLabel =
                      BULBUL_V4_VOICES.find((v) => v.id === nextSpeaker)?.label || nextSpeaker;
                    void saveVoicePreference(nextSpeaker).then((res) => {
                      if (res.ok) {
                        setSaveStatus('success');
                        setSaveMessage(
                          `Voice set to ${voiceLabel} for demos, previews, and outgoing call preference.`
                        );
                      } else {
                        setSaveStatus('error');
                        setSaveMessage(res.error);
                      }
                    });
                  }}
                  onSelectAndSave={handleSelectAndSaveLanguage}
                />
              </ScrollReveal>

              {/* Add / Edit Medicine Popup (keeps Sarvam Vision MedicineScanBox & voice input!) */}
              <DashboardModal
                open={formOpen}
                title={editingId ? 'Edit medicine' : 'Add medicine'}
                subtitle="Scan a strip, speak the name, or enter details and IST call times."
                closeLabel="Close medicine popup"
                onClose={closeMedForm}
                maxWidthClass="sm:max-w-xl"
              >
                <form onSubmit={(e) => void handleSaveMedicine(e)} noValidate className="flex flex-col gap-3">
                      <AnimatePresence initial={false}>
                        {medError ? (
                          <motion.p
                            key={medError}
                            role="alert"
                            initial={{ opacity: 0, y: -4 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -4 }}
                            transition={{ duration: 0.16, ease: YAADSE_EASE }}
                            className="rounded-lg bg-[#FF7850]/20 border border-[#FF7850]/80 text-[#141413] px-3 py-2 text-[12.5px] font-medium"
                          >
                            {medError}
                          </motion.p>
                        ) : null}
                      </AnimatePresence>

                    <MedicineScanBox
                      key={scanBoxKey}
                      elderLanguage={language}
                      onScanSuccess={(medicineName, confidence) => {
                        setMedForm((prev) => ({ ...prev, medicine_name: medicineName }));
                        setScanReview({
                          originalName: medicineName,
                          confirmed: false,
                          confidence,
                          source: 'scan',
                        });
                        setMedError('');
                      }}
                      onClearScan={() => {
                        setScanReview((prev) => (prev?.source === 'scan' ? null : prev));
                        setMedError('');
                      }}
                    />

                    <MedicineVoiceBox
                      key={`voice-${scanBoxKey}`}
                      elderLanguage={language}
                      onTranscriptReady={(spokenName) => {
                        setMedForm((prev) => ({ ...prev, medicine_name: spokenName }));
                        setScanReview({
                          originalName: spokenName,
                          confirmed: false,
                          confidence: null,
                          source: 'voice',
                        });
                        setMedError('');
                      }}
                      onClear={() => {
                        setScanReview((prev) => (prev?.source === 'voice' ? null : prev));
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
                          placeholder="For example, Vitamin D3 1000 IU"
                          className="yaadse-input h-9 px-3 rounded-lg bg-[#FFFFFF] border border-[#141413]/12 text-[13px] text-[#141413]"
                        />
                        {scanReview ? (
                          medForm.medicine_name.trim() !== scanReview.originalName.trim() ? (
                            <p className="mt-1 text-[11.5px] text-[#1E5C99] font-medium">
                              Edited from {scanReview.source === 'voice' ? 'voice' : 'scan'} ({scanReview.originalName}) — ready to save.
                            </p>
                          ) : (
                            <label className="mt-1.5 inline-flex items-center gap-2 text-[12px] text-[#141413] cursor-pointer">
                              <input
                                type="checkbox"
                                checked={scanReview.confirmed}
                                onChange={(e) => {
                                  setScanReview((prev) =>
                                    prev ? { ...prev, confirmed: e.target.checked } : prev
                                  );
                                  if (medError) setMedError('');
                                }}
                                className="w-4 h-4 accent-[#141413]"
                              />
                              <span>
                                {scanReview.source === 'voice'
                                  ? 'I checked this spoken medicine name'
                                  : 'I checked this medicine name against the pack'}
                              </span>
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
                          onChange={(e) => setMedForm((prev) => ({ ...prev, note: e.target.value }))}
                          placeholder="After food"
                          className="yaadse-input h-9 px-3 rounded-lg bg-[#FFFFFF] border border-[#141413]/12 text-[13px] text-[#141413]"
                        />
                      </div>
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[12px] font-medium text-[#141413]">Call times (IST)</span>
                        <span className="text-[11px] text-[#5E5B54] tabular-nums">
                          Current IST: {formatTime12Hour(istTimeHHMM)} ({istTimeHHMM})
                        </span>
                      </div>
                      <div className="flex flex-col gap-2">
                        {medForm.call_times.map((timeValue, index) => (
                          <motion.div
                            key={index}
                            initial={{ opacity: 0, y: -4 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.16, ease: YAADSE_EASE }}
                            className="flex items-center gap-2"
                          >
                            <input
                              type="time"
                              value={timeValue}
                              onChange={(e) => updateTimeSlot(index, e.target.value)}
                              className="yaadse-input w-36 h-9 px-3 rounded-lg bg-[#FFFFFF] border border-[#141413]/12 text-[13px] text-[#141413] tabular-nums"
                            />
                            {medForm.call_times.length > 1 ? (
                              <motion.button
                                type="button"
                                whileTap={{ scale: 0.96 }}
                                onClick={() => removeTimeSlot(index)}
                                className="h-9 px-3 rounded-lg yaadse-btn-soft text-[12px] font-medium cursor-pointer"
                              >
                                Remove
                              </motion.button>
                            ) : null}
                          </motion.div>
                        ))}
                      </div>
                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.96 }}
                        onClick={addTimeSlot}
                        className="self-start h-8 px-3 rounded-full yaadse-btn-soft text-[12px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <HugeiconsIcon icon={PlusSignIcon} size={12} strokeWidth={2.2} aria-hidden="true" />
                        <span>Add another time</span>
                      </motion.button>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#141413]/8">
                      <motion.button
                        type="submit"
                        whileTap={{ scale: 0.96 }}
                        disabled={medSaving}
                        className="h-9 px-4 rounded-full yaadse-btn-dark text-[12.5px] font-medium cursor-pointer disabled:opacity-65"
                      >
                        {medSaving ? 'Saving…' : editingId ? 'Update medicine' : 'Add to schedule'}
                      </motion.button>
                      <VoicePreviewButton
                        language={language}
                        speaker={speaker}
                        label="Voice preview"
                        text={buildReminderPreviewText({
                          elderName: elder?.display_name || elderName.trim() || 'Amma',
                          medicineName: medForm.medicine_name.trim() || 'your medicine',
                          note: medForm.note.trim(),
                          language,
                        })}
                      />
                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.96 }}
                        onClick={closeMedForm}
                        className="h-9 px-4 rounded-full yaadse-btn-soft text-[12.5px] font-medium cursor-pointer"
                      >
                        Cancel
                      </motion.button>
                    </div>
                  </form>
              </DashboardModal>

              {/* Medicines List */}
              <ScrollReveal y={14} delay={0.06}>
                <section className="rounded-2xl yaadse-card p-3.5 sm:p-5">
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <h2 className="text-[15.5px] font-medium text-[#141413]">Medicines</h2>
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
                      <p className="text-[14px] font-medium text-[#141413]">Add the first medicine</p>
                      <p className="mt-1 text-[12.5px] text-[#5E5B54]">
                        Use Sarvam Vision scan or type the medicine name manually with IST call times.
                      </p>
                    </div>
                  ) : (
                    <ul className="divide-y divide-[#141413]/7">
                      <AnimatePresence initial={false}>
                        {medicines.map((med) => {
                          const isConfirming = confirmDeleteId === med.id;
                          return (
                            <motion.li
                              key={med.id}
                              initial={{ opacity: 0, y: 6 }}
                              animate={{ opacity: 1, y: 0 }}
                              exit={{ opacity: 0, x: -10, scale: 0.98 }}
                              transition={{ duration: 0.18, ease: YAADSE_EASE }}
                              className="py-3 first:pt-1 last:pb-1 flex flex-col gap-2.5"
                            >
                              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
                                <div className="min-w-0">
                                  <p className="text-[13.5px] font-medium text-[#141413]">{med.medicine_name}</p>
                                  <p className="mt-0.5 text-[12px] text-[#5E5B54] tabular-nums">
                                    {med.call_times.map(formatTime12Hour).join(' · ')}
                                    {med.note ? ` · ${med.note}` : ''}
                                  </p>
                                </div>
                                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                                  <VoicePreviewButton
                                    compact
                                    language={language}
                                    speaker={speaker}
                                    label="Preview"
                                    text={buildReminderPreviewText({
                                      elderName: elder?.display_name || elderName.trim() || 'Amma',
                                      medicineName: med.medicine_name,
                                      note: med.note,
                                      language,
                                    })}
                                  />
                                  <motion.button
                                    type="button"
                                    whileTap={{ scale: 0.96 }}
                                    onClick={() => openEditForm(med)}
                                    className="h-8 px-3 rounded-full yaadse-btn-soft text-[12px] font-medium cursor-pointer"
                                  >
                                    Edit
                                  </motion.button>
                                  <motion.button
                                    type="button"
                                    whileTap={{ scale: 0.96 }}
                                    onClick={() => setConfirmDeleteId(isConfirming ? null : med.id)}
                                    className="h-8 px-3 rounded-full yaadse-btn-soft hover:!bg-[#FF7850]/18 text-[12px] font-medium cursor-pointer"
                                  >
                                    Delete
                                  </motion.button>
                                </div>
                              </div>

                              <AnimatePresence initial={false}>
                                {isConfirming ? (
                                  <motion.div
                                    key="confirm-delete"
                                    initial={{ opacity: 0, y: -4, scale: 0.985 }}
                                    animate={{ opacity: 1, y: 0, scale: 1 }}
                                    exit={{ opacity: 0, y: -4, scale: 0.985 }}
                                    transition={{ duration: 0.16, ease: YAADSE_EASE }}
                                    className="rounded-xl bg-[#FF7850]/16 border border-[#FF7850]/75 px-3 py-2.5 flex items-center justify-between gap-2"
                                  >
                                    <p className="text-[12.5px] font-medium text-[#141413]">
                                      Remove {med.medicine_name}?
                                    </p>
                                    <div className="flex items-center gap-1.5">
                                      <motion.button
                                        type="button"
                                        whileTap={{ scale: 0.96 }}
                                        onClick={() => setConfirmDeleteId(null)}
                                        className="h-8 px-3 rounded-full yaadse-btn-soft text-[12px] font-medium cursor-pointer"
                                      >
                                        Keep
                                      </motion.button>
                                      <motion.button
                                        type="button"
                                        whileTap={{ scale: 0.96 }}
                                        onClick={() => void handleConfirmDelete(med.id)}
                                        className="h-8 px-3 rounded-full yaadse-btn-dark text-[12px] font-medium cursor-pointer"
                                      >
                                        Remove
                                      </motion.button>
                                    </div>
                                  </motion.div>
                                ) : null}
                              </AnimatePresence>
                            </motion.li>
                          );
                        })}
                      </AnimatePresence>
                    </ul>
                  )}
                </section>
              </ScrollReveal>

              {/* Save Elder & Schedule Bar */}
              <ScrollReveal y={14} delay={0.08}>
                <section className="rounded-2xl yaadse-card p-3.5 sm:p-4 flex flex-col gap-2.5">
                  <AnimatePresence mode="wait">
                    {saveStatus === 'success' && saveMessage ? (
                      <motion.p
                        key={`ok-${saveMessage}`}
                        role="status"
                        initial={{ opacity: 0, y: -4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -4 }}
                        transition={{ duration: 0.18, ease: YAADSE_EASE }}
                        className="rounded-lg bg-[#CFBD3D]/26 border border-[#CFBD3D] px-3 py-2 text-[12.5px] font-medium text-[#141413]"
                      >
                        {saveMessage}
                      </motion.p>
                    ) : null}
                    {saveStatus === 'error' && saveMessage ? (
                      <motion.p
                        key={`err-${saveMessage}`}
                        role="alert"
                        initial={{ opacity: 0, y: -4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -4 }}
                        transition={{ duration: 0.18, ease: YAADSE_EASE }}
                        className="rounded-lg bg-[#FF7850]/20 border border-[#FF7850]/80 px-3 py-2 text-[12.5px] font-medium text-[#141413]"
                      >
                        {saveMessage}
                      </motion.p>
                    ) : null}
                  </AnimatePresence>
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
                    <p className="text-[13px] font-medium text-[#141413] tabular-nums">
                      {summaryLabel} · Saved securely online
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      {elder || medicines.length > 0 ? (
                        <motion.button
                          type="button"
                          whileTap={{ scale: 0.96 }}
                          onClick={() => setConfirmClearSchedule((v) => !v)}
                          disabled={clearingSchedule}
                          className="h-9 px-3.5 rounded-full yaadse-btn-soft hover:!bg-[#FF7850]/18 text-[12.5px] font-medium cursor-pointer disabled:opacity-65"
                        >
                          Delete schedule
                        </motion.button>
                      ) : null}
                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.96 }}
                        onClick={() => void handleSaveElder()}
                        disabled={saveStatus === 'saving'}
                        className="h-9 px-4 rounded-full yaadse-btn-dark text-[12.5px] font-medium cursor-pointer disabled:opacity-65"
                      >
                        {saveStatus === 'saving' ? 'Saving…' : 'Save elder & consent'}
                      </motion.button>
                    </div>
                  </div>
                  <AnimatePresence initial={false}>
                    {confirmClearSchedule ? (
                      <motion.div
                        key="confirm-clear"
                        initial={{ opacity: 0, y: -4, scale: 0.985 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: -4, scale: 0.985 }}
                        transition={{ duration: 0.16, ease: YAADSE_EASE }}
                        className="rounded-xl bg-[#FF7850]/16 border border-[#FF7850]/75 px-3.5 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5"
                      >
                        <p className="text-[12.5px] font-medium text-[#141413]">
                          Delete all scheduled medicine calls? You can keep the elder profile or reset everything.
                        </p>
                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          <motion.button
                            type="button"
                            whileTap={{ scale: 0.96 }}
                            disabled={clearingSchedule}
                            onClick={() => setConfirmClearSchedule(false)}
                            className="h-8 px-3 rounded-full yaadse-btn-soft text-[12px] font-medium cursor-pointer"
                          >
                            Keep
                          </motion.button>
                          {medicines.length > 0 ? (
                            <motion.button
                              type="button"
                              whileTap={{ scale: 0.96 }}
                              disabled={clearingSchedule}
                              onClick={() => void handleClearSchedule(false)}
                              className="h-8 px-3 rounded-full yaadse-btn-soft text-[12px] font-medium cursor-pointer"
                            >
                              Clear medicines only
                            </motion.button>
                          ) : null}
                          <motion.button
                            type="button"
                            whileTap={{ scale: 0.96 }}
                            disabled={clearingSchedule}
                            onClick={() => void handleClearSchedule(true)}
                            className="h-8 px-3 rounded-full yaadse-btn-dark text-[12px] font-medium cursor-pointer disabled:opacity-65"
                          >
                            {clearingSchedule ? 'Deleting…' : 'Delete all & reset'}
                          </motion.button>
                        </div>
                      </motion.div>
                    ) : null}
                  </AnimatePresence>
                </section>
              </ScrollReveal>

              {/* Read-only Sarvam & Samvaad Connection Check */}
              <ScrollReveal y={14} delay={0.1}>
                <SarvamStatusPanel />
              </ScrollReveal>
            </>
          )}
      </main>
    </div>
  );
}
