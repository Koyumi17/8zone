import { getSupabaseAdmin } from '@/lib/supabase-admin';
import { generateSecuritySalt, hashSecurityPassword, verifySecurityPassword } from '@/lib/security-password';
import { checkRateLimit } from '@/lib/rate-limit';
import { NextResponse } from 'next/server';

const supabaseAdmin = getSupabaseAdmin();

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

    // 持久化速率限制：同一用户每分钟最多 10 次验证
    if (!(await checkRateLimit('security_verify', user.id, 10, 60))) {
      return NextResponse.json({ error: '验证过于频繁，请1分钟后再试' }, { status: 429 });
    }

    const { password } = await request.json();
    if (!password || typeof password !== 'string') {
      return NextResponse.json({ error: '密码不能为空' }, { status: 400 });
    }

    const { data: profile, error } = await supabaseAdmin
      .from('profiles')
      .select('security_password_hash, security_password_salt')
      .eq('id', user.id)
      .single();

    if (error || !profile) {
      return NextResponse.json({ error: '用户资料不存在' }, { status: 404 });
    }

    if (!profile.security_password_hash) {
      // 未设置二级密码 — 直接通过
      return NextResponse.json({ verified: true });
    }

    const { valid, legacy } = await verifySecurityPassword(
      password,
      profile.security_password_hash,
      profile.security_password_salt ?? null,
    );
    if (!valid) {
      return NextResponse.json({ verified: false, error: '密码错误' });
    }

    // 旧数据（全局盐）校验通过后，后台升级为每用户盐
    if (legacy) {
      const newSalt = generateSecuritySalt();
      const newHash = await hashSecurityPassword(password, newSalt);
      await supabaseAdmin
        .from('profiles')
        .update({ security_password_hash: newHash, security_password_salt: newSalt })
        .eq('id', user.id);
    }

    return NextResponse.json({ verified: true });
  } catch {
    return NextResponse.json({ error: '服务器错误' }, { status: 500 });
  }
}
