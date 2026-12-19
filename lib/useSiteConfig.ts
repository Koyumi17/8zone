'use client';

import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase';

interface SiteConfig {
  webmasterUsername: string;
  webmasterUuid: string;
}

let cached: SiteConfig | null = null;
let pending: Promise<SiteConfig> | null = null;

function loadSiteConfig(): Promise<SiteConfig> {
  if (cached) return Promise.resolve(cached);
  if (!pending) {
    pending = (async () => {
      const supabase = createClient();
      const { data } = await supabase.auth.getSession();
      const headers: Record<string, string> = {};
      if (data.session?.access_token) {
        headers['Authorization'] = `Bearer ${data.session.access_token}`;
      }
      const res = await fetch('/api/config', { headers });
      const config = await res.json();
      cached = {
        webmasterUsername: config?.webmasterUsername || '',
        webmasterUuid: config?.webmasterUuid || '',
      };
      return cached;
    })().finally(() => { pending = null; });
  }
  return pending;
}

export function useSiteConfig(): SiteConfig {
  const [config, setConfig] = useState<SiteConfig>(
    cached ?? { webmasterUsername: '', webmasterUuid: '' },
  );

  useEffect(() => {
    if (cached) return;
    let alive = true;
    loadSiteConfig()
      .then((config) => { if (alive) setConfig(config); })
      .catch(() => {});
    return () => { alive = false; };
  }, []);

  return config;
}
