import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { createClient } from '@supabase/supabase-js'

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

// 缓存 IP 黑名单，5 分钟刷新一次
let cachedIps: Set<string> = new Set();
let lastFetch = 0;

async function getBlockedIps(): Promise<Set<string>> {
  if (Date.now() - lastFetch < 300_000) return cachedIps;
  const { data } = await supabaseAdmin.from('ip_blacklist').select('ip');
  cachedIps = new Set((data || []).map((r: { ip: string }) => r.ip));
  lastFetch = Date.now();
  return cachedIps;
}

function getClientIp(request: NextRequest): string {
  return request.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
    || request.headers.get('x-real-ip')
    || 'unknown';
}

/**
 * 验证 HMAC 签名的 token — 防止客户端伪造 cookie 绕过门控
 */
async function verifyToken(token: string): Promise<boolean> {
  try {
    const parts = token.split('.');
    if (parts.length !== 2) return false;
    const [keyValue, signature] = parts;
    if (!keyValue || !signature) return false;

    const secret = process.env.SERVER_SECRET;
    if (!secret) return false;
    const encoder = new TextEncoder();
    const data = encoder.encode(keyValue + ':' + secret);
    const hash = await crypto.subtle.digest('SHA-256', data);
    const expected = Array.from(new Uint8Array(hash))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');

    if (signature.length !== expected.length) return false;
    let diff = 0;
    for (let i = 0; i < signature.length; i++) {
      diff |= signature.charCodeAt(i) ^ expected.charCodeAt(i);
    }
    return diff === 0;
  } catch {
    return false;
  }
}

export async function middleware(request: NextRequest) {
  // IP 黑名单检查
  const blockedIps = await getBlockedIps();
  const clientIp = getClientIp(request);
  if (blockedIps.has(clientIp)) {
    return new NextResponse('您的 IP 已被禁止访问。如有疑问请联系管理员。', { status: 403 });
  }

  const rawCookie = request.cookies.get('site_access')?.value
  let hasAccess = !!rawCookie && await verifyToken(rawCookie)
  const pathname = request.nextUrl.pathname
  const isAuthPage = pathname.startsWith('/auth')
  const isApiRoute = pathname.startsWith('/api')

  // site_access 未通过时，检查 Supabase 登录态
  if (!hasAccess) {
    const supabaseCookie = request.cookies.get('sb-eogtrhxzulronvldofon-auth-token')
    if (supabaseCookie?.value) {
      try {
        const parsed = JSON.parse(decodeURIComponent(supabaseCookie.value))
        const accessToken = parsed?.[0]?.access_token || parsed?.access_token
        if (accessToken) {
          const { data: { user } } = await supabaseAdmin.auth.getUser(accessToken)
          if (user) hasAccess = true
        }
      } catch {}
    }
  }

  // 公开页面：不需要登录就能访问
  const publicPaths = ['/', '/forum', '/downloads', '/search', '/notice', '/dungeon', '/enter']
  const isPublicPage = publicPaths.some(p => pathname === p || (p !== '/' && pathname.startsWith(p + '/'))) || pathname === '/'

  if (!hasAccess && !isAuthPage && !isApiRoute && !isPublicPage) {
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
    '/((?!_next/static|_next/image|favicon.ico).*)',
  ],
}
