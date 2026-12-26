import { useEffect, useRef, useState } from 'react';
import { useOnlineStatus } from '@/hooks/useOnlineStatus';

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();
  const [showRestored, setShowRestored] = useState(false);
  const wasOffline = useRef(false);

  useEffect(() => {
    if (!isOnline) {
      wasOffline.current = true;
      setShowRestored(false);
      return;
    }
    if (wasOffline.current) {
      wasOffline.current = false;
      setShowRestored(true);
      const timer = window.setTimeout(() => setShowRestored(false), 3000);
      return () => window.clearTimeout(timer);
    }
  }, [isOnline]);

  if (isOnline && !showRestored) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed bottom-[calc(5.25rem+env(safe-area-inset-bottom))] lg:bottom-4 left-4 z-50 inline-flex items-center gap-2 rounded-full px-3.5 py-2 text-[12px] font-medium shadow-lg border transition-colors ${
        isOnline
          ? 'bg-[#141413] text-[#F3F1EB] border-[#141413]'
          : 'bg-[#FFF3E3] text-[#7A3F08] border-[#FFAA55]/60'
      }`}
    >
      <span
        aria-hidden="true"
        className={`h-2 w-2 rounded-full ${
          isOnline ? 'bg-[#7ED957]' : 'bg-[#FF7850] animate-pulse'
        }`}
      />
      <span>
        {isOnline
          ? 'Back online'
          : 'Offline mode — showing saved data'}
      </span>
    </div>
  );
}
