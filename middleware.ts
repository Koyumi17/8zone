import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { getSupabaseAdmin, getServerSecret } from '@/lib/supabase-admin'

// 缓存 IP 黑名单，5 分钟刷新一次
let cachedIps: Set<string> = new Set();
let lastFetch = 0;

async function getBlockedIps(): Promise<Set<string>> {
  if (Date.now() - lastFetch < 300_000) return cachedIps;
  const { data } = await getSupabaseAdmin().from('ip_blacklist').select('ip');
  cachedIps = new Set((data || []).map((r: { ip: string }) => r.ip));
  lastFetch = Date.now();
  return cachedIps;
}

// 缓存已撤销的密钥，5 分钟刷新一次（方案 C：过期 + 撤销缓存）
let revokedKeys: Set<string> = new Set();
let revokedKeysLastFetch = 0;

async function getRevokedKeys(): Promise<Set<string>> {
  if (Date.now() - revokedKeysLastFetch < 300_000) return revokedKeys;
  const { data } = await getSupabaseAdmin()
    .from('user_access_keys')
    .select('key_value')
    .or('is_active.eq.false,used_by.not.is.null');
  revokedKeys = new Set((data || []).map((r: { key_value: string }) => r.key_value));
  revokedKeysLastFetch = Date.now();
  return revokedKeys;
}

function getClientIp(request: NextRequest): string {
  return request.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
    || request.headers.get('x-real-ip')
    || 'unknown';
}

/**
 * 解码 @supabase/ssr 的 base64url cookie 值。
 * 格式：base64-<base64url-encoded-json>
 * base64url 用 - 代替 +，用 _ 代替 /，且可能省略 = 填充。
 */
function fromBase64URL(str: string): string {
  // base64url → 标准 base64
  let base64 = str.replace(/-/g, '+').replace(/_/g, '/');
  // 补充 = 填充到 4 的倍数
  while (base64.length % 4) base64 += '=';
  // 在 Edge Runtime 中用 atob 解码
  try {
    return atob(base64);
  } catch {
    // 回退：手动解码（某些环境 atob 不可用）
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
    let output = '';
    for (let i = 0; i < base64.length; i += 4) {
      const a = chars.indexOf(base64[i] ?? '=');
      const b = chars.indexOf(base64[i + 1] ?? '=');
      const c = chars.indexOf(base64[i + 2] ?? '=');
      const d = chars.indexOf(base64[i + 3] ?? '=');
      const b1 = (a << 2) | (b >> 4);
      const b2 = ((b & 15) << 4) | (c >> 2);
      const b3 = ((c & 3) << 6) | d;
      if (base64[i + 1] !== '=') output += String.fromCharCode(b1);
      if (base64[i + 2] !== '=') output += String.fromCharCode(b2);
      if (base64[i + 3] !== '=') output += String.fromCharCode(b3);
    }
    return output;
  }
}

/**
 * 验证 HMAC 签名的 token — 格式：base64url(JSON).hexSignature
 * JSON: { k: keyValue, exp: unixTimestamp }
 * 返回 { valid, keyValue } — valid 为 false 时 keyValue 为 undefined
 */
