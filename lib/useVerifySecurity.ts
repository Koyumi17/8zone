'use client';

import { useCallback } from 'react';
import { verifySecurityAction } from './verifySecurity';
import { useConfirmModal } from '@/components/ConfirmModal';

/**
 * React hook wrapper for verifySecurityAction.
 * 通过 ConfirmModal 提供确认/密码输入弹窗（遮罩 + 眼睛图标），替代 window.confirm/prompt。
 *
 * Usage:
 *   const { verifySecurityAction } = useVerifySecurity();
 *   const ok = await verifySecurityAction(userId);
 *   if (!ok) return;
 */
export function useVerifySecurity() {
  const { confirm, prompt } = useConfirmModal();
  const verify = useCallback(
    async (userId: string): Promise<boolean> => {
      return verifySecurityAction(userId, { confirm, prompt });
    },
    [confirm, prompt],
  );

  return { verifySecurityAction: verify };
}
