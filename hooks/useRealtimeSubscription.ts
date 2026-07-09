'use client';

import { useEffect } from 'react';
import { createClient } from '@/lib/supabase';
import type { RealtimePostgresChangesPayload } from '@supabase/supabase-js';

interface RealtimeConfig<T extends Record<string, unknown>> {
  event: 'INSERT' | 'UPDATE' | 'DELETE';
  schema?: string;
  table: string;
  filter?: string;
  onPayload: (payload: RealtimePostgresChangesPayload<T>) => void;
}

export function useRealtimeSubscription<T extends Record<string, unknown>>(
  config: RealtimeConfig<T>,
  deps: unknown[] = [],
) {
  useEffect(() => {
    const supabase = createClient();
    const channelName = `realtime-${config.table}-${config.event}-${Math.random().toString(36).slice(2, 8)}`;
    const channel = supabase
      .channel(channelName)
      .on(
        'postgres_changes',
        {
          event: config.event,
          schema: config.schema || 'public',
          table: config.table,
          filter: config.filter,
        },
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        config.onPayload as any,
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}
