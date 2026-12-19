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

type DetailRequest = { createdAt: number; response: Promise<Response> };
const detailRequests = new Map<string, DetailRequest>();
const DETAIL_CACHE_MS = 15_000;

/**
 * 帖子详情用同一份请求结果。列表卡片在鼠标移入/按下时预取，
 * 点击进入详情页即可直接复用；未命中时由详情页自己发起。
 */
export async function fetchForumDetail(id: string | number): Promise<Response> {
  const supabase = createClient();
  const { data: { session } } = await supabase.auth.getSession();
  const key = `${id}:${session?.user?.id ?? 'anonymous'}`;
  const existing = detailRequests.get(key);
  if (existing && Date.now() - existing.createdAt < DETAIL_CACHE_MS) {
    return (await existing.response).clone();
  }

  const response = fetchForViewer(`/api/forum/${encodeURIComponent(String(id))}`);
  detailRequests.set(key, { createdAt: Date.now(), response });
  response.catch(() => {
    if (detailRequests.get(key)?.response === response) detailRequests.delete(key);
  });
  if (detailRequests.size > 30) {
    const cutoff = Date.now() - DETAIL_CACHE_MS;
    for (const [entryKey, entry] of detailRequests) {
      if (entry.createdAt < cutoff) detailRequests.delete(entryKey);
    }
  }
  return (await response).clone();
}

export function prefetchForumDetail(id: string | number) {
  void fetchForumDetail(id).catch(() => {});
}
