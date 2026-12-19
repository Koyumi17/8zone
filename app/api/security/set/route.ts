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

    // 持久化速率限制：同一用户每分钟最多 5 次密码设置
    if (!(await checkRateLimit('security_set', user.id, 5, 60))) {
      return NextResponse.json({ error: '操作过于频繁，请1分钟后再试' }, { status: 429 });
    }

    const { newPassword, oldPassword, mode } = await request.json();

    if (mode === 'set') {
      // 初次设置二级密码
      if (!newPassword || typeof newPassword !== 'string' || newPassword.length < 4) {
        return NextResponse.json({ error: '密码至少4位' }, { status: 400 });
      }
      // 安全修复：已设置过二级密码时禁止直接覆盖，
      // 否则持有登录态者可用 set 重置密码，绕过二级验证
      const { data: existing } = await supabaseAdmin
        .from('profiles')
        .select('security_password_hash')
        .eq('id', user.id)
        .single();
      if (existing?.security_password_hash) {
        return NextResponse.json({ error: '已设置二级密码，请使用「修改密码」' }, { status: 409 });
      }
      const salt = generateSecuritySalt();
      const hash = await hashSecurityPassword(newPassword, salt);
      const { error } = await supabaseAdmin
        .from('profiles')
        .update({ security_password_hash: hash, security_password_salt: salt })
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
        .select('security_password_hash, security_password_salt')
        .eq('id', user.id)
        .single();
      if (!profile?.security_password_hash) {
        return NextResponse.json({ error: '尚未设置二级密码' }, { status: 400 });
      }
      const { valid } = await verifySecurityPassword(
        oldPassword,
        profile.security_password_hash,
        profile.security_password_salt ?? null,
      );
      if (!valid) {
        return NextResponse.json({ error: '旧密码错误' }, { status: 403 });
      }
      const newSalt = generateSecuritySalt();
      const newHash = await hashSecurityPassword(newPassword, newSalt);
      const { error } = await supabaseAdmin
        .from('profiles')
        .update({ security_password_hash: newHash, security_password_salt: newSalt })
        .eq('id', user.id);
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      return NextResponse.json({ success: true });
    }

    return NextResponse.json({ error: '无效的操作模式' }, { status: 400 });
  } catch {
    return NextResponse.json({ error: '服务器错误' }, { status: 500 });
  }
}
