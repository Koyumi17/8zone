import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

// 速率限制：同一用户每分钟最多 10 次验证
const rateLimitMap = new Map<string, { count: number; resetAt: number }>();
const WINDOW_MS = 60_000;
const MAX_REQUESTS = 10;

async function hashPasswordServer(password: string): Promise<string> {
  const salt = process.env.SECURITY_SALT!;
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
      return NextResponse.json({ error: '验证过于频繁，请1分钟后再试' }, { status: 429 });
    }
    if (!state || now >= state.resetAt) {
      rateLimitMap.set(userId, { count: 1, resetAt: now + WINDOW_MS });
    } else {
      state.count += 1;
    }
    if (rateLimitMap.size > 10000) {
      for (const [k, v] of rateLimitMap) {
        if (now >= v.resetAt) rateLimitMap.delete(k);
      }
    }

    const { password } = await request.json();
    if (!password || typeof password !== 'string') {
      return NextResponse.json({ error: '密码不能为空' }, { status: 400 });
    }

    const { data: profile, error } = await supabaseAdmin
      .from('profiles')
      .select('security_password_hash')
      .eq('id', user.id)
      .single();

    if (error || !profile) {
      return NextResponse.json({ error: '用户资料不存在' }, { status: 404 });
    }

    if (!profile.security_password_hash) {
      // 未设置二级密码 — 直接通过
      return NextResponse.json({ verified: true });
    }

    const inputHash = await hashPasswordServer(password);
    if (inputHash !== profile.security_password_hash) {
      return NextResponse.json({ verified: false, error: '密码错误' });
    }

    return NextResponse.json({ verified: true });
  } catch {
    return NextResponse.json({ error: '服务器错误' }, { status: 500 });
  }
}
