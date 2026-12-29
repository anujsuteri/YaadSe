import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { HugeiconsIcon } from '@hugeicons/react';
import { PlusSignIcon } from '@hugeicons/core-free-icons';
import {
  RELATION_SUGGESTIONS,
  type DeviceNotificationState,
  type FamilyFilter,
  type FamilyMemberRow,
  type MemberNotificationStatus,
} from '@/data/family';
import { validateIndiaPhone } from '@/data/schedule';
import { FilledIcon } from '@/components/dashboard/FilledIcon';
import { DashboardModal } from '@/components/dashboard/DashboardModal';
import { AnimatePresence, motion } from 'motion/react';
import { ScrollReveal, SPRING_SNAPPY, YAADSE_EASE } from '@/components/Reveal';
import {
  deleteFamilyMember,
  fetchElders,
  fetchFamilyMembers,
  fetchServerStatus,
  formatPhoneDisplay,
  peekElders,
  peekFamilyMembers,
  peekPrimaryElder,
  peekServerStatus,
  saveFamilyMember,
  toggleFamilyAlertField,
  triggerTestPush,
  type ElderRecord,
} from '@/lib/yaadseDb';
import {
  getDevicePushState,
  subscribeDeviceForPush,
  unsubscribeDeviceFromPush,
} from '@/lib/webPushClient';
import {
  haptic,
  isHapticsEnabled,
  setHapticsEnabled,
} from '@/lib/haptics';

interface MemberFormState {
  full_name: string;
  relation: string;
  phone_raw: string;
  problem_alerts_enabled: boolean;
  no_answer_alerts_enabled: boolean;
}

const EMPTY_MEMBER_FORM: MemberFormState = {
  full_name: '',
  relation: 'Daughter',
  phone_raw: '',
  problem_alerts_enabled: true,
  no_answer_alerts_enabled: true,
};

const FILTER_OPTIONS: { id: FamilyFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'problem_alerts', label: 'Problem alerts' },
  { id: 'no_answer_alerts', label: 'No-answer alerts' },
];

