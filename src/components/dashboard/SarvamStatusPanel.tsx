import { useEffect, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { YAADSE_EASE } from '@/components/Reveal';
import {
  clearSamvaadScope,
  fetchServerStatus,
  peekServerStatus,
  saveSamvaadScope,
  verifySarvamConnection,
  type SarvamVerificationReport,
  type ServerStatusResponse,
} from '@/lib/yaadseDb';
import { useAuth } from '@/context/AuthContext';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function parseSamvaadDashboardUrl(input: string): {
  orgId?: string;
  workspaceId?: string;
  appId?: string;
} | null {
  const orgMatch = input.match(/orgs\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i);
  const wsMatch = input.match(/workspaces\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i);
  const appMatch = input.match(/apps\/([A-Za-z0-9_-]+)/i);
  if (!orgMatch && !wsMatch && !appMatch) return null;
  return {
    orgId: orgMatch?.[1],
    workspaceId: wsMatch?.[1],
    appId: appMatch?.[1],
  };
}

function StatusChip({
  ok,
  label,
}: {
  ok: boolean;
  label: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11.5px] font-medium border ${
        ok
          ? 'bg-[#CFBD3D]/24 border-[#CFBD3D] text-[#141413]'
          : 'bg-[#FF7850]/18 border-[#FF7850]/80 text-[#141413]'
      }`}
    >
      <span
        aria-hidden="true"
        className={`w-1.5 h-1.5 rounded-full ${ok ? 'bg-[#3D5B1C]' : 'bg-[#8F2D14]'}`}
      />
      <span>{label}</span>
    </span>
  );
}

export function SarvamStatusPanel() {
  const { user } = useAuth();
  const isAdmin = Boolean(user?.isAdmin);
  const initialStatus = peekServerStatus();
  const [status, setStatus] = useState<ServerStatusResponse | null>(() => initialStatus);
  const [loadingStatus, setLoadingStatus] = useState(!initialStatus);
  const [verifying, setVerifying] = useState(false);
  const [report, setReport] = useState<SarvamVerificationReport | null>(null);
  const [verifyError, setVerifyError] = useState<string>('');

  const [editingScope, setEditingScope] = useState(false);
  const [urlPaste, setUrlPaste] = useState('');
  const [orgInput, setOrgInput] = useState('');
  const [wsInput, setWsInput] = useState('');
  const [scopeError, setScopeError] = useState('');
  const [scopeSaving, setScopeSaving] = useState(false);
  const [copiedWebhookId, setCopiedWebhookId] = useState<string | null>(null);

  useEffect(() => {
    if (!isAdmin) return;
    let active = true;
    fetchServerStatus()
      .then((res) => {
        if (!active || !res) return;
        setStatus(res);
        const curOrg = res.samvaadScope?.orgId ?? '';
        const curWs = res.samvaadScope?.workspaceId ?? '';
        setOrgInput(UUID_RE.test(curOrg) ? curOrg : '');
        setWsInput(UUID_RE.test(curWs) ? curWs : '');
        if (res.samvaadInvalid && res.samvaadInvalid.length > 0) {
          setEditingScope(true);
        }
      })
      .finally(() => {
        if (active) setLoadingStatus(false);
      });
    return () => {
      active = false;
    };
  }, [isAdmin]);

  if (!isAdmin) return null;

  const handleRunVerify = async () => {
    setVerifying(true);
    setVerifyError('');
    try {
      const res = await verifySarvamConnection();
      setReport(res);
    } catch (err) {
      setVerifyError(
        err instanceof Error ? err.message : 'Could not reach /api/sarvam/verify.'
      );
    } finally {
      setVerifying(false);
    }
  };

  const handleDashboardUrlChange = (value: string) => {
    setUrlPaste(value);
    setScopeError('');
    const parsed = parseSamvaadDashboardUrl(value);
    if (parsed?.orgId) setOrgInput(parsed.orgId);
    if (parsed?.workspaceId) setWsInput(parsed.workspaceId);
  };

  const handleSaveScope = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const cleanOrg = orgInput.trim();
    const cleanWs = wsInput.trim();
    if (cleanOrg.startsWith('sk_') || cleanWs.startsWith('sk_')) {
      setScopeError('Do not paste your sk_ API key here. Put only the Org and Workspace UUIDs.');
      return;
    }
    if (!UUID_RE.test(cleanOrg) || !UUID_RE.test(cleanWs)) {
      setScopeError('Both Organization ID and Workspace ID must be valid UUIDs.');
      return;
    }

    setScopeSaving(true);
    setScopeError('');
    try {
      const nextStatus = await saveSamvaadScope({
        orgId: cleanOrg,
        workspaceId: cleanWs,
      });
      setStatus(nextStatus);
      setEditingScope(false);
      setUrlPaste('');
      // Re-run verification automatically so user immediately sees live workspace auth result
      setVerifying(true);
      try {
        const verified = await verifySarvamConnection();
        setReport(verified);
      } finally {
        setVerifying(false);
      }
    } catch (err) {
      setScopeError(err instanceof Error ? err.message : 'Could not save workspace IDs.');
    } finally {
      setScopeSaving(false);
    }
  };

  const handleResetScope = async () => {
    setScopeSaving(true);
    setScopeError('');
    try {
      const nextStatus = await clearSamvaadScope();
      setStatus(nextStatus);
      const curOrg = nextStatus.samvaadScope?.orgId ?? '';
      const curWs = nextStatus.samvaadScope?.workspaceId ?? '';
      setOrgInput(UUID_RE.test(curOrg) ? curOrg : '');
      setWsInput(UUID_RE.test(curWs) ? curWs : '');
    } catch (err) {
      setScopeError(err instanceof Error ? err.message : 'Could not reset saved IDs.');
    } finally {
      setScopeSaving(false);
    }
  };

  const scope = status?.samvaadScope;

  return (
    <section
      aria-label="Sarvam and Samvaad API diagnostics"
      className="rounded-2xl yaadse-card p-4 sm:p-5 flex flex-col gap-3"
    >
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
        <div>
          <h2 className="text-[15px] font-medium text-[#141413]">
            Sarvam &amp; Samvaad API status
          </h2>
          <p className="text-[12px] text-[#5E5B54]">
            Checks separate <code className="text-[11px]">SARVAM_API_KEY</code> (Core APIs) and <code className="text-[11px]">SARVAM_SAMVAAD_API_KEY</code> (Samvaad Voice Agents) without placing a call.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <motion.button
            type="button"
            whileTap={{ scale: 0.96 }}
            onClick={() => {
              setEditingScope((v) => !v);
              setScopeError('');
            }}
            className="h-9 px-3.5 rounded-full yaadse-btn-soft text-[12px] font-medium cursor-pointer whitespace-nowrap"
          >
            {editingScope ? 'Hide ID editor' : 'Edit Workspace IDs'}
          </motion.button>
          <motion.button
            type="button"
            whileTap={{ scale: 0.96 }}
            onClick={() => void handleRunVerify()}
            disabled={verifying || loadingStatus}
            className="h-9 px-4 rounded-full yaadse-btn-dark text-[12px] font-medium cursor-pointer disabled:opacity-60 whitespace-nowrap"
          >
            {verifying ? 'Checking Sarvam…' : 'Test Sarvam & Samvaad'}
          </motion.button>
        </div>
      </div>

      {loadingStatus ? (
        <p className="text-[12px] text-[#5E5B54]">Checking server configuration…</p>
      ) : status ? (
        <div className="flex flex-wrap gap-2">
          {typeof status.databaseConfigured === 'boolean' ? (
            <StatusChip
              ok={status.databaseConfigured}
              label={
                status.databaseConfigured
                  ? 'Database configured'
                  : 'Database not configured'
              }
            />
          ) : null}
          <StatusChip
            ok={status.sarvamKeyConfigured}
            label={status.sarvamKeyConfigured ? 'SARVAM_API_KEY set' : 'SARVAM_API_KEY missing'}
          />
          <StatusChip
            ok={status.samvaadKeySource === 'dedicated'}
            label={
              status.samvaadKeySource === 'dedicated'
                ? 'SARVAM_SAMVAAD_API_KEY set'
                : status.samvaadKeySource === 'fallback'
                  ? 'Samvaad key: using SARVAM_API_KEY fallback'
                  : 'SARVAM_SAMVAAD_API_KEY missing'
            }
          />
          <StatusChip
            ok={status.samvaadConfigured}
            label={
              status.samvaadConfigured
                ? 'Samvaad fields complete'
                : status.samvaadInvalid?.length
                  ? 'Invalid Org / Workspace UUID'
                  : `Missing: ${status.samvaadMissing.join(', ')}`
            }
          />
          <StatusChip
            ok={!status.testNumberGuardActive || status.allowedTestPhoneConfigured}
            label={
              status.testNumberGuardActive
                ? status.allowedTestPhoneConfigured
                  ? 'Test-number guard active'
                  : 'Add ALLOWED_TEST_PHONE_NUMBER'
                : 'All numbers unlocked'
            }
          />
          <StatusChip
            ok={status.webhookTokenConfigured || status.webhookHmacConfigured}
            label={
              status.webhookTokenConfigured || status.webhookHmacConfigured
                ? 'Webhook auth active'
                : 'Webhook auth missing'
            }
          />
        </div>
      ) : (
        <p className="text-[12px] text-[#8F2D14]">Could not load server status.</p>
      )}

      {status && status.databaseConfigured === false ? (
        <p
          role="alert"
          className="rounded-lg bg-[#FF7850]/20 border border-[#FF7850]/80 px-3 py-2 text-[12px] font-medium text-[#141413]"
        >
          Online database is not configured yet. Add the required database credentials in server Secrets and run the database setup script.
        </p>
      ) : null}

      {status?.samvaadInvalid?.length ? (
        <p
          role="alert"
          className="rounded-lg bg-[#FF7850]/20 border border-[#FF7850]/80 px-3 py-2 text-[12px] font-medium text-[#141413]"
        >
          {status.samvaadInvalid.join(' · ')}
        </p>
      ) : null}

      {status?.vapidMisconfigured ? (
        <p
          role="alert"
          className="rounded-lg bg-[#FF7850]/20 border border-[#FF7850]/80 px-3 py-2 text-[12px] font-medium text-[#141413]"
        >
          Browser push alert keys look invalid. Check your server push settings or remove the custom keys so YaadSe can generate fresh ones automatically.
        </p>
      ) : null}

      <AnimatePresence initial={false}>
        {editingScope ? (
          <motion.form
            key="scope-editor"
            initial={{ opacity: 0, y: -8, scale: 0.99 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.99 }}
            transition={{ duration: 0.2, ease: YAADSE_EASE }}
            onSubmit={(e) => void handleSaveScope(e)}
            className="rounded-xl yaadse-well p-3.5 flex flex-col gap-2.5 border border-[#141413]/10"
          >
            <p className="text-[12px] font-medium text-[#141413]">
              Fix non-secret Samvaad Org &amp; Workspace UUIDs (keeps API keys strictly in Secrets)
            </p>
            <div className="flex flex-col gap-1">
              <label htmlFor="samvaad-url-paste" className="text-[11.5px] text-[#5E5B54]">
                Optional: Paste your Samvaad browser URL to auto-fill both UUIDs
              </label>
              <input
                id="samvaad-url-paste"
                type="url"
                autoComplete="off"
                value={urlPaste}
                onChange={(e) => handleDashboardUrlChange(e.target.value)}
                placeholder="https://apps.sarvam.ai/.../orgs/.../workspaces/..."
                className="yaadse-input h-9 px-3 rounded-lg bg-[#FFFFFF] border border-[#141413]/12 text-[12px] font-mono text-[#141413]"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="flex flex-col gap-1">
                <label htmlFor="samvaad-org-id" className="text-[11.5px] font-medium text-[#141413]">
                  Organization UUID
                </label>
                <input
                  id="samvaad-org-id"
                  type="text"
                  autoComplete="off"
                  value={orgInput}
                  onChange={(e) => {
                    setOrgInput(e.target.value);
                    setScopeError('');
                  }}
                  placeholder="00000000-0000-0000-0000-000000000000"
                  className="yaadse-input h-9 px-3 rounded-lg bg-[#FFFFFF] border border-[#141413]/12 text-[12px] font-mono text-[#141413]"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label htmlFor="samvaad-ws-id" className="text-[11.5px] font-medium text-[#141413]">
                  Workspace UUID
                </label>
                <input
                  id="samvaad-ws-id"
                  type="text"
                  autoComplete="off"
                  value={wsInput}
                  onChange={(e) => {
                    setWsInput(e.target.value);
                    setScopeError('');
                  }}
                  placeholder="00000000-0000-0000-0000-000000000000"
                  className="yaadse-input h-9 px-3 rounded-lg bg-[#FFFFFF] border border-[#141413]/12 text-[12px] font-mono text-[#141413]"
                />
              </div>
            </div>
            {scopeError ? (
              <p role="alert" className="text-[11.5px] font-medium text-[#8F2D14]">
                {scopeError}
              </p>
            ) : null}
            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              <motion.button
                whileTap={{ scale: 0.96 }}
                type="submit"
                disabled={scopeSaving}
                className="h-8 px-3.5 rounded-full yaadse-btn-dark text-[12px] font-medium cursor-pointer disabled:opacity-60"
              >
                {scopeSaving ? 'Saving…' : 'Save & Test UUIDs'}
              </motion.button>
              {scope?.hasLocalOverride ? (
                <motion.button
                  whileTap={{ scale: 0.96 }}
                  type="button"
                  disabled={scopeSaving}
                  onClick={() => void handleResetScope()}
                  className="h-8 px-3.5 rounded-full yaadse-btn-soft text-[12px] font-medium cursor-pointer"
                >
                  Use Secrets values instead
                </motion.button>
              ) : null}
            </div>
          </motion.form>
        ) : null}
      </AnimatePresence>

      {scope && (scope.orgId || scope.workspaceId || scope.appId) ? (
        <div className="rounded-xl yaadse-well px-3.5 py-2.5 grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11.5px]">
          <div className="min-w-0">
            <span className="block text-[#5E5B54]">Org ID</span>
            <span className="font-mono text-[#141413] break-all">
              {scope.orgId || '—'}
            </span>
          </div>
          <div className="min-w-0">
            <span className="block text-[#5E5B54]">Workspace ID</span>
            <span className="font-mono text-[#141413] break-all">
              {scope.workspaceId || '—'}
            </span>
          </div>
          <div className="min-w-0">
            <span className="block text-[#5E5B54]">Agent App ID (v{scope.appVersion})</span>
            <span className="font-mono text-[#141413] break-all">
              {scope.appId || '—'}
            </span>
          </div>
        </div>
      ) : null}

      {verifyError ? (
        <p
          role="alert"
          className="rounded-lg bg-[#FF7850]/20 border border-[#FF7850]/80 px-3 py-2 text-[12px] font-medium text-[#141413]"
        >
          {verifyError}
        </p>
      ) : null}

      <AnimatePresence initial={false}>
        {report ? (
          <motion.div
            key="verify-report"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 4 }}
            transition={{ duration: 0.22, ease: YAADSE_EASE }}
            className="grid grid-cols-1 sm:grid-cols-2 gap-2.5"
          >
            <div
              className={`rounded-xl px-3.5 py-2.5 border text-[12px] transition-colors duration-150 ${
                report.coreApi.ok
                  ? 'bg-[#CFBD3D]/18 border-[#CFBD3D]'
                  : 'bg-[#FF7850]/16 border-[#FF7850]/75'
              }`}
            >
              <p className="font-medium text-[#141413]">
                Sarvam Core API ({report.coreApi.ok ? 'Connected' : `HTTP ${report.coreApi.status}`})
              </p>
              <p className="mt-0.5 text-[#5E5B54] break-words">{report.coreApi.message}</p>
            </div>

            <div
              className={`rounded-xl px-3.5 py-2.5 border text-[12px] transition-colors duration-150 ${
                report.samvaadWorkspace.ok
                  ? 'bg-[#CFBD3D]/18 border-[#CFBD3D]'
                  : 'bg-[#FF7850]/16 border-[#FF7850]/75'
              }`}
            >
              <p className="font-medium text-[#141413]">
                Samvaad Workspace ({report.samvaadWorkspace.ok ? 'Authorized' : `HTTP ${report.samvaadWorkspace.status}`})
              </p>
              <p className="mt-0.5 text-[#5E5B54] break-words">
                {report.samvaadWorkspace.message}
              </p>
            </div>
            {report.samvaadWorkspace.webhooks?.length ? (
              <div className="sm:col-span-2 rounded-xl yaadse-well px-3.5 py-2.5 border border-[#141413]/10 flex flex-col gap-2">
                <p className="text-[11.5px] font-medium text-[#141413]">
                  Registered Samvaad Webhooks (copy ID into <code className="text-[11px]">SARVAM_WEBHOOK_ID</code>)
                </p>
                {report.samvaadWorkspace.webhooks.map((wh) => (
                  <div
                    key={wh.webhook_id}
                    className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 rounded-lg bg-[#FFFFFF] border border-[#141413]/10 px-3 py-2 text-[11.5px]"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-[#141413]">{wh.name}</p>
                      <p className="text-[#5E5B54] truncate">{wh.url || '—'}</p>
                      <p className="font-mono text-[#141413] break-all mt-0.5">{wh.webhook_id}</p>
                    </div>
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.95 }}
                      onClick={() => {
                        void navigator.clipboard?.writeText(wh.webhook_id);
                        setCopiedWebhookId(wh.webhook_id);
                        setTimeout(() => setCopiedWebhookId((cur) => (cur === wh.webhook_id ? null : cur)), 2000);
                      }}
                      className="h-8 px-3 rounded-full yaadse-btn-soft text-[11.5px] font-medium cursor-pointer shrink-0 self-start sm:self-center"
                    >
                      {copiedWebhookId === wh.webhook_id ? 'Copied!' : 'Copy ID'}
                    </motion.button>
                  </div>
                ))}
              </div>
            ) : null}
          </motion.div>
        ) : null}
      </AnimatePresence>
    </section>
  );
}
