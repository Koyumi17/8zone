import { getSupabaseAdmin } from '@/lib/supabase-admin';
import { NextResponse } from 'next/server';

/** 仅返回是否设置了二级密码 — 不暴露哈希值 */
export async function GET(request: Request) {
  try {
    const authHeader = request.headers.get('authorization');
    if (!authHeader?.startsWith('Bearer ')) {
      return NextResponse.json({ error: '未认证' }, { status: 401 });
    }

    const { data: { user }, error: authError } = await getSupabaseAdmin().auth.getUser(authHeader.slice(7));
    if (authError || !user) {
      return NextResponse.json({ error: '认证失败' }, { status: 401 });
    }

    const { data } = await getSupabaseAdmin()
      .from('profiles')
      .select('security_password_hash')
      .eq('id', user.id)
      .maybeSingle();

    return NextResponse.json({ hasPassword: !!data?.security_password_hash });
  } catch {
    return NextResponse.json({ error: '服务器错误' }, { status: 500 });
  }
}
