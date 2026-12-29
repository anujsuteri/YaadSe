import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { HugeiconsIcon } from '@hugeicons/react';
import {
  CheckmarkCircle02Icon,
  ViewIcon,
  ViewOffIcon,
} from '@hugeicons/core-free-icons';
import { LANGUAGES } from '@/data/content';
import { useAuth } from '@/context/AuthContext';
import { formatPhoneDisplay } from '@/lib/yaadseDb';
import { haptic } from '@/lib/haptics';
import { ScrollReveal, YAADSE_EASE } from '@/components/Reveal';
import { DashboardModal } from '@/components/dashboard/DashboardModal';

const TIMEZONE_OPTIONS = [
  { value: 'Asia/Kolkata', label: 'India Standard Time (IST)' },
  { value: 'Asia/Dubai', label: 'Gulf Standard Time (Dubai)' },
  { value: 'Asia/Singapore', label: 'Singapore Time (SGT)' },
  { value: 'Europe/London', label: 'United Kingdom (GMT/BST)' },
  { value: 'America/New_York', label: 'US Eastern (ET)' },
  { value: 'America/Los_Angeles', label: 'US Pacific (PT)' },
  { value: 'Australia/Sydney', label: 'Australia Eastern (Sydney)' },
];

function getInitials(name: string, email: string): string {
  const source = name.trim() || email.split('@')[0] || 'Y';
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

function formatDateReadable(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function ProfilePage() {
  const { user, updateProfile, changePassword, logout, deleteAccount } = useAuth();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState(user?.fullName ?? '');
  const [phone, setPhone] = useState(user?.phone ? formatPhoneDisplay(user.phone) : '');
  const [preferredLanguage, setPreferredLanguage] = useState(user?.preferredLanguage ?? 'Hindi');
  const [timezone, setTimezone] = useState(user?.timezone ?? 'Asia/Kolkata');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileNotice, setProfileNotice] = useState<{ ok: boolean; text: string } | null>(null);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordNotice, setPasswordNotice] = useState<{ ok: boolean; text: string } | null>(null);

  const [signingOut, setSigningOut] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  useEffect(() => {
    if (!user) return;
    setFullName(user.fullName);
    setPhone(user.phone ? formatPhoneDisplay(user.phone) : '');
    setPreferredLanguage(user.preferredLanguage || 'Hindi');
    setTimezone(user.timezone || 'Asia/Kolkata');
  }, [user]);

  if (!user) return null;

  const initials = getInitials(user.fullName, user.email);

  const handleProfileSave = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setProfileNotice(null);

    if (fullName.trim().length < 2) {
      setProfileNotice({ ok: false, text: 'Please enter your full name.' });
      haptic.error();
      return;
    }

    setSavingProfile(true);
    try {
      await updateProfile({
        fullName: fullName.trim(),
        phone: phone.trim(),
        preferredLanguage,
        timezone,
      });
      setProfileNotice({ ok: true, text: 'Profile updated.' });
      haptic.success();
    } catch (err) {
      setProfileNotice({
        ok: false,
        text: err instanceof Error ? err.message : 'Could not update your profile.',
      });
      haptic.error();
    } finally {
      setSavingProfile(false);
    }
  };

  const handlePasswordChange = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPasswordNotice(null);

    if (!currentPassword) {
      setPasswordNotice({ ok: false, text: 'Enter your current password.' });
      haptic.error();
      return;
    }
    if (newPassword.length < 8) {
      setPasswordNotice({ ok: false, text: 'New password must be at least 8 characters long.' });
      haptic.error();
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setPasswordNotice({ ok: false, text: 'New passwords do not match.' });
      haptic.error();
      return;
    }

    setSavingPassword(true);
    try {
      const msg = await changePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setPasswordNotice({ ok: true, text: msg });
      haptic.success();
    } catch (err) {
      setPasswordNotice({
        ok: false,
        text: err instanceof Error ? err.message : 'Could not update your password.',
      });
      haptic.error();
    } finally {
      setSavingPassword(false);
    }
  };

  const handleSignOut = async (everywhere: boolean) => {
    setSigningOut(true);
    try {
      await logout({ everywhere });
      navigate('/', { replace: true });
    } finally {
      setSigningOut(false);
    }
  };

  const closeDeleteModal = () => {
    if (deleting) return;
    setDeleteOpen(false);
    setDeleteConfirmText('');
    setDeleteError('');
  };

  const handleDeleteAccount = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setDeleteError('');
    if (deleteConfirmText.trim() !== 'DELETE') {
      setDeleteError('Type DELETE exactly to confirm permanent deletion.');
      haptic.error();
      return;
    }
    setDeleting(true);
    try {
      await deleteAccount('DELETE');
      haptic.success();
      navigate('/', { replace: true });
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Could not delete your account.');
      haptic.error();
      setDeleting(false);
    }
  };

  return (
    <div className="flex-1 min-w-0 flex flex-col relative overflow-x-clip">
      <a
        href="#profile-main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-3.5 focus:py-2 focus:rounded-full focus:bg-[#141413] focus:text-[#F3F1EB] focus:text-[12.5px]"
      >
        Skip to profile content
      </a>
      <div
        aria-hidden="true"
        className="hidden lg:block absolute top-16 right-0 w-40 h-20 ruled-lines-subtle pointer-events-none"
      />

      <header className="sticky top-0 z-30 bg-[#F3F1EB]/88 backdrop-blur-md border-b border-[#141413]/7">
        <div className="max-w-4xl mx-auto px-3 sm:px-6 h-13 sm:h-14 flex items-center justify-between gap-2.5 sm:gap-3">
          <div className="min-w-0">
            <h1 className="text-[15.5px] sm:text-[17px] leading-tight text-[#141413] font-medium truncate">
              Profile
            </h1>
            <p className="text-[11px] sm:text-[11.5px] text-[#5E5B54] leading-tight truncate">
              Account details, language &amp; security
            </p>
          </div>

          <motion.button
            type="button"
            whileTap={{ scale: 0.96 }}
            disabled={signingOut}
            onClick={() => handleSignOut(false)}
            className="h-8.5 sm:h-9 px-3 sm:px-3.5 rounded-full yaadse-btn-soft text-[11.5px] sm:text-[12px] font-medium whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            {signingOut ? 'Signing out…' : 'Sign out'}
          </motion.button>
        </div>
      </header>

      <main
        id="profile-main"
        className="flex-1 max-w-4xl w-full mx-auto px-3 sm:px-6 pt-3.5 pb-[calc(5.25rem+env(safe-area-inset-bottom))] lg:pt-5 lg:pb-10 flex flex-col gap-3 sm:gap-3.5"
      >
        {/* Identity Summary */}
        <ScrollReveal y={14}>
          <section className="rounded-2xl yaadse-card p-3.5 sm:p-4 flex items-center gap-3 sm:gap-3.5">
            <div
              aria-hidden="true"
              className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-[#141413] text-[#F3F1EB] flex items-center justify-center text-[13.5px] sm:text-[14px] font-medium tracking-[-0.02em] shrink-0"
            >
              {initials}
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="text-[14.5px] sm:text-[15.5px] leading-snug text-[#141413] font-medium truncate">
                {user.fullName}
              </h2>
              <p className="text-[12px] text-[#5E5B54] truncate">{user.email}</p>
              <p className="mt-0.5 text-[11px] sm:text-[11.5px] text-[#5E5B54] tabular-nums flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                <span>{user.emailVerified ? 'Email verified' : 'Email verification pending'}</span>
                <span aria-hidden="true">·</span>
                <span>Joined {formatDateReadable(user.createdAt)}</span>
                {user.lastSignInAt ? (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>Last sign-in {formatDateReadable(user.lastSignInAt)}</span>
                  </>
                ) : null}
              </p>
            </div>
          </section>
        </ScrollReveal>

        {/* Personal Details */}
        <ScrollReveal y={14} delay={0.04}>
          <section className="rounded-2xl yaadse-card p-3.5 sm:p-4">
            <h2 className="text-[14.5px] sm:text-[15px] text-[#141413] font-medium">
              Personal details
            </h2>
            <p className="mt-0.5 text-[11.5px] sm:text-[12px] text-[#5E5B54]">
              Used for your family dashboard greeting and default summary preferences.
            </p>

            <form onSubmit={handleProfileSave} className="mt-3.5 flex flex-col gap-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex flex-col gap-1">
                  <label htmlFor="profile-name" className="text-[12px] font-medium text-[#141413]">
                    Full name
                  </label>
                  <input
                    id="profile-name"
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="yaadse-input w-full h-9 px-3 rounded-lg yaadse-well text-[13px] text-[#141413]"
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <label htmlFor="profile-phone" className="text-[12px] font-medium text-[#141413]">
                    Mobile number (optional)
                  </label>
                  <input
                    id="profile-phone"
                    type="tel"
                    inputMode="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="yaadse-input w-full h-9 px-3 rounded-lg yaadse-well text-[13px] text-[#141413] tabular-nums placeholder:text-[#8E8A81]"
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <label
                    htmlFor="profile-language"
                    className="text-[12px] font-medium text-[#141413]"
                  >
                    Preferred summary language
                  </label>
                  <select
                    id="profile-language"
                    value={preferredLanguage}
                    onChange={(e) => setPreferredLanguage(e.target.value)}
                    className="yaadse-input w-full h-9 px-3 rounded-lg yaadse-well text-[13px] text-[#141413]"
                  >
                    {LANGUAGES.map((lang) => (
                      <option key={lang.id} value={lang.name}>
                        {lang.name} ({lang.nativeName})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-col gap-1">
                  <label
                    htmlFor="profile-timezone"
                    className="text-[12px] font-medium text-[#141413]"
                  >
                    Your timezone
                  </label>
                  <select
                    id="profile-timezone"
                    value={timezone}
                    onChange={(e) => setTimezone(e.target.value)}
                    className="yaadse-input w-full h-9 px-3 rounded-lg yaadse-well text-[13px] text-[#141413]"
                  >
                    {TIMEZONE_OPTIONS.map((tz) => (
                      <option key={tz.value} value={tz.value}>
                        {tz.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <AnimatePresence initial={false}>
                {profileNotice ? (
                  <motion.div
                    key={profileNotice.text}
                    role={profileNotice.ok ? 'status' : 'alert'}
                    initial={{ opacity: 0, y: -4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.16, ease: YAADSE_EASE }}
                    className={`rounded-lg px-3 py-2 text-[12px] flex items-center gap-2 ${
                      profileNotice.ok
                        ? 'bg-[#E7F4EC] text-[#1D4F35] border border-[#2F6F4E]/20'
                        : 'bg-[#FBEBE9] text-[#8E241E] border border-[#B4342D]/20'
                    }`}
                  >
                    {profileNotice.ok ? (
                      <HugeiconsIcon
                        icon={CheckmarkCircle02Icon}
                        size={14}
                        strokeWidth={2}
                        aria-hidden="true"
                      />
                    ) : null}
                    <span>{profileNotice.text}</span>
                  </motion.div>
                ) : null}
              </AnimatePresence>

              <div className="pt-0.5 flex justify-end">
                <motion.button
                  type="submit"
                  whileTap={{ scale: 0.96 }}
                  disabled={savingProfile}
                  className="yaadse-btn-dark h-8.5 px-4 rounded-full text-[12px] font-medium cursor-pointer disabled:opacity-60"
                >
                  {savingProfile ? 'Saving…' : 'Save changes'}
                </motion.button>
              </div>
            </form>
          </section>
        </ScrollReveal>

        {/* Password & Sessions */}
        <ScrollReveal y={14} delay={0.08}>
          <section className="rounded-2xl yaadse-card p-3.5 sm:p-4">
            <div className="flex flex-wrap items-start justify-between gap-2.5">
              <div>
                <h2 className="text-[14.5px] sm:text-[15px] text-[#141413] font-medium">
                  Password &amp; security
                </h2>
                <p className="mt-0.5 text-[11.5px] sm:text-[12px] text-[#5E5B54]">
                  {user.isDemo
                    ? 'Password changes are locked for the shared demo account.'
                    : 'Update your password or sign out from all signed-in devices.'}
                </p>
              </div>
              {!user.isDemo ? (
                <button
                  type="button"
                  onClick={() => setShowPasswords((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 text-[11.5px] text-[#5E5B54] hover:text-[#141413] cursor-pointer whitespace-nowrap"
                >
                  <HugeiconsIcon
                    icon={showPasswords ? ViewOffIcon : ViewIcon}
                    size={13}
                    strokeWidth={1.8}
                    aria-hidden="true"
                  />
                  <span>{showPasswords ? 'Hide passwords' : 'Show passwords'}</span>
                </button>
              ) : null}
            </div>

            {user.isDemo ? (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2.5">
                <p className="text-[12px] text-[#5E5B54]">
                  You can sign out safely when you finish exploring.
                </p>
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.96 }}
                  disabled={signingOut}
                  onClick={() => handleSignOut(false)}
                  className="yaadse-btn-soft h-8 px-3.5 rounded-full text-[12px] font-medium cursor-pointer disabled:opacity-60"
                >
                  Sign out
                </motion.button>
              </div>
            ) : (
              <form onSubmit={handlePasswordChange} className="mt-3.5 flex flex-col gap-3">
                <div className="flex flex-col gap-1">
                  <label
                    htmlFor="current-password"
                    className="text-[12px] font-medium text-[#141413]"
                  >
                    Current password
                  </label>
                  <input
                    id="current-password"
                    type={showPasswords ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Enter current password"
                    className="yaadse-input w-full h-9 px-3 rounded-lg yaadse-well text-[13px] text-[#141413]"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="flex flex-col gap-1">
                    <label
                      htmlFor="new-password"
                      className="text-[12px] font-medium text-[#141413]"
                    >
                      New password
                    </label>
                    <input
                      id="new-password"
                      type={showPasswords ? 'text' : 'password'}
                      autoComplete="new-password"
                      minLength={8}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Min 8 characters"
                      className="yaadse-input w-full h-9 px-3 rounded-lg yaadse-well text-[13px] text-[#141413]"
                    />
                  </div>

                  <div className="flex flex-col gap-1">
                    <label
                      htmlFor="confirm-new-password"
                      className="text-[12px] font-medium text-[#141413]"
                    >
                      Confirm new password
                    </label>
                    <input
                      id="confirm-new-password"
                      type={showPasswords ? 'text' : 'password'}
                      autoComplete="new-password"
                      minLength={8}
                      value={confirmNewPassword}
                      onChange={(e) => setConfirmNewPassword(e.target.value)}
                      placeholder="Re-enter new password"
                      className="yaadse-input w-full h-9 px-3 rounded-lg yaadse-well text-[13px] text-[#141413]"
                    />
                  </div>
                </div>

                <AnimatePresence initial={false}>
                  {passwordNotice ? (
                    <motion.div
                      key={passwordNotice.text}
                      role={passwordNotice.ok ? 'status' : 'alert'}
                      initial={{ opacity: 0, y: -4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      transition={{ duration: 0.16, ease: YAADSE_EASE }}
                      className={`rounded-lg px-3 py-2 text-[12px] ${
                        passwordNotice.ok
                          ? 'bg-[#E7F4EC] text-[#1D4F35] border border-[#2F6F4E]/20'
                          : 'bg-[#FBEBE9] text-[#8E241E] border border-[#B4342D]/20'
                      }`}
                    >
                      {passwordNotice.text}
                    </motion.div>
                  ) : null}
                </AnimatePresence>

                <div className="pt-0.5 flex flex-wrap items-center justify-between gap-2.5">
                  <button
                    type="button"
                    disabled={signingOut}
                    onClick={() => handleSignOut(true)}
                    className="text-[12px] font-medium text-[#5E5B54] hover:text-[#141413] underline underline-offset-4 cursor-pointer disabled:opacity-60"
                  >
                    Sign out of all devices
                  </button>
                  <motion.button
                    type="submit"
                    whileTap={{ scale: 0.96 }}
                    disabled={savingPassword}
                    className="yaadse-btn-dark h-8.5 px-4 rounded-full text-[12px] font-medium cursor-pointer disabled:opacity-60"
                  >
                    {savingPassword ? 'Updating…' : 'Update password'}
                  </motion.button>
                </div>
              </form>
            )}
          </section>
        </ScrollReveal>

        {/* Danger Zone */}
        {!user.isDemo ? (
          <ScrollReveal y={14} delay={0.12}>
            <section className="rounded-2xl yaadse-card p-3.5 sm:p-4 border-[#B4342D]/20">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="text-[14.5px] sm:text-[15px] text-[#8E241E] font-medium">
                    Delete account
                  </h2>
                  <p className="mt-0.5 text-[11.5px] sm:text-[12px] text-[#5E5B54] leading-relaxed">
                    Permanently removes your account, elder profiles, schedules, call history, health issues, family contacts, and notifications.
                  </p>
                </div>
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.96 }}
                  onClick={() => {
                    setDeleteConfirmText('');
                    setDeleteError('');
                    setDeleteOpen(true);
                  }}
                  className="h-8.5 px-3.5 rounded-full border border-[#B4342D]/35 bg-[#FBEBE9] text-[#8E241E] text-[12px] font-medium hover:bg-[#F7DCDA] transition-colors whitespace-nowrap shrink-0 self-start sm:self-center cursor-pointer"
                >
                  Delete my account
                </motion.button>
              </div>
            </section>
          </ScrollReveal>
        ) : null}
      </main>

      <DashboardModal
        open={deleteOpen}
        title="Confirm permanent deletion"
        subtitle="This action cannot be undone."
        closeLabel="Close confirmation dialog"
        onClose={closeDeleteModal}
        maxWidthClass="sm:max-w-md"
      >
        <form onSubmit={handleDeleteAccount} className="flex flex-col gap-3">
          <p className="text-[12.5px] text-[#5E5B54] leading-relaxed">
            All reminders, call logs, and family contacts for{' '}
            <span className="font-medium text-[#141413]">{user.email}</span> will be deleted
            immediately.
          </p>

          <div className="flex flex-col gap-1">
            <label
              htmlFor="confirm-delete-input"
              className="text-[12px] font-medium text-[#141413]"
            >
              Type <span className="font-mono">DELETE</span> to confirm
            </label>
            <input
              id="confirm-delete-input"
              type="text"
              autoFocus
              value={deleteConfirmText}
              onChange={(e) => setDeleteConfirmText(e.target.value)}
              placeholder="DELETE"
              className="yaadse-input w-full h-9 px-3 rounded-lg bg-[#FFFFFF] border border-[#141413]/15 text-[13px] font-mono text-[#141413]"
            />
          </div>

          {deleteError ? (
            <p role="alert" className="text-[12px] text-[#8E241E] font-medium">
              {deleteError}
            </p>
          ) : null}

          <div className="pt-1 flex items-center justify-end gap-2">
            <button
              type="button"
              disabled={deleting}
              onClick={closeDeleteModal}
              className="yaadse-btn-soft h-8.5 px-3.5 rounded-full text-[12px] font-medium cursor-pointer disabled:opacity-60"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={deleting || deleteConfirmText.trim() !== 'DELETE'}
              className="h-8.5 px-4 rounded-full bg-[#B4342D] text-white text-[12px] font-medium hover:bg-[#992A24] transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {deleting ? 'Deleting…' : 'Delete permanently'}
            </button>
          </div>
        </form>
      </DashboardModal>
    </div>
  );
}

