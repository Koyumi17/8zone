import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const SUPABASE_PUBLISHABLE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;

/**
 * 服务端只读查询用的 Supabase client。
 * 带上用户的 access token 时仍走 RLS，不绕过任何权限。
 */
export function createReadClient(accessToken?: string | null): SupabaseClient {
  return createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: accessToken ? { headers: { Authorization: `Bearer ${accessToken}` } } : undefined,
  });
}

export type Reader = { supabase: SupabaseClient; user: User | null };

/**
 * 匿名请求用匿名 client；带有效 Bearer token 的请求用该用户的身份查询。
 * 无效 token 按匿名读取处理，响应不允许被共享缓存。
 */
export async function getReader(request: Request): Promise<Reader> {
  const header = request.headers.get('authorization') || '';
  const token = header.toLowerCase().startsWith('bearer ') ? header.slice(7).trim() : '';
  if (!token) return { supabase: createReadClient(), user: null };

  const authed = createReadClient(token);
  try {
    const { data: { user }, error } = await authed.auth.getUser(token);
    if (!error && user) return { supabase: authed, user };
  } catch {
    // fall through to anonymous
  }
  return { supabase: createReadClient(), user: null };
}

const readCache = new Map<string, { expires: number; value: unknown }>();

/** 同一 serverless 实例内的短 TTL 缓存，主要削掉并发/连续刷新对 Supabase 的重复请求。 */
export async function cachedRead<T>(key: string, ttlMs: number, loader: () => Promise<T>): Promise<T> {
  const hit = readCache.get(key);
  if (hit && hit.expires > Date.now()) return hit.value as T;

  const value = await loader();
  readCache.set(key, { value, expires: Date.now() + ttlMs });
  if (readCache.size > 60) {
    const now = Date.now();
    for (const [k, entry] of readCache) {
      if (entry.expires <= now) readCache.delete(k);
    }
  }
  return value;
}

export function publicCacheHeaders(seconds = 20, staleSeconds = 120): Record<string, string> {
  return {
    'Cache-Control': `public, max-age=0, s-maxage=${seconds}, stale-while-revalidate=${staleSeconds}`,
    Vary: 'Authorization',
  };
}

export const privateCacheHeaders = { 'Cache-Control': 'private, no-store' };
