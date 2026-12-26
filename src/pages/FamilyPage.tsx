import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { HugeiconsIcon } from '@hugeicons/react';
import { ArrowLeft01Icon, PlusSignIcon, Cancel01Icon } from '@hugeicons/core-free-icons';
import {
  RELATION_SUGGESTIONS,
  type DeviceNotificationState,
  type FamilyFilter,
  type FamilyMemberRow,
  type MemberNotificationStatus,
} from '@/data/family';
import { validateIndiaPhone } from '@/data/schedule';
import { DashboardNav } from '@/components/dashboard/DashboardNav';
import { FilledIcon } from '@/components/dashboard/FilledIcon';
import { ScrollReveal } from '@/components/Reveal';
import {
  deleteFamilyMember,
  fetchFamilyMembers,
  fetchPrimaryElder,
  fetchServerStatus,
  formatPhoneDisplay,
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
      className="h-9 w-full px-3 rounded-lg yaadse-well flex items-center justify-between gap-2.5 hover:bg-[#E8E4DA] cursor-pointer"
    >
      <span className="text-[12.5px] text-[#141413] text-left">{label}</span>
      <span
        aria-hidden="true"
        className={`relative w-8 h-[18px] rounded-full transition-colors shrink-0 ${
          checked ? 'bg-[#141413]' : 'bg-[#D0CAC0]'
        }`}
      >
        <span
          className={`absolute top-[2px] left-[2px] w-3.5 h-3.5 rounded-full bg-[#FAF6EE] transition-transform ${
            checked ? 'translate-x-[14px]' : 'translate-x-0'
          }`}
        />
      </span>
    </button>
  );
}