async function verifyToken(token: string): Promise<{ valid: boolean; keyValue?: string }> {
  try {
    const parts = token.split('.');
    if (parts.length !== 2) return { valid: false };
    const [payload, signature] = parts;
    if (!payload || !signature) return { valid: false };

    const secret = getServerSecret();
    if (!secret) return { valid: false };

    // 将 hex 签名转为 Uint8Array
    if (signature.length % 2 !== 0) return { valid: false };
    const sigBytes = new Uint8Array(signature.length / 2);
    for (let i = 0; i < signature.length; i += 2) {
      sigBytes[i / 2] = parseInt(signature.substring(i, i + 2), 16);
    }

    // HMAC-SHA256 验证
    const encoder = new TextEncoder();
    const cryptoKey = await crypto.subtle.importKey(
      'raw',
      encoder.encode(secret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['verify']
    );

    const valid = await crypto.subtle.verify(
      'HMAC',
      cryptoKey,
      sigBytes,
      encoder.encode(payload)
    );

    if (!valid) return { valid: false };

    // 解码 payload 并检查过期
    const jsonStr = fromBase64URL(payload);
    const { k: keyValue, exp } = JSON.parse(jsonStr);

    if (typeof keyValue !== 'string' || typeof exp !== 'number') return { valid: false };

    if (Date.now() / 1000 > exp) return { valid: false };

    return { valid: true, keyValue };
  } catch {
    return { valid: false };
  }
}

// getUser 结果缓存：避免每次请求都调 Supabase API
const sessionCache = new Map<string, { valid: boolean; expires: number }>();

/** 从请求中提取并验证 Supabase session */
async function checkSupabaseSession(request: NextRequest): Promise<boolean> {
  const cookieName = 'sb-eogtrhxzulronvldofon-auth-token';
  const supabaseCookie = request.cookies.get(cookieName);
  if (!supabaseCookie?.value) return false;

  try {
    let rawValue = supabaseCookie.value;
    // chunked cookie
    let chunkIdx = 0;
    while (true) {
      const chunk = request.cookies.get(`${cookieName}.${chunkIdx}`);
      if (!chunk?.value) break;
      rawValue += chunk.value;
      chunkIdx++;
    }

    // base64- 前缀 + base64url 解码
    let jsonStr: string;
    if (rawValue.startsWith('base64-')) {
      jsonStr = fromBase64URL(rawValue.slice(7));
    } else {
      try { jsonStr = decodeURIComponent(rawValue); } catch { jsonStr = rawValue; }
    }

    const parsed = JSON.parse(jsonStr);
    const accessToken = parsed?.access_token || parsed?.[0]?.access_token;
    if (!accessToken) return false;

    // 缓存命中：同一 token 1 分钟内不重复调 getUser
    const cached = sessionCache.get(accessToken);
    if (cached && Date.now() < cached.expires) return cached.valid;

    const { data: { user } } = await getSupabaseAdmin().auth.getUser(accessToken);
    const valid = !!user;
    // 只缓存成功结果，失败不缓存——防止网络抖动导致已登录用户被持续弹回
    if (valid) {
      sessionCache.set(accessToken, { valid: true, expires: Date.now() + 60_000 });
    }
    return valid;
  } catch {
    // 网络错误时不缓存，下次请求重试 Supabase
    return false;
  }
}

export async function middleware(request: NextRequest) {
  // 本地开发模式：仅在 NODE_ENV=development 时跳过认证
  if (process.env.DEV_MODE === 'true' && process.env.NODE_ENV === 'development') {
    return NextResponse.next();
  }

  // IP 黑名单检查
  const blockedIps = await getBlockedIps();
  const clientIp = getClientIp(request);
  if (blockedIps.has(clientIp)) {
    return new NextResponse('您的 IP 已被禁止访问。如有疑问请联系管理员。', { status: 403 });
  }

  const pathname = request.nextUrl.pathname;
  const isAuthPage = pathname.startsWith('/auth');
  const isApiRoute = pathname.startsWith('/api');

  // ① 优先检查 site_access cookie（HMAC 验证 + 过期检查）
  let hasAccess = false;
  let tokenKeyValue: string | undefined;
  const rawCookie = request.cookies.get('site_access')?.value;
  if (rawCookie) {
    const result = await verifyToken(rawCookie);
    if (result.valid && result.keyValue) {
      tokenKeyValue = result.keyValue;
      // 检查密钥是否已被撤销（is_active=false 或已被使用）
      const revoked = await getRevokedKeys();
      hasAccess = !revoked.has(tokenKeyValue);
    }
  }

  // ② site_access 未通过 → 回退到 Supabase 登录态
  if (!hasAccess) {
    hasAccess = await checkSupabaseSession(request);
  }

  // 未登录：所有页面（除 /auth 和 /api）都跳转到 /auth
  if (!hasAccess && !isAuthPage && !isApiRoute) {
    return NextResponse.redirect(new URL('/auth', request.url))
  }

  if (hasAccess && isAuthPage && !request.nextUrl.searchParams.has('relogin')) {
    return NextResponse.redirect(new URL('/', request.url))
  }

  // relogin：清除 cookie 并允许访问登录页
  if (hasAccess && isAuthPage && request.nextUrl.searchParams.has('relogin')) {
    const response = NextResponse.next();
    response.cookies.delete('site_access');
    return response;
  }

  return NextResponse.next()
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\.(?:svg|png|jpg|jpeg|gif|ico|webp|woff2?|css)).*)',
  ],
}
