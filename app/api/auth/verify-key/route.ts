import { getSupabaseAdmin, getServerSecret } from '@/lib/supabase-admin';
import { checkRateLimit } from '@/lib/rate-limit';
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

export async function POST(request: Request) {
  try {
    // 持久化速率限制：同一 IP 每分钟最多 20 次密钥验证
    const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
    if (!(await checkRateLimit('verify_key', ip, 20, 60))) {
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

    if (error) {
      console.error('验证密钥查询失败:', error.code, error.message);
      return NextResponse.json({ error: '验证服务配置异常，请联系管理员' }, { status: 500 });
    }

    if (!data) {
      return NextResponse.json({ error: '密钥无效或已被使用' }, { status: 403 });
    }

    const token = signToken(data.key_value);
    return NextResponse.json({ token });
  } catch {
    return NextResponse.json({ error: '服务器错误' }, { status: 500 });
  }
}
