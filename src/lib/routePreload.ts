export type DashboardRouteKey =
  | 'today'
  | 'schedule'
  | 'history'
  | 'family'
  | 'profile'
  | 'notifications';

const routeLoaders: Record<DashboardRouteKey, () => Promise<unknown>> = {
  today: () => import('@/pages/DashboardPage'),
  schedule: () => import('@/pages/SchedulePage'),
  history: () => import('@/pages/HistoryPage'),
  family: () => import('@/pages/FamilyPage'),
  profile: () => import('@/pages/ProfilePage'),
  notifications: () => import('@/pages/NotificationsPage'),
};

const preloaded = new Set<DashboardRouteKey>();

export function preloadDashboardRoute(key: DashboardRouteKey): void {
  if (preloaded.has(key)) return;
  preloaded.add(key);
  void routeLoaders[key]().catch(() => {
    preloaded.delete(key);
  });
}

export function preloadAllDashboardRoutes(): void {
  (Object.keys(routeLoaders) as DashboardRouteKey[]).forEach((key) => {
    preloadDashboardRoute(key);
  });
}
