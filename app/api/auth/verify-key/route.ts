import { getSupabaseAdmin, getServerSecret } from '@/lib/supabase-admin';
import { NextResponse } from 'next/server';
import { createHmac } from 'crypto';

export const runtime = 'nodejs';

const supabaseAdmin = getSupabaseAdmin();

function signToken(keyValue: string): string {
  const secret = getServerSecret();
  const exp = Math.floor(Date.now() / 1000) + 72 * 3600; // 72 小时过期
  const payload = Buffer.from(JSON.stringify({ k: keyValue, exp })).toString('base64url');
  const signature = createHmac('sha256', secret).update(payload).digest('hex');
  return `${payload}.${signature}`;
}

// 速率限制：同一 IP 每分钟最多 20 次密钥验证（per-instance，内存存储，重启清零）
const rateLimitMap = new Map<string, { count: number; resetAt: number }>();
const WINDOW_MS = 60_000;
const MAX_REQUESTS = 20;

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const state = rateLimitMap.get(ip);
  if (!state || now >= state.resetAt) {
    rateLimitMap.set(ip, { count: 1, resetAt: now + WINDOW_MS });
    return true;
  }
  if (state.count >= MAX_REQUESTS) return false;
  state.count += 1;
  return true;
}

export async function POST(request: Request) {
  try {
    // 速率限制
    const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
    if (!checkRateLimit(ip)) {
      return NextResponse.json({ error: '请求过于频繁，请1分钟后再试' }, { status: 429 });
    }

    const { key } = await request.json();
    if (!key || typeof key !== 'string') {
      return NextResponse.json({ error: '密钥不能为空' }, { status: 400 });
    }

    // 服务端验证密钥：必须启用且未被使用
    const { data, error } = await supabaseAdmin
      .from('user_access_keys')
      .select('key_value')
      .eq('key_value', key.trim())
      .eq('is_active', true)
      .is('used_by', null)
      .maybeSingle();

    if (error || !data) {
      return NextResponse.json({ error: '密钥无效或已被使用' }, { status: 403 });
    }

    const token = signToken(data.key_value);
    return NextResponse.json({ token });
  } catch {
    return NextResponse.json({ error: '服务器错误' }, { status: 500 });
  }
}
