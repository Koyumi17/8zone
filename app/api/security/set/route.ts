import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

// 速率限制：同一用户每分钟最多 5 次密码设置
const rateLimitMap = new Map<string, { count: number; resetAt: number }>();
const WINDOW_MS = 60_000;
const MAX_REQUESTS = 5;

async function hashPasswordServer(password: string): Promise<string> {
  const salt = process.env.SECURITY_SALT!;
  // 使用 Web Crypto API 做 PBKDF2
  const encoder = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw', encoder.encode(password),
    { name: 'PBKDF2' }, false, ['deriveBits']
  );
  const derived = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: encoder.encode(salt), iterations: 100_000, hash: 'SHA-256' },
    keyMaterial, 256
  );
  return Array.from(new Uint8Array(derived))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function POST(request: Request) {
  try {
    const authHeader = request.headers.get('authorization');
    if (!authHeader?.startsWith('Bearer ')) {
      return NextResponse.json({ error: '未认证' }, { status: 401 });
    }

    const { data: { user }, error: authError } = await supabaseAdmin.auth.getUser(authHeader.slice(7));
    if (authError || !user) {
      return NextResponse.json({ error: '认证失败' }, { status: 401 });
    }

    // 速率限制（按用户）
    const now = Date.now();
    const userId = user.id;
    const state = rateLimitMap.get(userId);
    if (state && now < state.resetAt && state.count >= MAX_REQUESTS) {
      return NextResponse.json({ error: '操作过于频繁，请1分钟后再试' }, { status: 429 });
    }
    if (!state || now >= state.resetAt) {
      rateLimitMap.set(userId, { count: 1, resetAt: now + WINDOW_MS });
    } else {
      state.count += 1;
    }

    const { newPassword, oldPassword, mode } = await request.json();

    if (mode === 'set') {
      // 初次设置二级密码
      if (!newPassword || typeof newPassword !== 'string' || newPassword.length < 4) {
        return NextResponse.json({ error: '密码至少4位' }, { status: 400 });
      }
      const hash = await hashPasswordServer(newPassword);
      const { error } = await supabaseAdmin
        .from('profiles')
        .update({ security_password_hash: hash })
        .eq('id', user.id);
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      return NextResponse.json({ success: true });
    }

    if (mode === 'update') {
      // 修改已有二级密码
      if (!oldPassword || !newPassword || typeof newPassword !== 'string' || newPassword.length < 4) {
        return NextResponse.json({ error: '所有字段必填，密码至少4位' }, { status: 400 });
      }
      const { data: profile } = await supabaseAdmin
        .from('profiles')
        .select('security_password_hash')
        .eq('id', user.id)
        .single();
      if (!profile?.security_password_hash) {
        return NextResponse.json({ error: '尚未设置二级密码' }, { status: 400 });
      }
      const oldHash = await hashPasswordServer(oldPassword);
      if (oldHash !== profile.security_password_hash) {
        return NextResponse.json({ error: '旧密码错误' }, { status: 403 });
      }
      const newHash = await hashPasswordServer(newPassword);
      const { error } = await supabaseAdmin
        .from('profiles')
        .update({ security_password_hash: newHash })
        .eq('id', user.id);
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      return NextResponse.json({ success: true });
    }

    return NextResponse.json({ error: '无效的操作模式' }, { status: 400 });
  } catch {
    return NextResponse.json({ error: '服务器错误' }, { status: 500 });
  }
}
