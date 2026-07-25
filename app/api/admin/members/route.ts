import { getSupabaseAdmin } from '@/lib/supabase-admin';
import { NextRequest, NextResponse } from 'next/server';

const supabaseAdmin = getSupabaseAdmin();

// GET — 获取所有成员及其密钥前缀
export async function GET(req: NextRequest) {
  try {
    const authHeader = req.headers.get('authorization');
    if (!authHeader?.startsWith('Bearer ')) {
      return NextResponse.json({ error: '未认证' }, { status: 401 });
    }
    const { data: { user }, error: authError } = await supabaseAdmin.auth.getUser(authHeader.slice(7));
    if (authError || !user) {
      return NextResponse.json({ error: '认证失败' }, { status: 401 });
    }

    // 仅管理员可查看成员列表
    const { data: profile } = await supabaseAdmin
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .maybeSingle();

    if (!profile || profile.role !== 'admin') {
      return NextResponse.json({ error: '无权访问' }, { status: 403 });
    }

    // 获取所有 profiles
    const { data: profiles } = await supabaseAdmin
      .from('profiles')
      .select('id, username, role, created_at')
      .order('created_at', { ascending: false });

    if (!profiles || profiles.length === 0) {
      return NextResponse.json({ users: [] });
    }

    // 获取所有已绑定的密钥
    const userIds = profiles.map(p => p.id);
    const { data: keys } = await supabaseAdmin
      .from('user_access_keys')
      .select('used_by, key_value')
      .in('used_by', userIds);

    // 建立 userId → key_prefix 映射
    const keyMap = new Map<string, string>();
    keys?.forEach(k => {
      if (k.used_by && k.key_value) {
        keyMap.set(k.used_by, k.key_value.split('-')[0]);
      }
    });

    const users = profiles.map(p => ({
      id: p.id,
      username: p.username,
      role: p.role,
      created_at: p.created_at,
      key_prefix: keyMap.get(p.id) || null,
    }));

    return NextResponse.json({ users });
  } catch (e: any) {
    return NextResponse.json({ error: '服务器错误' }, { status: 500 });
  }
}