export function FamilyPage() {
  const [elder, setElder] = useState<ElderRecord | null>(null);
  const [members, setMembers] = useState<FamilyMemberRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [hapticsOn, setHapticsOn] = useState<boolean>(() => isHapticsEnabled());
  const [errorMsg, setErrorMsg] = useState('');
  const [filter, setFilter] = useState<FamilyFilter>('all');

  const [deviceState, setDeviceState] = useState<DeviceNotificationState>(() => getDevicePushState());
  const [vapidPublicKey, setVapidPublicKey] = useState<string | null>(null);
  const [pushBusy, setPushBusy] = useState(false);
  const [pushMessage, setPushMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [memberForm, setMemberForm] = useState<MemberFormState>(EMPTY_MEMBER_FORM);
  const [formError, setFormError] = useState('');
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);

  const loadFamily = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const [primary, rows, status] = await Promise.all([
        fetchPrimaryElder(),
        fetchFamilyMembers(),
        fetchServerStatus(),
      ]);
      setElder(primary);
      setVapidPublicKey(status?.vapidConfigured ? status.vapidPublicKey : null);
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
  }, []);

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

  const closeForm = () => {
    setFormOpen(false);
    setEditingId(null);
    setFormError('');
  };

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
    <div className="dashboard-theme min-h-screen flex flex-col lg:flex-row">
      <DashboardNav activeSection="family" />

      <div className="flex-1 min-w-0 flex flex-col relative overflow-x-clip">
        <header className="sticky top-0 z-30 bg-[#F3F1EB]/88 backdrop-blur-md border-b border-[#141413]/7">
          <div className="max-w-4xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 min-w-0">
              <Link
                to="/dashboard"
                aria-label="Back to Today dashboard"
                className="lg:hidden w-9 h-9 -ml-2 rounded-full inline-flex items-center justify-center text-[#141413] hover:bg-[#E6E3DA] shrink-0"
              >
                <HugeiconsIcon icon={ArrowLeft01Icon} size={17} strokeWidth={2} aria-hidden="true" />
              </Link>
              <div className="min-w-0">
                <h1 className="text-[16px] sm:text-[17px] leading-tight text-[#141413] font-medium truncate">
                  Family
                </h1>
                <p className="text-[11.5px] text-[#5E5B54] leading-tight truncate">
                  Alert contacts &amp; Web Push notifications
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={openAddForm}
              className="h-9 px-3.5 rounded-full yaadse-btn-dark text-[12px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <HugeiconsIcon icon={PlusSignIcon} size={13} strokeWidth={2.2} aria-hidden="true" />
              <span>Add member</span>
            </button>
          </div>
        </header>

        <main
          id="family-main"
          className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 pt-4 pb-24 lg:pt-5 lg:pb-10 flex flex-col gap-3.5"
        >
          {/* Real Web Push subscription card */}
          <ScrollReveal y={14}>
            <section className="ref-frame-gradient rounded-2xl p-[5px]">
              <div className="rounded-[12px] yaadse-card p-4 flex flex-col gap-3">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
                  <div className="flex items-start gap-2.5 min-w-0">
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
                      size={18}
                      className={`mt-0.5 ${
                        deviceState === 'allowed'
                          ? 'text-[#1E5C99]'
                          : deviceState === 'blocked'
                            ? 'text-[#B93A18]'
                            : 'text-[#917F08]'
                      }`}
                    />
                    <div className="min-w-0">
                      <h2 className="text-[15px] font-medium text-[#141413]">
                        Web Push alerts on this device
                      </h2>
                      <p className="text-[12px] text-[#5E5B54] mt-0.5 leading-relaxed">
                        Receive real browser alerts for urgent phrases, reported problems, and unanswered calls.
                        {!vapidReady ? ' Add VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY in server/.env to enable subscriptions.' : ''}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {deviceState !== 'unsupported' && deviceState !== 'blocked' ? (
                      <button
                        type="button"
                        disabled={pushBusy || !vapidReady}
                        onClick={() => void handleEnableDevice()}
                        className="h-9 px-4 rounded-full yaadse-btn-dark text-[12px] font-medium whitespace-nowrap cursor-pointer disabled:opacity-55"
                      >
                        {deviceState === 'allowed' ? 'Sync subscription' : 'Enable on this device'}
                      </button>
                    ) : null}

                    {deviceState === 'allowed' ? (
                      <>
                        <button
                          type="button"
                          disabled={pushBusy}
                          onClick={() => void handleSendTestPush()}
                          className="h-9 px-3.5 rounded-full yaadse-btn-soft text-[12px] font-medium whitespace-nowrap cursor-pointer disabled:opacity-55"
                        >
                          Send test alert
                        </button>
                        <button
                          type="button"
                          disabled={pushBusy}
                          onClick={() => void handleDisableDevice()}
                          className="h-9 px-3 rounded-full yaadse-btn-soft text-[12px] font-medium whitespace-nowrap cursor-pointer disabled:opacity-55"
                        >
                          Turn off
                        </button>
                      </>
                    ) : null}
                  </div>
                </div>

                {pushMessage ? (
                  <p
                    role="status"
                    className={`text-[12px] font-medium ${pushMessage.ok ? 'text-[#1E5C99]' : 'text-[#B93A18]'}`}
                  >
                    {pushMessage.text}
                  </p>
                ) : null}

                <div className="pt-3 border-t border-[#141413]/8 max-w-xs">
                  <AlertToggle
                    id="device-haptics-toggle"
                    label="Touch haptics on this device"
                    checked={hapticsOn}
                    onChange={() => {
                      const next = !hapticsOn;
                      setHapticsOn(next);
                      setHapticsEnabled(next);
                      if (next) haptic.toggle(true);
                    }}
                  />
                </div>
              </div>
            </section>
          </ScrollReveal>

          {formOpen ? (
            <section className="rounded-2xl yaadse-card-sand p-4 sm:p-5">
              <div className="flex items-center justify-between gap-2 mb-3">
                <h2 className="text-[15px] font-medium text-[#141413]">
                  {editingId ? 'Edit family member' : 'Add family member'}
                </h2>
                <button
                  type="button"
                  onClick={closeForm}
                  aria-label="Close member form"
                  className="w-8 h-8 -mr-1 rounded-full inline-flex items-center justify-center hover:bg-[#FFFFFF]/70 cursor-pointer"
                >
                  <HugeiconsIcon icon={Cancel01Icon} size={15} strokeWidth={2} aria-hidden="true" />
                </button>
              </div>

              <form onSubmit={(e) => void handleSubmitMember(e)} noValidate className="flex flex-col gap-3">
                {formError ? (
                  <p role="alert" className="rounded-lg bg-[#FF7850]/20 border border-[#FF7850]/80 text-[#141413] px-3 py-2 text-[12.5px] font-medium">
                    {formError}
                  </p>
                ) : null}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="flex flex-col gap-1">
                    <label htmlFor="member-name" className="text-[12px] font-medium text-[#141413]">Name</label>
                    <input
                      id="member-name"
                      type="text"
                      value={memberForm.full_name}
                      onChange={(e) => setMemberForm((p) => ({ ...p, full_name: e.target.value }))}
                      placeholder="Meera Nair"
                      className="h-9 px-3 rounded-lg bg-[#FFFFFF] border border-[#141413]/12 text-[13px] text-[#141413]"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label htmlFor="member-relation" className="text-[12px] font-medium text-[#141413]">Relation</label>
                    <input
                      id="member-relation"
                      list="relation-options"
                      type="text"
                      value={memberForm.relation}
                      onChange={(e) => setMemberForm((p) => ({ ...p, relation: e.target.value }))}
                      placeholder="Daughter"
                      className="h-9 px-3 rounded-lg bg-[#FFFFFF] border border-[#141413]/12 text-[13px] text-[#141413]"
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
                      className="h-9 px-3 rounded-lg bg-[#FFFFFF] border border-[#141413]/12 text-[13px] text-[#141413] tabular-nums"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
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

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button type="submit" className="h-9 px-4 rounded-full yaadse-btn-dark text-[12.5px] font-medium cursor-pointer">
                    {editingId ? 'Save changes' : 'Add family member'}
                  </button>
                  <button type="button" onClick={closeForm} className="h-9 px-4 rounded-full yaadse-btn-soft text-[12.5px] font-medium cursor-pointer">
                    Cancel
                  </button>
                </div>
              </form>
            </section>
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div role="group" aria-label="Filter family members" className="flex flex-wrap items-center gap-1.5">
              {FILTER_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setFilter(opt.id)}
                  aria-pressed={filter === opt.id}
                  className={`h-8 px-3 rounded-full text-[12px] font-medium cursor-pointer ${
                    filter === opt.id ? 'yaadse-btn-dark' : 'yaadse-btn-soft'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <span className="text-[12px] text-[#5E5B54] tabular-nums">{filteredMembers.length} shown</span>
          </div>

          {errorMsg ? (
            <p role="alert" className="rounded-xl bg-[#FF7850]/18 border border-[#FF7850]/65 px-4 py-3 text-[12.5px] text-[#141413]">
              {errorMsg}
            </p>
          ) : null}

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
              {filteredMembers.map((member) => {
                const isConfirming = confirmRemoveId === member.id;
                return (
                  <li key={member.id}>
                    <div className="rounded-2xl yaadse-card p-4 flex flex-col gap-3">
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
                          <button
                            type="button"
                            onClick={() => openEditForm(member)}
                            className="h-8 px-3 rounded-full yaadse-btn-soft text-[12px] font-medium cursor-pointer"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmRemoveId(isConfirming ? null : member.id)}
                            className="h-8 px-3 rounded-full yaadse-btn-soft hover:!bg-[#FF7850]/18 text-[12px] font-medium cursor-pointer"
                          >
                            Remove
                          </button>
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

                      {isConfirming ? (
                        <div className="rounded-xl bg-[#FF7850]/16 border border-[#FF7850]/75 px-3 py-2.5 flex items-center justify-between gap-2">
                          <p className="text-[12.5px] font-medium text-[#141413]">
                            Remove {member.full_name} from alerts?
                          </p>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setConfirmRemoveId(null)}
                              className="h-8 px-3 rounded-full yaadse-btn-soft text-[12px] font-medium cursor-pointer"
                            >
                              Keep
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleConfirmRemove(member.id)}
                              className="h-8 px-3 rounded-full yaadse-btn-dark text-[12px] font-medium cursor-pointer"
                            >
                              Remove
                            </button>
                          </div>
                        </div>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </main>
      </div>
    </div>
  );
}
