import { getSupabaseAdmin } from '@/lib/supabase-admin';
import { verifySecurityPassword } from '@/lib/security-password';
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

    // 独立验证二级安全密码（不依赖前端）
    const body = await request.json();
    const securityPassword = body?.security_password;

    // 查询用户是否设置了二级密码
    const { data: profile } = await supabaseAdmin
      .from('profiles')
      .select('security_password_hash, security_password_salt')
      .eq('id', user.id)
      .single();

    if (profile?.security_password_hash) {
      // 用户设置了二级密码 → 必须提供正确密码
      if (!securityPassword) {
        return NextResponse.json({ error: '需要二级安全密码验证' }, { status: 403 });
      }
      const { valid } = await verifySecurityPassword(
        securityPassword,
        profile.security_password_hash,
        profile.security_password_salt ?? null,
      );
      if (!valid) {
        return NextResponse.json({ error: '二级安全密码错误' }, { status: 403 });
      }
    }

    // 删除用户数据
    await supabaseAdmin.from('notifications').delete().eq('recipient_id', user.id);
    await supabaseAdmin.from('comment_votes').delete().eq('user_id', user.id);
    await supabaseAdmin.from('post_votes').delete().eq('user_id', user.id);
    await supabaseAdmin.from('post_comments').delete().eq('author_id', user.id);
    await supabaseAdmin.from('forum_posts').delete().eq('author_id', user.id);
    await supabaseAdmin.from('downloads').delete().eq('uploaded_by', user.id);
    await supabaseAdmin.from('profiles').delete().eq('id', user.id);
    await supabaseAdmin.from('user_access_keys').update({ used_by: null, claimed_at: null }).eq('used_by', user.id);
    await supabaseAdmin.auth.admin.deleteUser(user.id);

    return NextResponse.json({ success: true });
  } catch (e) {
    console.error('注销账户失败:', e);
    return NextResponse.json({ error: '服务器错误' }, { status: 500 });
  }
}
