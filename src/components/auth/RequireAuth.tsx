import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { YaadSeLogo } from '../YaadSeLogo';

export function RequireAuth({ children }: { children: ReactNode }) {
  const { isAuthenticated, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F3F1EB] flex flex-col items-center justify-center gap-4 px-4">
        <YaadSeLogo size="sm" />
        <p className="text-[13px] text-[#5E5B54]" role="status" aria-live="polite">
          Opening your family workspace…
        </p>
      </div>
    );
  }

  if (!isAuthenticated) {
    const next = `${location.pathname}${location.search}`;
    return <Navigate to="/login" state={{ from: next }} replace />;
  }

  return <>{children}</>;
}
