'use client';

import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase';

interface SiteConfig {
  webmasterUsername: string;
  webmasterUuid: string;
}

let cached: SiteConfig | null = null;

export function useSiteConfig(): SiteConfig {
  const [config, setConfig] = useState<SiteConfig>(
    cached ?? { webmasterUsername: '', webmasterUuid: '' },
  );

  useEffect(() => {
    if (cached) return;
    const supabase = createClient();
    supabase.auth.getSession().then(({ data }) => {
      const headers: Record<string, string> = {};
      if (data.session?.access_token) {
        headers['Authorization'] = `Bearer ${data.session.access_token}`;
      }
      return fetch('/api/config', { headers });
    }).then((res) => res?.json())
      .then((data) => {
        cached = { webmasterUsername: data?.webmasterUsername || '', webmasterUuid: data?.webmasterUuid || '' };
        setConfig(cached);
      })
      .catch(() => {});
  }, []);

  return config;
}
