import { createClient } from '@supabase/supabase-js';
import { NextRequest, NextResponse } from 'next/server';

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

/** 验证调用者是否为站长 */
async function requireWebmaster(request: NextRequest) {
  const authHeader = request.headers.get('authorization');
  if (!authHeader?.startsWith('Bearer ')) {
    return { error: '未认证', status: 401 };
  }
  const { data: { user }, error: authError } = await supabaseAdmin.auth.getUser(authHeader.slice(7));
  if (authError || !user) {
    return { error: '认证失败', status: 401 };
  }
  const { data: profile } = await supabaseAdmin.from('profiles').select('username, role').eq('id', user.id).single();
  if (profile?.role !== 'admin' || profile?.username !== (process.env.WEBMASTER_USERNAME || 'Admin Kino')) {
    return { error: '仅站长可修改角色', status: 403 };
  }
  return { user, profile };
}

// PUT — 修改用户角色
export async function PUT(req: NextRequest) {
  try {
    const adminCheck = await requireWebmaster(req);
    if ('error' in adminCheck) {
      return NextResponse.json({ error: adminCheck.error }, { status: adminCheck.status });
    }

    const { userId, role } = await req.json();
    if (!userId || !role) {
      return NextResponse.json({ error: 'userId 和 role 不能为空' }, { status: 400 });
    }
    if (!['user', 'moderator', 'admin'].includes(role)) {
      return NextResponse.json({ error: '无效的角色' }, { status: 400 });
    }

    // 不能改自己的角色
    if (userId === adminCheck.user.id) {
      return NextResponse.json({ error: '不能修改自己的角色' }, { status: 400 });
    }

    // 不能改站长的角色
    const { data: target } = await supabaseAdmin.from('profiles').select('username').eq('id', userId).single();
    if (target?.username === (process.env.WEBMASTER_USERNAME || 'Admin Kino')) {
      return NextResponse.json({ error: '不能修改站长的角色' }, { status: 400 });
    }

    const { error } = await supabaseAdmin
      .from('profiles')
      .update({ role })
      .eq('id', userId);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch (e: any) {
    return NextResponse.json({ error: '服务器错误' }, { status: 500 });
  }
}
