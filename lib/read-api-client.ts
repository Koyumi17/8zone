'use client';

import { createClient } from '@/lib/supabase';

/**
 * 请求 8zone 自己的只读 API。
 * 已登录时带 Bearer token，并给 URL 加 viewer=<用户id>，避免 CDN 把公开缓存命中给登录用户。
 */
export async function fetchForViewer(path: string): Promise<Response> {
  const supabase = createClient();
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token || !session.user) return fetch(path);

  const separator = path.includes('?') ? '&' : '?';
  return fetch(`${path}${separator}viewer=${encodeURIComponent(session.user.id)}`, {
    headers: { Authorization: `Bearer ${session.access_token}` },
  });
}
