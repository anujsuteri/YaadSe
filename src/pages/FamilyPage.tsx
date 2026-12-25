import { useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { HugeiconsIcon } from '@hugeicons/react';
import {
  ArrowLeft01Icon,
  PlusSignIcon,
  RefreshIcon,
  Cancel01Icon,
} from '@hugeicons/core-free-icons';
import {
  INITIAL_FAMILY_MEMBERS,
  RELATION_SUGGESTIONS,
  type DeviceNotificationState,
  type FamilyFilter,
  type FamilyMemberRow,
  type FamilyViewMode,
  type MemberNotificationStatus,
} from '@/data/family';
import { validateIndiaPhone } from '@/data/schedule';
import { DashboardNav } from '@/components/dashboard/DashboardNav';
import { FilledIcon } from '@/components/dashboard/FilledIcon';
import { ScrollReveal } from '@/components/Reveal';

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

const VIEW_MODES: { id: FamilyViewMode; label: string }[] = [
  { id: 'default', label: 'Default' },
  { id: 'loading', label: 'Loading' },
  { id: 'empty', label: 'Empty' },
  { id: 'no_results', label: 'No results' },
  { id: 'error', label: 'Error' },
];

const DEVICE_STATES: { id: DeviceNotificationState; label: string }[] = [
  { id: 'default', label: 'Not enabled' },
  { id: 'allowed', label: 'Allowed' },
  { id: 'blocked', label: 'Blocked' },
  { id: 'unsupported', label: 'Unsupported' },
];

function NotificationStatusText({ status }: { status: MemberNotificationStatus }) {
  if (status === 'enabled') {
    return (
      <span className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[#1E5C99] whitespace-nowrap">
        <FilledIcon name="bell" size={11} className="text-[#1E5C99]" />
        <span>Notifications on</span>
      </span>
    );
  }
  if (status === 'blocked') {
    return (
      <span className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[#B93A18] whitespace-nowrap">
        <FilledIcon name="bellOff" size={11} className="text-[#B93A18]" />
        <span>Blocked</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[#5E5B54] whitespace-nowrap">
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
      onClick={onChange}
      className="h-9 w-full px-3 rounded-lg yaadse-well flex items-center justify-between gap-2.5 hover:bg-[#E8E4DA] transition-colors cursor-pointer"
    >
      <span className="text-[12.5px] text-[#141413] text-left">{label}</span>
      <span
        aria-hidden="true"
        className={`relative w-8 h-[18px] rounded-full transition-colors shrink-0 shadow-[inset_0_1px_2px_rgba(20,20,19,0.2)] ${
          checked ? 'bg-[#141413]' : 'bg-[#D0CAC0]'
        }`}
      >
        <span
          className={`absolute top-[2px] left-[2px] w-3.5 h-3.5 rounded-full bg-[#FAF6EE] shadow-xs transition-transform ${
            checked ? 'translate-x-[14px]' : 'translate-x-0'
          }`}
        />
      </span>
    </button>
  );
}

export function FamilyPage() {
  const [members, setMembers] = useState<FamilyMemberRow[]>(INITIAL_FAMILY_MEMBERS);
  const [viewMode, setViewMode] = useState<FamilyViewMode>('default');
  const [filter, setFilter] = useState<FamilyFilter>('all');
  const [deviceState, setDeviceState] = useState<DeviceNotificationState>('default');

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [memberForm, setMemberForm] = useState<MemberFormState>(EMPTY_MEMBER_FORM);
  const [formError, setFormError] = useState<string>('');

  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);

  const sourceMembers = viewMode === 'empty' ? [] : members;

  const filteredMembers = useMemo(() => {
    if (viewMode === 'no_results') return [];
    if (filter === 'problem_alerts') {
      return sourceMembers.filter((m) => m.problem_alerts_enabled);
    }
    if (filter === 'no_answer_alerts') {
      return sourceMembers.filter((m) => m.no_answer_alerts_enabled);
    }
    return sourceMembers;
  }, [sourceMembers, filter, viewMode]);

  const showNoResults =
    viewMode === 'no_results' ||
    (viewMode === 'default' && sourceMembers.length > 0 && filteredMembers.length === 0);

  const openAddForm = () => {
    setEditingId(null);
    setMemberForm(EMPTY_MEMBER_FORM);
    setFormError('');
    setFormOpen(true);
    setConfirmRemoveId(null);
    if (viewMode === 'empty') setViewMode('default');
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

  const handleSubmitMember = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmedName = memberForm.full_name.trim();
    const trimmedRelation = memberForm.relation.trim();
    if (!trimmedName) {
      setFormError('Please enter the family member’s name.');
      return;
    }
    if (!trimmedRelation) {
      setFormError('Please enter their relation (for example, Son or Daughter).');
      return;
    }
    const normalizedPhone = validateIndiaPhone(memberForm.phone_raw);
    if (!normalizedPhone) {
      setFormError('Enter a valid +91 10-digit Indian phone number.');
      return;
    }

    if (editingId) {
      setMembers((prev) =>
        prev.map((m) =>
          m.id === editingId
            ? {
                ...m,
                full_name: trimmedName,
                relation: trimmedRelation,
                phone_raw: normalizedPhone,
                problem_alerts_enabled: memberForm.problem_alerts_enabled,
                no_answer_alerts_enabled: memberForm.no_answer_alerts_enabled,
              }
            : m
        )
      );
    } else {
      setMembers((prev) => [
        ...prev,
        {
          id: `fam_${Date.now()}`,
          elder_id: 'elder_001',
          full_name: trimmedName,
          relation: trimmedRelation,
          phone_raw: normalizedPhone,
          notification_status: 'pending',
          problem_alerts_enabled: memberForm.problem_alerts_enabled,
          no_answer_alerts_enabled: memberForm.no_answer_alerts_enabled,
        },
      ]);
    }

    closeForm();
    setViewMode('default');
  };

  const handleConfirmRemove = (id: string) => {
    setMembers((prev) => prev.filter((m) => m.id !== id));
    setConfirmRemoveId(null);
    if (editingId === id) closeForm();
  };

  const toggleMemberAlert = (
    id: string,
    field: 'problem_alerts_enabled' | 'no_answer_alerts_enabled'
  ) => {
    setMembers((prev) =>
      prev.map((m) => (m.id === id ? { ...m, [field]: !m[field] } : m))
    );
  };

  const handleEnableDevice = () => {
    setDeviceState('allowed');
  };

  const handleRetry = () => {
    setViewMode('loading');
    window.setTimeout(() => setViewMode('default'), 450);
  };

  return (
    <div className="dashboard-theme min-h-screen flex flex-col lg:flex-row">
      <a
        href="#family-main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-3.5 focus:py-2 focus:rounded-full focus:bg-[#141413] focus:text-[#F3F1EB] focus:text-[12.5px]"
      >
        Skip to family content
      </a>

      <DashboardNav activeSection="family" />

      <div className="flex-1 min-w-0 flex flex-col relative overflow-x-clip">
        <div
          aria-hidden="true"
          className="hidden lg:block absolute top-16 right-0 w-40 h-20 ruled-lines-subtle pointer-events-none"
        />

        <header className="sticky top-0 z-30 bg-[#F3F1EB]/88 backdrop-blur-md border-b border-[#141413]/7">
          <div className="max-w-4xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 min-w-0">
              <Link
                to="/dashboard"
                aria-label="Back to Today dashboard"
                className="lg:hidden w-9 h-9 -ml-2 rounded-full inline-flex items-center justify-center text-[#141413] hover:bg-[#E6E3DA] transition-colors shrink-0"
              >
                <HugeiconsIcon icon={ArrowLeft01Icon} size={17} strokeWidth={2} aria-hidden="true" />
              </Link>
              <div className="min-w-0">
                <h1 className="text-[16px] sm:text-[17px] leading-tight text-[#141413] font-medium truncate">
                  Family
                </h1>
                <p className="text-[11.5px] text-[#5E5B54] leading-tight truncate">
                  Manage who gets alerts
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={openAddForm}
              className="h-9 px-3.5 rounded-full yaadse-btn-dark text-[12px] font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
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
          {/* Enable notifications on this device card (UI only) */}
          <ScrollReveal y={14}>
          <section
            aria-labelledby="device-notif-heading"
            className="ref-frame-gradient rounded-2xl p-[5px]"
          >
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
                          : deviceState === 'unsupported'
                            ? 'text-[#5E5B54]'
                            : 'text-[#917F08]'
                    }`}
                  />
                  <div className="min-w-0">
                    <h2
                      id="device-notif-heading"
                      className="text-[15px] font-medium text-[#141413] leading-snug"
                    >
                      Enable notifications on this device
                    </h2>
                    <p className="text-[12px] text-[#5E5B54] mt-0.5 leading-relaxed">
                      {deviceState === 'allowed'
                        ? 'Notifications are allowed on this device (UI preview only).'
                        : deviceState === 'blocked'
                          ? 'Notifications are blocked in browser settings. Allow them in your site settings to receive alerts.'
                          : deviceState === 'unsupported'
                            ? 'This browser does not support push notifications. Try a recent mobile or desktop browser.'
                            : 'UI preview only — each family member enables alerts on their own phone or laptop.'}
                    </p>
                  </div>
                </div>

                {deviceState === 'default' ? (
                  <button
                    type="button"
                    onClick={handleEnableDevice}
                    className="h-9 px-4 rounded-full yaadse-btn-dark text-[12px] font-medium whitespace-nowrap shrink-0 self-start sm:self-center cursor-pointer"
                  >
                    Enable on this device
                  </button>
                ) : deviceState === 'allowed' ? (
                  <span className="inline-flex items-center gap-1 text-[12px] font-medium text-[#1E5C99] self-start sm:self-center whitespace-nowrap">
                    <FilledIcon name="checkCircle" size={13} className="text-[#1E5C99]" />
                    <span>Allowed</span>
                  </span>
                ) : deviceState === 'blocked' ? (
                  <span className="inline-flex items-center gap-1 text-[12px] font-medium text-[#B93A18] self-start sm:self-center whitespace-nowrap">
                    <FilledIcon name="bellOff" size={13} className="text-[#B93A18]" />
                    <span>Blocked</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[12px] font-medium text-[#5E5B54] self-start sm:self-center whitespace-nowrap">
                    <FilledIcon name="alert" size={13} className="text-[#5E5B54]" />
                    <span>Unsupported</span>
                  </span>
                )}
              </div>

              <div className="pt-2.5 border-t border-[#141413]/7 flex flex-wrap items-center gap-1.5">
                <span className="text-[11.5px] text-[#5E5B54] mr-1">
                  Preview state:
                </span>
                {DEVICE_STATES.map((st) => {
                  const active = deviceState === st.id;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setDeviceState(st.id)}
                      aria-pressed={active}
                      className={`h-7 px-2.5 rounded-full text-[11px] font-medium transition-all cursor-pointer whitespace-nowrap ${
                        active ? 'yaadse-btn-dark' : 'yaadse-btn-soft'
                      }`}
                    >
                      {st.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>
          </ScrollReveal>

          {/* Inline Add / Edit Family Member Form */}
          {formOpen ? (
            <section
              aria-labelledby="family-form-heading"
              className="rounded-2xl yaadse-card-sand p-4 sm:p-5"
            >
              <div className="flex items-center justify-between gap-2 mb-3">
                <h2
                  id="family-form-heading"
                  className="text-[15px] font-medium text-[#141413]"
                >
                  {editingId ? 'Edit family member' : 'Add family member'}
                </h2>
                <button
                  type="button"
                  onClick={closeForm}
                  aria-label="Close member form"
                  className="w-8 h-8 -mr-1 rounded-full inline-flex items-center justify-center text-[#141413] hover:bg-[#FFFFFF]/70 transition-colors cursor-pointer"
                >
                  <HugeiconsIcon icon={Cancel01Icon} size={15} strokeWidth={2} aria-hidden="true" />
                </button>
              </div>

              <form onSubmit={handleSubmitMember} noValidate className="flex flex-col gap-3">
                {formError ? (
                  <p
                    role="alert"
                    className="rounded-lg bg-[#FF7850]/20 border border-[#FF7850]/80 text-[#141413] px-3 py-2 text-[12.5px] font-medium flex items-center gap-2"
                  >
                    <FilledIcon name="alert" size={14} className="text-[#B93A18]" />
                    <span>{formError}</span>
                  </p>
                ) : null}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="flex flex-col gap-1">
                    <label
                      htmlFor="member-name"
                      className="text-[12px] font-medium text-[#141413] inline-flex items-center gap-1.5"
                    >
                      <FilledIcon name="user" size={12} className="text-[#5E5B54]" />
                      <span>Name</span>
                    </label>
                    <input
                      id="member-name"
                      type="text"
                      value={memberForm.full_name}
                      onChange={(e) => {
                        setMemberForm((prev) => ({ ...prev, full_name: e.target.value }));
                        if (formError) setFormError('');
                      }}
                      placeholder="Meera Nair"
                      className="h-9 px-3 rounded-lg bg-[#FFFFFF] border border-[#141413]/12 text-[13px] text-[#141413] placeholder:text-[#5E5B54]/70"
                    />
                  </div>

                  <div className="flex flex-col gap-1">
                    <label htmlFor="member-relation" className="text-[12px] font-medium text-[#141413]">
                      Relation
                    </label>
                    <input
                      id="member-relation"
                      list="relation-options"
                      type="text"
                      value={memberForm.relation}
                      onChange={(e) => {
                        setMemberForm((prev) => ({ ...prev, relation: e.target.value }));
                        if (formError) setFormError('');
                      }}
                      placeholder="Daughter"
                      className="h-9 px-3 rounded-lg bg-[#FFFFFF] border border-[#141413]/12 text-[13px] text-[#141413] placeholder:text-[#5E5B54]/70"
                    />
                    <datalist id="relation-options">
                      {RELATION_SUGGESTIONS.map((rel) => (
                        <option key={rel} value={rel} />
                      ))}
                    </datalist>
                  </div>

                  <div className="flex flex-col gap-1">
                    <label
                      htmlFor="member-phone"
                      className="text-[12px] font-medium text-[#141413] inline-flex items-center gap-1.5"
                    >
                      <FilledIcon name="phone" size={12} className="text-[#5E5B54]" />
                      <span>Phone (+91)</span>
                    </label>
                    <input
                      id="member-phone"
                      type="tel"
                      value={memberForm.phone_raw}
                      onChange={(e) => {
                        setMemberForm((prev) => ({ ...prev, phone_raw: e.target.value }));
                        if (formError) setFormError('');
                      }}
                      placeholder="+91 98450 67123"
                      className="h-9 px-3 rounded-lg bg-[#FFFFFF] border border-[#141413]/12 text-[13px] text-[#141413] placeholder:text-[#5E5B54]/70 tabular-nums"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <AlertToggle
                    id="form-problem-alerts"
                    label="Problem alerts"
                    checked={memberForm.problem_alerts_enabled}
                    onChange={() =>
                      setMemberForm((prev) => ({
                        ...prev,
                        problem_alerts_enabled: !prev.problem_alerts_enabled,
                      }))
                    }
                  />
                  <AlertToggle
                    id="form-no-answer-alerts"
                    label="No-answer alerts"
                    checked={memberForm.no_answer_alerts_enabled}
                    onChange={() =>
                      setMemberForm((prev) => ({
                        ...prev,
                        no_answer_alerts_enabled: !prev.no_answer_alerts_enabled,
                      }))
                    }
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="submit"
                    className="h-9 px-4 rounded-full yaadse-btn-dark text-[12.5px] font-medium cursor-pointer"
                  >
                    {editingId ? 'Save changes' : 'Add family member'}
                  </button>
                  <button
                    type="button"
                    onClick={closeForm}
                    className="h-9 px-4 rounded-full yaadse-btn-soft text-[12.5px] font-medium cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            </section>
          ) : null}

          {/* Filters */}
          <ScrollReveal y={14} delay={0.04}>
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div
              role="group"
              aria-label="Filter family members"
              className="flex flex-wrap items-center gap-1.5"
            >
              {FILTER_OPTIONS.map((opt) => {
                const active = filter === opt.id && viewMode !== 'no_results';
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setFilter(opt.id);
                      if (viewMode === 'no_results') setViewMode('default');
                    }}
                    aria-pressed={active}
                    className={`h-8 px-3 rounded-full text-[12px] font-medium transition-all cursor-pointer whitespace-nowrap ${
                      active ? 'yaadse-btn-dark' : 'yaadse-btn-soft'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            {viewMode === 'default' ? (
              <span className="text-[12px] text-[#5E5B54] tabular-nums">
                {filteredMembers.length} shown
              </span>
            ) : null}
          </div>
          </ScrollReveal>

          {/* Loading skeleton */}
          {viewMode === 'loading' ? (
            <div
              aria-busy="true"
              aria-label="Loading family members"
              className="flex flex-col gap-3"
            >
              {[1, 2, 3].map((row) => (
                <div
                  key={row}
                  className="h-[108px] rounded-2xl yaadse-card p-4 flex flex-col gap-2.5"
                >
                  <div className="h-4 w-40 rounded-md bg-[#E8E5DC] dash-skeleton" />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div className="h-9 rounded-lg bg-[#E8E5DC]/75 dash-skeleton" />
                    <div className="h-9 rounded-lg bg-[#E8E5DC]/75 dash-skeleton" />
                  </div>
                </div>
              ))}
            </div>
          ) : null}

          {/* Error state */}
          {viewMode === 'error' ? (
            <section
              aria-labelledby="family-error-heading"
              className="rounded-2xl yaadse-card border-[#FF7850]/80 p-6 sm:p-8 text-center"
            >
              <FilledIcon name="alert" size={24} className="mx-auto text-[#B93A18] mb-2.5" />
              <h2 id="family-error-heading" className="text-[17px] font-medium text-[#141413]">
                Could not load family members
              </h2>
              <p className="mt-1.5 text-[13px] text-[#5E5B54] max-w-sm mx-auto">
                We had trouble loading alert settings right now. Please try again.
              </p>
              <div className="mt-4">
                <button
                  type="button"
                  onClick={handleRetry}
                  className="h-9 px-4 rounded-full yaadse-btn-dark text-[12.5px] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <HugeiconsIcon icon={RefreshIcon} size={13} strokeWidth={2} aria-hidden="true" />
                  <span>Try again</span>
                </button>
              </div>
            </section>
          ) : null}

          {/* Empty state */}
          {viewMode === 'empty' || (viewMode === 'default' && members.length === 0) ? (
            <section
              aria-labelledby="family-empty-heading"
              className="rounded-2xl yaadse-card p-6 sm:p-8 text-center"
            >
              <FilledIcon name="family" size={24} className="mx-auto text-[#141413] mb-2.5" />
              <h2 id="family-empty-heading" className="text-[17px] font-medium text-[#141413]">
                Add the first family member
              </h2>
              <p className="mt-1.5 text-[13px] text-[#5E5B54] max-w-sm mx-auto">
                Add relatives or caregivers who should receive problem and no-answer alerts.
              </p>
              <div className="mt-4">
                <button
                  type="button"
                  onClick={openAddForm}
                  className="h-9 px-4 rounded-full yaadse-btn-dark text-[12.5px] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <HugeiconsIcon icon={PlusSignIcon} size={13} strokeWidth={2.2} aria-hidden="true" />
                  <span>Add member</span>
                </button>
              </div>
            </section>
          ) : null}

          {/* No results state */}
          {showNoResults ? (
            <section
              aria-labelledby="family-no-results-heading"
              className="rounded-2xl yaadse-card p-6 sm:p-8 text-center"
            >
              <FilledIcon name="filter" size={22} className="mx-auto text-[#1E5C99] mb-2.5" />
              <h2 id="family-no-results-heading" className="text-[17px] font-medium text-[#141413]">
                No matching members
              </h2>
              <p className="mt-1.5 text-[13px] text-[#5E5B54] max-w-sm mx-auto">
                Nobody matches that alert filter yet. View everyone to update alert preferences.
              </p>
              <div className="mt-4">
                <button
                  type="button"
                  onClick={() => {
                    setFilter('all');
                    setViewMode('default');
                  }}
                  className="h-9 px-4 rounded-full yaadse-btn-dark text-[12.5px] font-medium inline-flex items-center justify-center cursor-pointer"
                >
                  Show all members
                </button>
              </div>
            </section>
          ) : null}

          {/* Member list */}
          {viewMode === 'default' && members.length > 0 && !showNoResults ? (
            <ul className="flex flex-col gap-3">
              {filteredMembers.map((member, idx) => {
                const isConfirming = confirmRemoveId === member.id;
                return (
                  <li key={member.id}>
                    <ScrollReveal y={14} delay={Math.min(idx * 0.04, 0.12)}>
                    <div className="rounded-2xl yaadse-card p-4 flex flex-col gap-3">
                    <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2.5">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <FilledIcon name="user" size={14} className="text-[#141413]" />
                          <p className="text-[14px] font-medium text-[#141413]">
                            {member.full_name}
                          </p>
                          <span className="text-[12px] text-[#5E5B54]">
                            · {member.relation}
                          </span>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-[#5E5B54] tabular-nums">
                          <span>{member.phone_raw}</span>
                          <NotificationStatusText status={member.notification_status} />
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditForm(member)}
                          aria-label={`Edit ${member.full_name}`}
                          className="h-8 px-3 rounded-full yaadse-btn-soft text-[12px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <FilledIcon name="edit" size={12} className="text-[#141413]" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmRemoveId(isConfirming ? null : member.id)
                          }
                          aria-label={`Remove ${member.full_name}`}
                          aria-expanded={isConfirming}
                          className="h-8 px-3 rounded-full yaadse-btn-soft hover:!bg-[#FF7850]/18 text-[12px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <FilledIcon name="delete" size={12} className="text-[#B93A18]" />
                          <span>Remove</span>
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <AlertToggle
                        id={`problem-toggle-${member.id}`}
                        label="Problem alerts"
                        checked={member.problem_alerts_enabled}
                        onChange={() =>
                          toggleMemberAlert(member.id, 'problem_alerts_enabled')
                        }
                      />
                      <AlertToggle
                        id={`no-answer-toggle-${member.id}`}
                        label="No-answer alerts"
                        checked={member.no_answer_alerts_enabled}
                        onChange={() =>
                          toggleMemberAlert(member.id, 'no_answer_alerts_enabled')
                        }
                      />
                    </div>

                    {isConfirming ? (
                      <div
                        role="region"
                        aria-label={`Confirm removing ${member.full_name}`}
                        className="rounded-xl bg-[#FF7850]/16 border border-[#FF7850]/75 px-3 py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
                      >
                        <p className="text-[12.5px] font-medium text-[#141413]">
                          Remove {member.full_name} from alerts?
                        </p>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => setConfirmRemoveId(null)}
                            className="h-8 px-3 rounded-full yaadse-btn-soft text-[12px] font-medium cursor-pointer"
                          >
                            Keep
                          </button>
                          <button
                            type="button"
                            onClick={() => handleConfirmRemove(member.id)}
                            className="h-8 px-3 rounded-full yaadse-btn-dark text-[12px] font-medium cursor-pointer"
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                    ) : null}
                    </div>
                    </ScrollReveal>
                  </li>
                );
              })}
            </ul>
          ) : null}

          {/* Quiet preview state bar */}
          <ScrollReveal y={14} delay={0.04}>
          <div className="pt-3 border-t border-[#141413]/8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <p className="text-[11.5px] text-[#5E5B54]">Sample data preview states:</p>
            <div
              role="group"
              aria-label="Preview family state"
              className="flex flex-wrap items-center gap-1.5"
            >
              {VIEW_MODES.map((mode) => {
                const active = viewMode === mode.id;
                return (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => setViewMode(mode.id)}
                    aria-pressed={active}
                    className={`h-8 px-3 rounded-full text-[11.5px] font-medium transition-all cursor-pointer whitespace-nowrap ${
                      active ? 'yaadse-btn-dark' : 'yaadse-btn-soft'
                    }`}
                  >
                    {mode.label}
                  </button>
                );
              })}
            </div>
          </div>
          </ScrollReveal>
        </main>
      </div>
    </div>
  );
}
