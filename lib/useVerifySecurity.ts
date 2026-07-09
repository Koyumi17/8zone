'use client';

import { useCallback } from 'react';
import { verifySecurityAction } from './verifySecurity';

/**
 * React hook wrapper for verifySecurityAction.
 * 验证已通过服务端 API 完成，不再需要注入 confirm/prompt。
 *
 * Usage:
 *   const { verifySecurityAction } = useVerifySecurity();
 *   const ok = await verifySecurityAction(userId);
 *   if (!ok) return;
 */
export function useVerifySecurity() {
  const verify = useCallback(
    async (userId: string): Promise<boolean> => {
      return verifySecurityAction(userId);
    },
    [],
  );

  return { verifySecurityAction: verify };
}