function NotificationStatusText({ status }: { status: MemberNotificationStatus }) {
  if (status === 'enabled') {
    return (
      <span className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[#1E5C99]">
        <FilledIcon name="bell" size={11} className="text-[#1E5C99]" />
        <span>Notifications on</span>
      </span>
    );
  }
  if (status === 'blocked') {
    return (
      <span className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[#B93A18]">
        <FilledIcon name="bellOff" size={11} className="text-[#B93A18]" />
        <span>Blocked</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[#5E5B54]">
      <FilledIcon name="smartphone" size={11} className="text-[#5E5B54]" />
      <span>Pending on device</span>
    </span>
  );
}

function AlertToggle({
  id,
  label,
  checked,
  onChange,
}: {
  id: string;
  label: string;
  checked: boolean;
  onChange: () => void;
}) {
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      data-haptic="off"
      onClick={onChange}
      className="h-9 w-full px-3 rounded-lg yaadse-well flex items-center justify-between gap-2.5 hover:bg-[#E8E4DA] transition-colors duration-150 cursor-pointer"
    >
      <span className="text-[12.5px] text-[#141413] text-left">{label}</span>
      <span
        aria-hidden="true"
        className={`relative w-8 h-[18px] rounded-full transition-colors duration-200 shrink-0 flex items-center px-[2px] ${
          checked ? 'bg-[#141413]' : 'bg-[#D0CAC0]'
        }`}
      >
        <motion.span
          animate={{ x: checked ? 14 : 0 }}
          transition={SPRING_SNAPPY}
          className="w-3.5 h-3.5 rounded-full bg-[#FAF6EE]"
        />
      </span>
    </button>
  );
}

export function FamilyPage() {
  const initialElders = peekElders();
  const initialElder = peekPrimaryElder();
  const initialStatus = peekServerStatus();
  const initialMembers = peekFamilyMembers(initialElder?.id);
  const hasWarmCache = Boolean(initialElders && (!initialElder || initialMembers));

  const [elders, setElders] = useState<ElderRecord[]>(() => initialElders ?? []);
  const [selectedElderId, setSelectedElderId] = useState<string | null>(() => initialElder?.id ?? null);
  const [elder, setElder] = useState<ElderRecord | null>(() => initialElder);
  const [members, setMembers] = useState<FamilyMemberRow[]>(() =>
    (initialMembers ?? []).map((r) => ({
      id: r.id,
      elder_id: r.elder_id,
      full_name: r.full_name,
      relation: r.relation,
      phone_raw: formatPhoneDisplay(r.phone_e164),
      notification_status: r.notification_status,
      problem_alerts_enabled: r.problem_alerts_enabled,
      no_answer_alerts_enabled: r.no_answer_alerts_enabled,
    }))
  );
  const [loading, setLoading] = useState(!hasWarmCache);
  const [hapticsOn, setHapticsOn] = useState<boolean>(() => isHapticsEnabled());
  const [errorMsg, setErrorMsg] = useState('');
  const [filter, setFilter] = useState<FamilyFilter>('all');

  const [deviceState, setDeviceState] = useState<DeviceNotificationState>(() => getDevicePushState());
  const [vapidPublicKey, setVapidPublicKey] = useState<string | null>(() =>
    initialStatus?.vapidConfigured ? initialStatus.vapidPublicKey : null
  );
  const [pushBusy, setPushBusy] = useState(false);
  const [pushMessage, setPushMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [memberForm, setMemberForm] = useState<MemberFormState>(EMPTY_MEMBER_FORM);
  const [formError, setFormError] = useState('');
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);

  const loadFamily = useCallback(
    async (overrideElderId?: string | null) => {
      const preferred = overrideElderId ?? selectedElderId;
      const eagerElderId = preferred ?? peekPrimaryElder()?.id;
      if (!overrideElderId && !hasWarmCache) {
        setLoading(true);
      }
      setErrorMsg('');
      try {
        const [elderList, status, eagerRows] = await Promise.all([
          fetchElders(),
          fetchServerStatus(),
          fetchFamilyMembers(eagerElderId),
        ]);
        setElders(elderList);
        const active =
          (preferred ? elderList.find((e) => e.id === preferred) : undefined) ??
          elderList[0] ??
          null;
        setElder(active);
        setSelectedElderId(active?.id ?? null);
        setVapidPublicKey(status?.vapidConfigured ? status.vapidPublicKey : null);
        const rows = !active
          ? []
          : active.id === eagerElderId || (!eagerElderId && active.id === elderList[0]?.id)
            ? eagerRows
            : await fetchFamilyMembers(active.id);
        setMembers(
          rows.map((r) => ({
            id: r.id,
            elder_id: r.elder_id,
            full_name: r.full_name,
            relation: r.relation,
            phone_raw: formatPhoneDisplay(r.phone_e164),
            notification_status: r.notification_status,
            problem_alerts_enabled: r.problem_alerts_enabled,
            no_answer_alerts_enabled: r.no_answer_alerts_enabled,
          }))
        );
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Could not load family members.');
      } finally {
        setLoading(false);
      }
    },
    [selectedElderId, hasWarmCache]
  );

  useEffect(() => {
    void loadFamily();
    setDeviceState(getDevicePushState());
  }, [loadFamily]);

  const filteredMembers = useMemo(() => {
    if (filter === 'problem_alerts') return members.filter((m) => m.problem_alerts_enabled);
    if (filter === 'no_answer_alerts') return members.filter((m) => m.no_answer_alerts_enabled);
    return members;
  }, [members, filter]);

  const openAddForm = () => {
    setEditingId(null);
    setMemberForm(EMPTY_MEMBER_FORM);
    setFormError('');
    setFormOpen(true);
    setConfirmRemoveId(null);
  };

  const openEditForm = (member: FamilyMemberRow) => {
    setEditingId(member.id);
    setMemberForm({
      full_name: member.full_name,
      relation: member.relation,
      phone_raw: member.phone_raw,
      problem_alerts_enabled: member.problem_alerts_enabled,
      no_answer_alerts_enabled: member.no_answer_alerts_enabled,
    });
    setFormError('');
    setFormOpen(true);
    setConfirmRemoveId(null);
  };

  const closeForm = useCallback(() => {
    setFormOpen(false);
    setEditingId(null);
    setFormError('');
  }, []);

  const handleSubmitMember = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!elder) {
      setFormError('Set up your elder in Schedule first before adding family members.');
      return;
    }
    if (!memberForm.full_name.trim()) {
      setFormError('Please enter the family member’s name.');
      return;
    }
    if (!memberForm.relation.trim()) {
      setFormError('Please enter their relation.');
      return;
    }
    const normalizedPhone = validateIndiaPhone(memberForm.phone_raw);
    if (!normalizedPhone) {
      setFormError('Enter a valid +91 10-digit Indian phone number.');
      return;
    }

    try {
      const saved = await saveFamilyMember({
        id: editingId,
        elderId: elder.id,
        fullName: memberForm.full_name,
        relation: memberForm.relation,
        phoneInput: normalizedPhone,
        problemAlertsEnabled: memberForm.problem_alerts_enabled,
        noAnswerAlertsEnabled: memberForm.no_answer_alerts_enabled,
      });
      const mapped: FamilyMemberRow = {
        id: saved.id,
        elder_id: saved.elder_id,
        full_name: saved.full_name,
        relation: saved.relation,
        phone_raw: formatPhoneDisplay(saved.phone_e164),
        notification_status: saved.notification_status,
        problem_alerts_enabled: saved.problem_alerts_enabled,
        no_answer_alerts_enabled: saved.no_answer_alerts_enabled,
      };
      setMembers((prev) =>
        editingId ? prev.map((m) => (m.id === editingId ? mapped : m)) : [...prev, mapped]
      );
      haptic.success();
      closeForm();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not save family member.');
      haptic.error();
    }
  };

  const handleConfirmRemove = async (id: string) => {
    try {
      await deleteFamilyMember(id);
      setMembers((prev) => prev.filter((m) => m.id !== id));
      setConfirmRemoveId(null);
      if (editingId === id) closeForm();
      haptic.deleteConfirmed();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not remove member.');
      haptic.error();
    }
  };

  const toggleMemberAlert = async (
    member: FamilyMemberRow,
    field: 'problem_alerts_enabled' | 'no_answer_alerts_enabled'
  ) => {
    const nextValue = !member[field];
    haptic.toggle(nextValue);
    setMembers((prev) =>
      prev.map((m) => (m.id === member.id ? { ...m, [field]: nextValue } : m))
    );
    try {
      await toggleFamilyAlertField(member.id, field, nextValue);
    } catch {
      haptic.error();
      setMembers((prev) =>
        prev.map((m) => (m.id === member.id ? { ...m, [field]: !nextValue } : m))
      );
    }
  };

  const handleEnableDevice = async () => {
    setPushBusy(true);
    setPushMessage(null);
    try {
      const res = await subscribeDeviceForPush({
        elderId: elder?.id ?? null,
        vapidPublicKey,
      });
      setDeviceState(res.state);
      setPushMessage({
        ok: res.ok,
        text: res.ok
          ? 'Subscribed this device for urgent, problem, and no-answer Web Push alerts.'
          : res.error ?? 'Could not enable notifications.',
      });
      if (res.ok) haptic.success();
      else haptic.error();
    } finally {
      setPushBusy(false);
    }
  };

  const handleDisableDevice = async () => {
    setPushBusy(true);
    setPushMessage(null);
    try {
      await unsubscribeDeviceFromPush();
      setDeviceState(getDevicePushState());
      setPushMessage({ ok: true, text: 'Push subscription removed from this device.' });
      haptic.toggle(false);
    } finally {
      setPushBusy(false);
    }
  };

  const handleSendTestPush = async () => {
    setPushBusy(true);
    setPushMessage(null);
    try {
      const res = await triggerTestPush();
      const ok = res.ok && res.sent > 0;
      setPushMessage({
        ok,
        text: res.ok
          ? res.sent > 0
            ? `Sent test alert to ${res.sent} active ${res.sent === 1 ? 'device' : 'devices'}.`
            : 'No active subscriptions found yet. Enable notifications on this device first.'
          : res.error ?? 'Could not send test push.',
      });
      if (ok) haptic.success();
      else haptic.warning();
    } finally {
      setPushBusy(false);
    }
  };

  const vapidReady = Boolean(vapidPublicKey);

  return (
    <div className="flex-1 min-w-0 flex flex-col relative overflow-x-clip">
        <header className="sticky top-0 z-30 bg-[#F3F1EB]/88 backdrop-blur-md border-b border-[#141413]/7">
          <div className="max-w-4xl mx-auto px-3 sm:px-6 h-13 sm:h-14 flex items-center justify-between gap-2.5 sm:gap-3">
            <div className="flex items-center gap-1 sm:gap-1.5 min-w-0">
              <div className="min-w-0">
                <h1 className="text-[15.5px] sm:text-[17px] leading-tight text-[#141413] font-medium truncate">
                  Family
                </h1>
                <p className="text-[11px] sm:text-[11.5px] text-[#5E5B54] leading-tight truncate">
                  Alert contacts &amp; Web Push alerts
                </p>
              </div>
            </div>

            <motion.button
              type="button"
              whileTap={{ scale: 0.96 }}
              onClick={openAddForm}
              className="h-8.5 sm:h-9 px-3 sm:px-3.5 rounded-full yaadse-btn-dark text-[11.5px] sm:text-[12px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <HugeiconsIcon icon={PlusSignIcon} size={13} strokeWidth={2.2} aria-hidden="true" />
              <span>Add member</span>
            </motion.button>
          </div>
        </header>

        <main
          id="family-main"
          className="flex-1 max-w-4xl w-full mx-auto px-3 sm:px-6 pt-3.5 pb-[calc(5.25rem+env(safe-area-inset-bottom))] lg:pt-5 lg:pb-10 flex flex-col gap-3 sm:gap-3.5"
        >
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
                      void loadFamily(item.id);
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

          {/* Real Web Push subscription card */}
          <ScrollReveal y={14}>
            <section className="ref-frame-gradient rounded-xl p-[3px]">
              <div className="rounded-[9px] yaadse-card px-3 py-2.5 sm:px-3.5 sm:py-2.5 flex flex-col gap-2">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  <div className="flex items-start sm:items-center gap-2 min-w-0">
                    <FilledIcon
                      name={
                        deviceState === 'allowed'
                          ? 'checkCircle'
                          : deviceState === 'blocked'
                            ? 'bellOff'
                            : deviceState === 'unsupported'
                              ? 'alert'
                              : 'bell'
                      }
                      size={15}
                      className={`mt-0.5 sm:mt-0 shrink-0 ${
                        deviceState === 'allowed'
                          ? 'text-[#1E5C99]'
                          : deviceState === 'blocked'
                            ? 'text-[#B93A18]'
                            : 'text-[#917F08]'
                      }`}
                    />
                    <div className="min-w-0">
                      <h2 className="text-[13px] font-medium leading-tight text-[#141413]">
                        Push alerts on this device
                      </h2>
                      <p className="text-[11px] text-[#5E5B54] leading-snug mt-0.5">
                        Instant alerts for urgent phrases, issues &amp; missed calls.
                        {!vapidReady ? ' Preparing service…' : ''}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    {deviceState !== 'unsupported' && deviceState !== 'blocked' ? (
                      <button
                        type="button"
                        disabled={pushBusy || !vapidReady}
                        onClick={() => void handleEnableDevice()}
                        className="h-7 px-3 rounded-full yaadse-btn-dark text-[11px] font-medium whitespace-nowrap cursor-pointer disabled:opacity-55"
                      >
                        {deviceState === 'allowed' ? 'Sync' : 'Enable'}
                      </button>
                    ) : null}

                    {deviceState === 'allowed' ? (
                      <>
                        <button
                          type="button"
                          disabled={pushBusy}
                          onClick={() => void handleSendTestPush()}
                          className="h-7 px-2.5 rounded-full yaadse-btn-soft text-[11px] font-medium whitespace-nowrap cursor-pointer disabled:opacity-55"
                        >
                          Test
                        </button>
                        <button
                          type="button"
                          disabled={pushBusy}
                          onClick={() => void handleDisableDevice()}
                          className="h-7 px-2.5 rounded-full yaadse-btn-soft text-[11px] font-medium whitespace-nowrap cursor-pointer disabled:opacity-55"
                        >
                          Turn off
                        </button>
                      </>
                    ) : null}
                  </div>
                </div>

                <AnimatePresence mode="wait">
                  {pushMessage ? (
                    <motion.p
                      key={pushMessage.text}
                      role="status"
                      initial={{ opacity: 0, y: -3 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -3 }}
                      transition={{ duration: 0.16, ease: YAADSE_EASE }}
                      className={`text-[11px] font-medium leading-snug ${pushMessage.ok ? 'text-[#1E5C99]' : 'text-[#B93A18]'}`}
                    >
                      {pushMessage.text}
                    </motion.p>
                  ) : null}
                </AnimatePresence>

                <div className="pt-1.5 border-t border-[#141413]/7 flex items-center justify-between gap-2">
                  <button
                    id="device-haptics-toggle"
                    type="button"
                    role="switch"
                    aria-checked={hapticsOn}
                    data-haptic="off"
                    onClick={() => {
                      const next = !hapticsOn;
                      setHapticsOn(next);
                      setHapticsEnabled(next);
                      if (next) haptic.toggle(true);
                    }}
                    className="inline-flex items-center gap-2 text-[11.5px] text-[#5E5B54] hover:text-[#141413] transition-colors cursor-pointer"
                  >
                    <span
                      aria-hidden="true"
                      className={`relative w-7 h-4 rounded-full transition-colors duration-200 shrink-0 flex items-center px-[2px] ${
                        hapticsOn ? 'bg-[#141413]' : 'bg-[#D0CAC0]'
                      }`}
                    >
                      <motion.span
                        animate={{ x: hapticsOn ? 12 : 0 }}
                        transition={SPRING_SNAPPY}
                        className="w-3 h-3 rounded-full bg-[#FAF6EE]"
                      />
                    </span>
                    <span>Touch haptics</span>
                  </button>
                </div>
              </div>
            </section>
          </ScrollReveal>

          <DashboardModal
            open={formOpen}
            title={editingId ? 'Edit family member' : 'Add family member'}
            subtitle="Choose who should get alerted about problems or unanswered calls."
            closeLabel="Close member popup"
            onClose={closeForm}
            maxWidthClass="sm:max-w-lg"
          >
            <form onSubmit={(e) => void handleSubmitMember(e)} noValidate className="flex flex-col gap-3">
              <AnimatePresence initial={false}>
                {formError ? (
                  <motion.p
                    key={formError}
                    role="alert"
                    initial={{ opacity: 0, y: -4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.16, ease: YAADSE_EASE }}
                    className="rounded-lg bg-[#FF7850]/20 border border-[#FF7850]/80 text-[#141413] px-3 py-2 text-[12.5px] font-medium"
                  >
                    {formError}
                  </motion.p>
                ) : null}
              </AnimatePresence>

              <div className="flex flex-col gap-1">
                <label htmlFor="member-name" className="text-[12px] font-medium text-[#141413]">Name</label>
                <input
                  id="member-name"
                  type="text"
                  autoFocus
                  value={memberForm.full_name}
                  onChange={(e) => setMemberForm((p) => ({ ...p, full_name: e.target.value }))}
                  placeholder="Meera Nair"
                  className="yaadse-input h-9 px-3 rounded-lg bg-[#FFFFFF] border border-[#141413]/12 text-[13px] text-[#141413]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex flex-col gap-1">
                  <label htmlFor="member-relation" className="text-[12px] font-medium text-[#141413]">Relation</label>
                  <input
                    id="member-relation"
                    list="relation-options"
                    type="text"
                    value={memberForm.relation}
                    onChange={(e) => setMemberForm((p) => ({ ...p, relation: e.target.value }))}
                    placeholder="Daughter"
                    className="yaadse-input h-9 px-3 rounded-lg bg-[#FFFFFF] border border-[#141413]/12 text-[13px] text-[#141413]"
                  />
                  <datalist id="relation-options">
                    {RELATION_SUGGESTIONS.map((rel) => (
                      <option key={rel} value={rel} />
                    ))}
                  </datalist>
                </div>
                <div className="flex flex-col gap-1">
                  <label htmlFor="member-phone" className="text-[12px] font-medium text-[#141413]">Phone (+91)</label>
                  <input
                    id="member-phone"
                    type="tel"
                    value={memberForm.phone_raw}
                    onChange={(e) => setMemberForm((p) => ({ ...p, phone_raw: e.target.value }))}
                    placeholder="+91 98450 67123"
                    className="yaadse-input h-9 px-3 rounded-lg bg-[#FFFFFF] border border-[#141413]/12 text-[13px] text-[#141413] tabular-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-0.5">
                <AlertToggle
                  id="form-problem-alerts"
                  label="Problem alerts"
                  checked={memberForm.problem_alerts_enabled}
                  onChange={() =>
                    setMemberForm((p) => ({ ...p, problem_alerts_enabled: !p.problem_alerts_enabled }))
                  }
                />
                <AlertToggle
                  id="form-no-answer-alerts"
                  label="No-answer alerts"
                  checked={memberForm.no_answer_alerts_enabled}
                  onChange={() =>
                    setMemberForm((p) => ({ ...p, no_answer_alerts_enabled: !p.no_answer_alerts_enabled }))
                  }
                />
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#141413]/8">
                <motion.button whileTap={{ scale: 0.96 }} type="submit" className="h-9 px-4 rounded-full yaadse-btn-dark text-[12.5px] font-medium cursor-pointer">
                  {editingId ? 'Save changes' : 'Add family member'}
                </motion.button>
                <motion.button whileTap={{ scale: 0.96 }} type="button" onClick={closeForm} className="h-9 px-4 rounded-full yaadse-btn-soft text-[12.5px] font-medium cursor-pointer">
                  Cancel
                </motion.button>
              </div>
            </form>
          </DashboardModal>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div role="group" aria-label="Filter family members" className="flex flex-wrap items-center gap-1.5">
              {FILTER_OPTIONS.map((opt) => {
                const active = filter === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setFilter(opt.id)}
                    aria-pressed={active}
                    className={`relative h-8 px-3 rounded-full text-[12px] font-medium cursor-pointer transition-colors duration-150 ${
                      active
                        ? 'text-[#F3F1EB]'
                        : 'text-[#141413] bg-[#FFFFFF]/80 border border-[#141413]/12 hover:bg-[#FFFFFF]'
                    }`}
                  >
                    {active ? (
                      <motion.span
                        layoutId="family-filter-pill"
                        transition={SPRING_SNAPPY}
                        className="absolute inset-0 rounded-full bg-[#141413]"
                        aria-hidden="true"
                      />
                    ) : null}
                    <span className="relative z-10">{opt.label}</span>
                  </button>
                );
              })}
            </div>
            <span className="text-[12px] text-[#5E5B54] tabular-nums">{filteredMembers.length} shown</span>
          </div>

          <AnimatePresence initial={false}>
            {errorMsg ? (
              <motion.p
                key={errorMsg}
                role="alert"
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.18, ease: YAADSE_EASE }}
                className="rounded-xl bg-[#FF7850]/18 border border-[#FF7850]/65 px-4 py-3 text-[12.5px] text-[#141413]"
              >
                {errorMsg}
              </motion.p>
            ) : null}
          </AnimatePresence>

          {loading ? (
            <p className="text-[13px] text-[#5E5B54]">Loading family members…</p>
          ) : members.length === 0 ? (
            <section className="rounded-2xl yaadse-card p-6 sm:p-8 text-center">
              <FilledIcon name="family" size={24} className="mx-auto text-[#141413] mb-2.5" />
              <h2 className="text-[17px] font-medium text-[#141413]">Add the first family member</h2>
              <p className="mt-1.5 text-[13px] text-[#5E5B54] max-w-sm mx-auto">
                Add relatives or caregivers who should get alerted about problems or unanswered calls.
              </p>
            </section>
          ) : (
            <ul className="flex flex-col gap-3">
              <AnimatePresence initial={false}>
                {filteredMembers.map((member) => {
                  const isConfirming = confirmRemoveId === member.id;
                  return (
                    <motion.li
                      key={member.id}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.97, y: -4 }}
                      transition={{ duration: 0.18, ease: YAADSE_EASE }}
                    >
                      <div className="rounded-2xl yaadse-card yaadse-card-hover p-3.5 sm:p-4 flex flex-col gap-3">
                        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2.5">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-x-2">
                              <p className="text-[14px] font-medium text-[#141413]">{member.full_name}</p>
                              <span className="text-[12px] text-[#5E5B54]">· {member.relation}</span>
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-x-3 text-[12px] text-[#5E5B54] tabular-nums">
                              <span>{member.phone_raw}</span>
                              <NotificationStatusText status={member.notification_status} />
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <motion.button
                              type="button"
                              whileTap={{ scale: 0.96 }}
                              onClick={() => openEditForm(member)}
                              className="h-8 px-3 rounded-full yaadse-btn-soft text-[12px] font-medium cursor-pointer"
                            >
                              Edit
                            </motion.button>
                            <motion.button
                              type="button"
                              whileTap={{ scale: 0.96 }}
                              onClick={() => setConfirmRemoveId(isConfirming ? null : member.id)}
                              className="h-8 px-3 rounded-full yaadse-btn-soft hover:!bg-[#FF7850]/18 text-[12px] font-medium cursor-pointer"
                            >
                              Remove
                            </motion.button>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <AlertToggle
                            id={`problem-toggle-${member.id}`}
                            label="Problem alerts"
                            checked={member.problem_alerts_enabled}
                            onChange={() => void toggleMemberAlert(member, 'problem_alerts_enabled')}
                          />
                          <AlertToggle
                            id={`no-answer-toggle-${member.id}`}
                            label="No-answer alerts"
                            checked={member.no_answer_alerts_enabled}
                            onChange={() => void toggleMemberAlert(member, 'no_answer_alerts_enabled')}
                          />
                        </div>

                        <AnimatePresence initial={false}>
                          {isConfirming ? (
                            <motion.div
                              key="confirm-remove"
                              initial={{ opacity: 0, y: -4, scale: 0.985 }}
                              animate={{ opacity: 1, y: 0, scale: 1 }}
                              exit={{ opacity: 0, y: -4, scale: 0.985 }}
                              transition={{ duration: 0.16, ease: YAADSE_EASE }}
                              className="rounded-xl bg-[#FF7850]/16 border border-[#FF7850]/75 px-3 py-2.5 flex items-center justify-between gap-2"
                            >
                              <p className="text-[12.5px] font-medium text-[#141413]">
                                Remove {member.full_name} from alerts?
                              </p>
                              <div className="flex items-center gap-1.5">
                                <motion.button
                                  type="button"
                                  whileTap={{ scale: 0.96 }}
                                  onClick={() => setConfirmRemoveId(null)}
                                  className="h-8 px-3 rounded-full yaadse-btn-soft text-[12px] font-medium cursor-pointer"
                                >
                                  Keep
                                </motion.button>
                                <motion.button
                                  type="button"
                                  whileTap={{ scale: 0.96 }}
                                  onClick={() => void handleConfirmRemove(member.id)}
                                  className="h-8 px-3 rounded-full yaadse-btn-dark text-[12px] font-medium cursor-pointer"
                                >
                                  Remove
                                </motion.button>
                              </div>
                            </motion.div>
                          ) : null}
                        </AnimatePresence>
                      </div>
                    </motion.li>
                  );
                })}
              </AnimatePresence>
            </ul>
          )}
      </main>
    </div>
  );
}
