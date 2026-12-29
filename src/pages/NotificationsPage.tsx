import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { HugeiconsIcon } from '@hugeicons/react';
import {
  ArrowLeft01Icon,
  CheckmarkBadge01Icon,
  RefreshIcon,
  Delete02Icon,
  ArrowRight01Icon,
} from '@hugeicons/core-free-icons';
import { FilledIcon, type FilledIconName } from '@/components/dashboard/FilledIcon';
import { SPRING_SNAPPY, YAADSE_EASE } from '@/components/Reveal';
import { haptic } from '@/lib/haptics';
import {
  buildNotificationItems,
  getDismissedNotificationIds,
  getReadNotificationIds,
  saveDismissedNotificationIds,
  saveReadNotificationIds,
  type NotificationCategory,
  type NotificationFilter,
  type NotificationItem,
} from '@/lib/notifications';
import {
  fetchCalls,
  fetchOpenHealthIssues,
  fetchPrimaryElder,
  peekCalls,
  peekOpenHealthIssues,
  peekPrimaryElder,
  resolveHealthIssue,
  type CallDbRecord,
  type ElderRecord,
  type HealthIssueRecord,
} from '@/lib/yaadseDb';

const FILTER_TABS: { id: NotificationFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'unread', label: 'Unread' },
  { id: 'alerts', label: 'Alerts' },
  { id: 'calls', label: 'Calls' },
];

function getCategoryVisual(category: NotificationCategory): {
  icon: FilledIconName;
  wrapClass: string;
  iconClass: string;
} {
  switch (category) {
    case 'urgent':
      return {
        icon: 'alert',
        wrapClass: 'bg-[#FF7850]/22 border-[#FF7850]/45',
        iconClass: 'text-[#C93B17]',
      };
    case 'problem':
      return {
        icon: 'bell',
        wrapClass: 'bg-[#FFAA55]/24 border-[#FFAA55]/45',
        iconClass: 'text-[#A95308]',
      };
    case 'no_answer':
      return {
        icon: 'callMissed',
        wrapClass: 'bg-[#CFBD3D]/26 border-[#CFBD3D]/55',
        iconClass: 'text-[#736405]',
      };
    case 'system':
      return {
        icon: 'alert',
        wrapClass: 'bg-[#ECE9E1] border-[#141413]/12',
        iconClass: 'text-[#141413]',
      };
    case 'call':
    default:
      return {
        icon: 'checkCircle',
        wrapClass: 'bg-[#83BEF8]/24 border-[#83BEF8]/55',
        iconClass: 'text-[#1E5C99]',
      };
  }
}

