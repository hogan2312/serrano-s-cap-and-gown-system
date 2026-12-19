import { useCallback, useState } from 'react';
import type { ConfirmationTier } from '../components/DestructiveConfirmDialog';

export interface PendingDestructiveAction {
  tier: ConfirmationTier;
  module: 'Inventory' | 'Finance';
  title: string;
  description: string;
  challengeValue?: string;
  requireReason?: boolean;
  confirmLabel?: string;
  execute: (reason?: string) => Promise<void> | void;
}

export function useDestructiveAction() {
  const [pending, setPending] = useState<PendingDestructiveAction | null>(null);

  const requestAction = useCallback((action: PendingDestructiveAction) => {
    setPending(action);
  }, []);

  const cancelAction = useCallback(() => {
    setPending(null);
  }, []);

  const confirmAction = useCallback(
    async (reason?: string) => {
      if (!pending) return;
      await pending.execute(reason);
      setPending(null);
    },
    [pending],
  );

  return {
    pending,
    requestAction,
    cancelAction,
    confirmAction,
  };
}
