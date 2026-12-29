import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { HugeiconsIcon } from '@hugeicons/react';
import {
  CheckmarkCircle02Icon,
  Cancel01Icon,
  ViewIcon,
  ViewOffIcon,
} from '@hugeicons/core-free-icons';
import { LANGUAGES } from '@/data/content';
import { useAuth } from '@/context/AuthContext';
import { formatPhoneDisplay } from '@/lib/yaadseDb';
import { haptic } from '@/lib/haptics';
import { YAADSE_EASE } from '@/components/Reveal';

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

  useEffect(() => {
    if (!deleteOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !deleting) {
        setDeleteOpen(false);
        setDeleteConfirmText('');
        setDeleteError('');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [deleteOpen, deleting]);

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
    <main className="flex-1 min-w-0 px-4 sm:px-6 lg:px-8 pt-6 pb-28 lg:pb-12">
      <div className="max-w-3xl mx-auto space-y-6">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-[26px] sm:text-[32px] leading-[1.08] tracking-[-0.03em] text-[#141413] font-normal">
              Account &amp; Profile
            </h1>
            <p className="mt-1.5 text-[13.5px] text-[#5E5B54]">
              Manage your contact details, summary language, password, and account access.
            </p>
          </div>
          <button
            type="button"
            disabled={signingOut}
            onClick={() => handleSignOut(false)}
            className="yaadse-btn-soft h-9 px-4 rounded-full text-[12.5px] font-medium whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            {signingOut ? 'Signing out…' : 'Sign out'}
          </button>
        </header>

        {/* Identity Summary */}
        <section className="yaadse-card rounded-[22px] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center gap-4">
          <div
            aria-hidden="true"
            className="w-14 h-14 rounded-2xl bg-[#141413] text-[#F3F1EB] flex items-center justify-center text-[18px] font-medium tracking-[-0.02em] shrink-0"
          >
            {initials}
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-[19px] leading-snug text-[#141413] font-medium truncate">
              {user.fullName}
            </h2>
            <p className="text-[13px] text-[#5E5B54] truncate">{user.email}</p>
            <p className="mt-1 text-[12px] text-[#5E5B54] tabular-nums flex flex-wrap items-center gap-x-2 gap-y-0.5">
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

        {/* Personal Details */}
        <section className="yaadse-card rounded-[22px] p-5 sm:p-6">
          <h2 className="text-[17px] text-[#141413] font-medium">Personal details</h2>
          <p className="mt-1 text-[13px] text-[#5E5B54]">
            Used for your family dashboard greeting and default summary preferences.
          </p>

          <form onSubmit={handleProfileSave} className="mt-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="profile-name"
                  className="block text-[12.5px] font-medium text-[#141413] mb-1.5"
                >
                  Full name
                </label>
                <input
                  id="profile-name"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="yaadse-input w-full h-10 rounded-xl border border-[#141413]/14 bg-[#FBFBF9] px-3.5 text-[13.5px] text-[#141413]"
                />
              </div>

              <div>
                <label
                  htmlFor="profile-phone"
                  className="block text-[12.5px] font-medium text-[#141413] mb-1.5"
                >
                  Mobile number (optional)
                </label>
                <input
                  id="profile-phone"
                  type="tel"
                  inputMode="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98765 43210"
                  className="yaadse-input w-full h-10 rounded-xl border border-[#141413]/14 bg-[#FBFBF9] px-3.5 text-[13.5px] text-[#141413] tabular-nums placeholder:text-[#8E8A81]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="profile-language"
                  className="block text-[12.5px] font-medium text-[#141413] mb-1.5"
                >
                  Preferred summary language
                </label>
                <select
                  id="profile-language"
                  value={preferredLanguage}
                  onChange={(e) => setPreferredLanguage(e.target.value)}
                  className="yaadse-input w-full h-10 rounded-xl border border-[#141413]/14 bg-[#FBFBF9] px-3 text-[13.5px] text-[#141413]"
                >
                  {LANGUAGES.map((lang) => (
                    <option key={lang.id} value={lang.name}>
                      {lang.name} ({lang.nativeName})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="profile-timezone"
                  className="block text-[12.5px] font-medium text-[#141413] mb-1.5"
                >
                  Your timezone
                </label>
                <select
                  id="profile-timezone"
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value)}
                  className="yaadse-input w-full h-10 rounded-xl border border-[#141413]/14 bg-[#FBFBF9] px-3 text-[13.5px] text-[#141413]"
                >
                  {TIMEZONE_OPTIONS.map((tz) => (
                    <option key={tz.value} value={tz.value}>
                      {tz.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {profileNotice ? (
              <div
                role={profileNotice.ok ? 'status' : 'alert'}
                className={`rounded-xl px-3.5 py-2.5 text-[12.5px] flex items-center gap-2 ${
                  profileNotice.ok
                    ? 'bg-[#E7F4EC] text-[#1D4F35] border border-[#2F6F4E]/20'
                    : 'bg-[#FBEBE9] text-[#8E241E] border border-[#B4342D]/20'
                }`}
              >
                {profileNotice.ok ? (
                  <HugeiconsIcon
                    icon={CheckmarkCircle02Icon}
                    size={15}
                    strokeWidth={2}
                    aria-hidden="true"
                  />
                ) : null}
                <span>{profileNotice.text}</span>
              </div>
            ) : null}

            <div className="pt-1 flex justify-end">
              <button
                type="submit"
                disabled={savingProfile}
                className="yaadse-btn-dark h-9 px-5 rounded-full text-[12.5px] font-medium cursor-pointer disabled:opacity-60"
              >
                {savingProfile ? 'Saving…' : 'Save changes'}
              </button>
            </div>
          </form>
        </section>

        {/* Password & Sessions */}
        <section className="yaadse-card rounded-[22px] p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-[17px] text-[#141413] font-medium">Password &amp; security</h2>
              <p className="mt-1 text-[13px] text-[#5E5B54]">
                {user.isDemo
                  ? 'Password changes are locked for the shared demo account.'
                  : 'Update your password or sign out from all signed-in devices.'}
              </p>
            </div>
            {!user.isDemo ? (
              <button
                type="button"
                onClick={() => setShowPasswords((prev) => !prev)}
                className="inline-flex items-center gap-1.5 text-[12px] text-[#5E5B54] hover:text-[#141413] cursor-pointer whitespace-nowrap"
              >
                <HugeiconsIcon
                  icon={showPasswords ? ViewOffIcon : ViewIcon}
                  size={14}
                  strokeWidth={1.8}
                  aria-hidden="true"
                />
                <span>{showPasswords ? 'Hide passwords' : 'Show passwords'}</span>
              </button>
            ) : null}
          </div>

          {user.isDemo ? (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <p className="text-[12.5px] text-[#5E5B54]">
                You can sign out safely when you finish exploring.
              </p>
              <button
                type="button"
                disabled={signingOut}
                onClick={() => handleSignOut(false)}
                className="yaadse-btn-soft h-9 px-4 rounded-full text-[12.5px] font-medium cursor-pointer disabled:opacity-60"
              >
                Sign out
              </button>
            </div>
          ) : (
            <form onSubmit={handlePasswordChange} className="mt-5 space-y-4">
              <div>
                <label
                  htmlFor="current-password"
                  className="block text-[12.5px] font-medium text-[#141413] mb-1.5"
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
                  className="yaadse-input w-full h-10 rounded-xl border border-[#141413]/14 bg-[#FBFBF9] px-3.5 text-[13.5px] text-[#141413]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="new-password"
                    className="block text-[12.5px] font-medium text-[#141413] mb-1.5"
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
                    className="yaadse-input w-full h-10 rounded-xl border border-[#141413]/14 bg-[#FBFBF9] px-3.5 text-[13.5px] text-[#141413]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="confirm-new-password"
                    className="block text-[12.5px] font-medium text-[#141413] mb-1.5"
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
                    className="yaadse-input w-full h-10 rounded-xl border border-[#141413]/14 bg-[#FBFBF9] px-3.5 text-[13.5px] text-[#141413]"
                  />
                </div>
              </div>

              {passwordNotice ? (
                <div
                  role={passwordNotice.ok ? 'status' : 'alert'}
                  className={`rounded-xl px-3.5 py-2.5 text-[12.5px] ${
                    passwordNotice.ok
                      ? 'bg-[#E7F4EC] text-[#1D4F35] border border-[#2F6F4E]/20'
                      : 'bg-[#FBEBE9] text-[#8E241E] border border-[#B4342D]/20'
                  }`}
                >
                  {passwordNotice.text}
                </div>
              ) : null}

              <div className="pt-1 flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  disabled={signingOut}
                  onClick={() => handleSignOut(true)}
                  className="text-[12.5px] font-medium text-[#5E5B54] hover:text-[#141413] underline underline-offset-4 cursor-pointer disabled:opacity-60"
                >
                  Sign out of all devices
                </button>
                <button
                  type="submit"
                  disabled={savingPassword}
                  className="yaadse-btn-dark h-9 px-5 rounded-full text-[12.5px] font-medium cursor-pointer disabled:opacity-60"
                >
                  {savingPassword ? 'Updating…' : 'Update password'}
                </button>
              </div>
            </form>
          )}
        </section>

        {/* Danger Zone */}
        {!user.isDemo ? (
          <section className="yaadse-card rounded-[22px] p-5 sm:p-6 border-[#B4342D]/20">
            <h2 className="text-[17px] text-[#8E241E] font-medium">Delete account</h2>
            <p className="mt-1 text-[13px] text-[#5E5B54] leading-relaxed">
              Permanently removes your account along with elder profiles, medicine schedules, call history, health issues, family contacts, and notification subscriptions. This cannot be undone.
            </p>
            <div className="mt-4">
              <button
                type="button"
                onClick={() => {
                  setDeleteConfirmText('');
                  setDeleteError('');
                  setDeleteOpen(true);
                }}
                className="h-9 px-4 rounded-full border border-[#B4342D]/35 bg-[#FBEBE9] text-[#8E241E] text-[12.5px] font-medium hover:bg-[#F7DCDA] transition-colors cursor-pointer"
              >
                Delete my account
              </button>
            </div>
          </section>
        ) : null}
      </div>

      <AnimatePresence>
        {deleteOpen ? (
          <motion.div
            key="delete-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16, ease: YAADSE_EASE }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-account-title"
            onClick={(e) => {
              if (e.target === e.currentTarget && !deleting) {
                setDeleteOpen(false);
              }
            }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#141413]/50 backdrop-blur-xs"
          >
            <motion.div
              key="delete-modal"
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: 6 }}
              transition={{ duration: 0.18, ease: YAADSE_EASE }}
              className="yaadse-card-elevated w-full max-w-md rounded-[22px] p-6"
            >
              <div className="flex items-start justify-between gap-4">
                <h3 id="delete-account-title" className="text-[19px] text-[#141413] font-medium">
                  Confirm permanent deletion
                </h3>
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => setDeleteOpen(false)}
                  aria-label="Close confirmation dialog"
                  className="w-8 h-8 rounded-full inline-flex items-center justify-center text-[#5E5B54] hover:text-[#141413] hover:bg-[#ECE9E1] cursor-pointer"
                >
                  <HugeiconsIcon icon={Cancel01Icon} size={16} strokeWidth={2} aria-hidden="true" />
                </button>
              </div>

              <p className="mt-2 text-[13px] text-[#5E5B54] leading-relaxed">
                All reminders, call logs, and family contacts for{' '}
                <span className="font-medium text-[#141413]">{user.email}</span> will be deleted immediately.
              </p>

              <form onSubmit={handleDeleteAccount} className="mt-4 space-y-3">
                <div>
                  <label
                    htmlFor="confirm-delete-input"
                    className="block text-[12.5px] font-medium text-[#141413] mb-1.5"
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
                    className="yaadse-input w-full h-10 rounded-xl border border-[#141413]/18 bg-[#FBFBF9] px-3.5 text-[13.5px] font-mono text-[#141413]"
                  />
                </div>

                {deleteError ? (
                  <p role="alert" className="text-[12.5px] text-[#8E241E]">
                    {deleteError}
                  </p>
                ) : null}

                <div className="pt-2 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    disabled={deleting}
                    onClick={() => setDeleteOpen(false)}
                    className="yaadse-btn-soft h-9 px-4 rounded-full text-[12.5px] font-medium cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={deleting || deleteConfirmText.trim() !== 'DELETE'}
                    className="h-9 px-4 rounded-full bg-[#B4342D] text-white text-[12.5px] font-medium hover:bg-[#992A24] transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {deleting ? 'Deleting…' : 'Delete permanently'}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </main>
  );
}