export function NotificationsPage() {
  const initialElder = peekPrimaryElder();
  const initialCalls = peekCalls(80);
  const initialIssues = peekOpenHealthIssues();
  const hasWarmCache = Boolean(initialElder && initialCalls && initialIssues);

  const [loading, setLoading] = useState(!hasWarmCache);
  const [errorMsg, setErrorMsg] = useState('');
  const [elder, setElder] = useState<ElderRecord | null>(() => initialElder);
  const [calls, setCalls] = useState<CallDbRecord[]>(() => initialCalls ?? []);
  const [openIssues, setOpenIssues] = useState<HealthIssueRecord[]>(() => initialIssues ?? []);

  const [filter, setFilter] = useState<NotificationFilter>('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [resolvingId, setResolvingId] = useState<string | null>(null);

  const [readIds, setReadIds] = useState<Set<string>>(() => getReadNotificationIds());
  const [dismissedIds, setDismissedIds] = useState<Set<string>>(() => getDismissedNotificationIds());

  const loadNotifications = useCallback(
    async (options?: { force?: boolean }) => {
      const force = Boolean(options?.force);
      if (!hasWarmCache) {
        setLoading(true);
      }
      setErrorMsg('');
      try {
        const [primary, callRows, issueRows] = await Promise.all([
          fetchPrimaryElder(undefined, { force }),
          fetchCalls(80, { force }),
          fetchOpenHealthIssues({ force }),
        ]);
        setElder(primary);
        setCalls(callRows);
        setOpenIssues(issueRows);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Could not load notifications.');
      } finally {
        setLoading(false);
      }
    },
    [hasWarmCache]
  );

  useEffect(() => {
    void loadNotifications();
  }, [loadNotifications]);

  const allItems = useMemo(
    () => buildNotificationItems({ elder, openIssues, calls }),
    [elder, openIssues, calls]
  );

  const activeItems = useMemo(
    () => allItems.filter((item) => !dismissedIds.has(item.id)),
    [allItems, dismissedIds]
  );

  const unreadCount = useMemo(
    () => activeItems.filter((item) => !readIds.has(item.id)).length,
    [activeItems, readIds]
  );

  const filteredItems = useMemo(() => {
    return activeItems.filter((item) => {
      if (filter === 'unread') return !readIds.has(item.id);
      if (filter === 'alerts') return item.isAlert;
      if (filter === 'calls') return item.isCall;
      return true;
    });
  }, [activeItems, filter, readIds]);

  const grouped = useMemo(() => {
    const today: NotificationItem[] = [];
    const earlier: NotificationItem[] = [];
    for (const item of filteredItems) {
      if (item.isToday) today.push(item);
      else earlier.push(item);
    }
    return { today, earlier };
  }, [filteredItems]);

  const updateReadIds = (updater: (prev: Set<string>) => Set<string>) => {
    setReadIds((prev) => {
      const next = updater(new Set(prev));
      saveReadNotificationIds(next);
      return next;
    });
  };

  const updateDismissedIds = (updater: (prev: Set<string>) => Set<string>) => {
    setDismissedIds((prev) => {
      const next = updater(new Set(prev));
      saveDismissedNotificationIds(next);
      return next;
    });
  };

  const handleToggleExpand = (item: NotificationItem) => {
    haptic.selection();
    const nextExpanded = expandedId === item.id ? null : item.id;
    setExpandedId(nextExpanded);
    if (!readIds.has(item.id)) {
      updateReadIds((prev) => {
        prev.add(item.id);
        return prev;
      });
    }
  };

  const handleToggleRead = (id: string) => {
    haptic.light();
    updateReadIds((prev) => {
      if (prev.has(id)) prev.delete(id);
      else prev.add(id);
      return prev;
    });
  };

  const handleMarkAllRead = () => {
    if (unreadCount === 0) return;
    haptic.success();
    updateReadIds((prev) => {
      for (const item of activeItems) prev.add(item.id);
      return prev;
    });
  };

  const handleDismiss = (id: string) => {
    haptic.soft();
    if (expandedId === id) setExpandedId(null);
    updateDismissedIds((prev) => {
      prev.add(id);
      return prev;
    });
  };

  const handleClearRead = () => {
    const readActive = activeItems.filter((item) => readIds.has(item.id) && item.actionType !== 'issue');
    if (readActive.length === 0) return;
    haptic.soft();
    updateDismissedIds((prev) => {
      for (const item of readActive) prev.add(item.id);
      return prev;
    });
  };

  const handleResolveIssue = async (issueId: string) => {
    setResolvingId(issueId);
    try {
      await resolveHealthIssue(issueId);
      setOpenIssues((prev) => prev.filter((i) => i.id !== issueId));
      setExpandedId(null);
      haptic.doseConfirmed();
    } finally {
      setResolvingId(null);
    }
  };

  const hasClearableRead = activeItems.some(
    (item) => readIds.has(item.id) && item.actionType !== 'issue'
  );

  const elderName = elder?.display_name || elder?.full_name || 'elder';

  const renderGroup = (title: string, items: NotificationItem[]) => {
    if (items.length === 0) return null;
    return (
      <section aria-label={title} className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-[11.5px] font-medium uppercase tracking-[0.06em] text-[#5E5B54]">
            {title}
          </h2>
          <span className="text-[11px] text-[#5E5B54] tabular-nums">{items.length}</span>
        </div>

        <ul className="rounded-2xl yaadse-card divide-y divide-[#141413]/7 overflow-hidden">
          <AnimatePresence initial={false}>
            {items.map((item) => {
              const isUnread = !readIds.has(item.id);
              const isExpanded = expandedId === item.id;
              const visual = getCategoryVisual(item.category);

              return (
                <motion.li
                  key={item.id}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, x: 24, scale: 0.98 }}
                  transition={{ duration: 0.18, ease: YAADSE_EASE }}
                  className={`transition-colors duration-150 ${
                    isUnread ? 'bg-[#FFFBF7]' : 'bg-[#FFFFFF]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => handleToggleExpand(item)}
                    aria-expanded={isExpanded}
                    className="w-full text-left px-3.5 py-3 sm:px-4 sm:py-3.5 flex items-start gap-3 hover:bg-[#F7F5EF]/80 transition-colors cursor-pointer"
                  >
                    <span
                      aria-hidden="true"
                      className={`mt-0.5 w-9 h-9 sm:w-10 sm:h-10 rounded-full border inline-flex items-center justify-center shrink-0 ${visual.wrapClass}`}
                    >
                      <FilledIcon name={visual.icon} size={16} className={visual.iconClass} />
                    </span>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <p
                          className={`text-[13px] sm:text-[13.5px] leading-snug text-[#141413] ${
                            isUnread ? 'font-medium' : 'font-normal'
                          }`}
                        >
                          {item.title}
                        </p>
                        <div className="flex items-center gap-1.5 shrink-0 pt-0.5">
                          <span className="text-[10.5px] sm:text-[11px] text-[#5E5B54] tabular-nums whitespace-nowrap">
                            {item.timeLabel}
                          </span>
                          {isUnread ? (
                            <span
                              aria-label="Unread"
                              className="w-2 h-2 rounded-full bg-[#FF7850] shrink-0"
                            />
                          ) : null}
                        </div>
                      </div>

                      <p
                        className={`mt-0.5 text-[12px] sm:text-[12.5px] text-[#5E5B54] leading-snug ${
                          isExpanded ? '' : 'line-clamp-2'
                        }`}
                      >
                        {item.body}
                      </p>
                    </div>
                  </button>

                  <AnimatePresence initial={false}>
                    {isExpanded ? (
                      <motion.div
                        key={`actions-${item.id}`}
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.18, ease: YAADSE_EASE }}
                        className="overflow-hidden"
                      >
                        <div className="px-3.5 pb-3 pl-[3.75rem] sm:px-4 sm:pb-3.5 sm:pl-[4.25rem] flex flex-wrap items-center gap-1.5">
                          {item.actionType === 'issue' && item.issueId ? (
                            <motion.button
                              type="button"
                              whileTap={{ scale: 0.96 }}
                              disabled={resolvingId === item.issueId}
                              onClick={() => void handleResolveIssue(item.issueId!)}
                              className="h-8 px-3 rounded-full yaadse-btn-dark text-[11.5px] font-medium cursor-pointer disabled:opacity-60"
                            >
                              {resolvingId === item.issueId ? 'Resolving…' : 'Mark resolved'}
                            </motion.button>
                          ) : null}

                          {item.isAlert && elder?.phone_e164 ? (
                            <a
                              href={`tel:${elder.phone_e164}`}
                              className="h-8 px-3 rounded-full yaadse-btn-dark text-[11.5px] font-medium inline-flex items-center gap-1.5"
                            >
                              <FilledIcon name="call" size={11} className="text-[#F3F1EB]" />
                              <span>Call {elderName}</span>
                            </a>
                          ) : null}

                          {item.actionType === 'call' ? (
                            <Link
                              to="/dashboard/history"
                              className="h-8 px-3 rounded-full yaadse-btn-soft text-[11.5px] font-medium inline-flex items-center gap-1"
                            >
                              <span>View call</span>
                              <HugeiconsIcon icon={ArrowRight01Icon} size={12} strokeWidth={2} aria-hidden="true" />
                            </Link>
                          ) : null}

                          {item.actionType === 'schedule' ? (
                            <Link
                              to="/dashboard/schedule"
                              className="h-8 px-3 rounded-full yaadse-btn-dark text-[11.5px] font-medium inline-flex items-center gap-1"
                            >
                              <span>Open Schedule</span>
                              <HugeiconsIcon icon={ArrowRight01Icon} size={12} strokeWidth={2} aria-hidden="true" />
                            </Link>
                          ) : null}

                          <button
                            type="button"
                            onClick={() => handleToggleRead(item.id)}
                            className="h-8 px-3 rounded-full yaadse-btn-soft text-[11.5px] font-medium cursor-pointer"
                          >
                            {readIds.has(item.id) ? 'Mark unread' : 'Mark read'}
                          </button>

                          {item.actionType !== 'issue' ? (
                            <button
                              type="button"
                              onClick={() => handleDismiss(item.id)}
                              aria-label="Dismiss notification"
                              className="h-8 w-8 rounded-full yaadse-btn-soft inline-flex items-center justify-center text-[#5E5B54] hover:text-[#B93A18] cursor-pointer"
                            >
                              <HugeiconsIcon icon={Delete02Icon} size={13} strokeWidth={2} aria-hidden="true" />
                            </button>
                          ) : null}
                        </div>
                      </motion.div>
                    ) : null}
                  </AnimatePresence>
                </motion.li>
              );
            })}
          </AnimatePresence>
        </ul>
      </section>
    );
  };

  return (
    <div className="flex-1 min-w-0 flex flex-col relative overflow-x-clip">
        <header className="sticky top-0 z-30 bg-[#F3F1EB]/90 backdrop-blur-md border-b border-[#141413]/7">
          <div className="max-w-3xl mx-auto px-3 sm:px-6 h-13 sm:h-14 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Link
                to="/dashboard"
                aria-label="Back to Today"
                className="w-8 h-8 -ml-1 rounded-full inline-flex items-center justify-center text-[#141413] hover:bg-[#E6E3DA] transition-colors shrink-0"
              >
                <HugeiconsIcon icon={ArrowLeft01Icon} size={16} strokeWidth={2} aria-hidden="true" />
              </Link>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h1 className="text-[15.5px] sm:text-[17px] leading-tight text-[#141413] font-medium truncate">
                    Alerts
                  </h1>
                  <AnimatePresence mode="wait">
                    {unreadCount > 0 ? (
                      <motion.span
                        key={unreadCount}
                        initial={{ scale: 0.7, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        exit={{ scale: 0.7, opacity: 0 }}
                        transition={SPRING_SNAPPY}
                        className="px-1.5 py-0.5 rounded-full bg-[#FF7850] text-[#141413] text-[10px] font-medium tabular-nums leading-none"
                      >
                        {unreadCount}
                      </motion.span>
                    ) : null}
                  </AnimatePresence>
                </div>
                <p className="text-[11px] sm:text-[11.5px] text-[#5E5B54] leading-tight truncate">
                  Health alerts &amp; call updates
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <motion.button
                type="button"
                whileTap={{ scale: 0.94 }}
                disabled={unreadCount === 0}
                onClick={handleMarkAllRead}
                aria-label="Mark all alerts as read"
                className="h-8 px-2.5 sm:px-3 rounded-full yaadse-btn-soft text-[11px] sm:text-[12px] font-medium inline-flex items-center gap-1 cursor-pointer disabled:opacity-45 whitespace-nowrap"
              >
                <HugeiconsIcon icon={CheckmarkBadge01Icon} size={14} strokeWidth={2} aria-hidden="true" />
                <span className="hidden sm:inline">Mark all read</span>
                <span className="sm:hidden">Read all</span>
              </motion.button>
              <motion.button
                type="button"
                whileTap={{ rotate: -120, scale: 0.92 }}
                transition={{ duration: 0.24, ease: YAADSE_EASE }}
                onClick={() => void loadNotifications({ force: true })}
                aria-label="Refresh alerts"
                className="w-8 h-8 rounded-full inline-flex items-center justify-center text-[#141413] hover:bg-[#E6E3DA] cursor-pointer"
              >
                <HugeiconsIcon icon={RefreshIcon} size={15} strokeWidth={2} aria-hidden="true" />
              </motion.button>
            </div>
          </div>
        </header>

        <main
          id="notifications-main"
          className="flex-1 max-w-3xl w-full mx-auto px-3 sm:px-6 pt-3.5 pb-[calc(5.25rem+env(safe-area-inset-bottom))] lg:pt-5 lg:pb-10 flex flex-col gap-3.5"
        >
          {/* Filter chips & Clear read */}
          <div className="flex items-center justify-between gap-2">
            <div
              role="group"
              aria-label="Filter notifications"
              className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar"
            >
              {FILTER_TABS.map((tab) => {
                const active = filter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      haptic.selection();
                      setFilter(tab.id);
                    }}
                    aria-pressed={active}
                    className={`relative h-8 px-3 rounded-full text-[11.5px] sm:text-[12px] font-medium cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'text-[#F3F1EB]'
                        : 'text-[#141413] bg-[#FFFFFF]/85 border border-[#141413]/12 hover:bg-[#FFFFFF]'
                    }`}
                  >
                    {active ? (
                      <motion.span
                        layoutId="notif-filter-pill"
                        transition={SPRING_SNAPPY}
                        className="absolute inset-0 rounded-full bg-[#141413]"
                        aria-hidden="true"
                      />
                    ) : null}
                    <span className="relative z-10">
                      {tab.label}
                      {tab.id === 'unread' && unreadCount > 0 ? ` (${unreadCount})` : ''}
                    </span>
                  </button>
                );
              })}
            </div>

            {hasClearableRead ? (
              <button
                type="button"
                onClick={handleClearRead}
                className="text-[11.5px] font-medium text-[#5E5B54] hover:text-[#141413] whitespace-nowrap shrink-0 cursor-pointer"
              >
                Clear read
              </button>
            ) : null}
          </div>

          {loading ? (
            <div className="rounded-2xl yaadse-card divide-y divide-[#141413]/7 overflow-hidden">
              {[0, 1, 2].map((i) => (
                <div key={i} className="p-3.5 sm:p-4 flex items-center gap-3 dash-skeleton">
                  <div className="w-9 h-9 rounded-full bg-[#ECE9E1] shrink-0" />
                  <div className="flex-1 flex flex-col gap-2">
                    <div className="h-3 w-2/5 rounded bg-[#ECE9E1]" />
                    <div className="h-3 w-4/5 rounded bg-[#F0EDE6]" />
                  </div>
                </div>
              ))}
            </div>
          ) : errorMsg ? (
            <section className="rounded-2xl yaadse-card border-[#FF7850]/80 p-5 sm:p-6 text-center">
              <FilledIcon name="alert" size={22} className="mx-auto text-[#C93B17] mb-2" />
              <p className="text-[13px] text-[#141413]">{errorMsg}</p>
              <button
                type="button"
                onClick={() => void loadNotifications()}
                className="mt-3 h-8 px-4 rounded-full yaadse-btn-dark text-[12px] font-medium cursor-pointer"
              >
                Try again
              </button>
            </section>
          ) : filteredItems.length === 0 ? (
            <section className="rounded-2xl yaadse-card p-6 sm:p-8 text-center">
              <span className="w-11 h-11 rounded-full bg-[#ECE9E1] inline-flex items-center justify-center mx-auto mb-2.5">
                <FilledIcon name="bell" size={20} className="text-[#5E5B54]" />
              </span>
              <h2 className="text-[15.5px] font-medium text-[#141413]">
                {filter === 'unread' ? 'You’re all caught up' : 'No notifications yet'}
              </h2>
              <p className="mt-1 text-[12.5px] text-[#5E5B54] max-w-xs mx-auto leading-relaxed">
                {filter === 'unread'
                  ? 'All call summaries and health alerts have been read.'
                  : 'Urgent concerns, missed calls, and daily dose confirmations will appear here.'}
              </p>
              {filter !== 'all' ? (
                <button
                  type="button"
                  onClick={() => setFilter('all')}
                  className="mt-3.5 h-8 px-4 rounded-full yaadse-btn-soft text-[12px] font-medium cursor-pointer"
                >
                  Show all notifications
                </button>
              ) : null}
            </section>
          ) : (
            <div className="flex flex-col gap-4">
              {renderGroup('Today', grouped.today)}
              {renderGroup('Earlier', grouped.earlier)}
            </div>
          )}

          {/* Device alert settings shortcut */}
          <Link
            to="/dashboard/family"
            className="yaadse-arrow-link rounded-xl yaadse-card-sand px-3 py-2 flex items-center justify-between gap-2.5 hover:border-[#141413]/15 transition-colors"
          >
            <div className="flex items-center gap-2 min-w-0">
              <FilledIcon name="smartphone" size={14} className="text-[#141413] shrink-0" />
              <div className="min-w-0">
                <p className="text-[12px] font-medium text-[#141413] truncate">
                  Push alerts &amp; family contacts
                </p>
                <p className="text-[10.5px] text-[#5E5B54] truncate">
                  Manage background notifications in Family
                </p>
              </div>
            </div>
            <HugeiconsIcon
              icon={ArrowRight01Icon}
              size={13}
              strokeWidth={2}
              aria-hidden="true"
              className="yaadse-arrow text-[#5E5B54] shrink-0"
            />
          </Link>
      </main>
    </div>
  );
}
