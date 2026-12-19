import { getSupabaseAdmin } from '@/lib/supabase-admin';
import { NextRequest, NextResponse } from 'next/server';
import { requireRole } from '@/lib/api-guard';
import { privateCacheHeaders } from '@/lib/read-server';

const supabaseAdmin = getSupabaseAdmin();

// GET — 黑名单列表（站长页面的初始读取）
export async function GET(request: Request) {
  try {
    const gate = await requireRole(request, ['admin']);
    if (!gate.ok) return gate.response;

    const { data, error } = await gate.reader.supabase
      .from('ip_blacklist')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) throw error;

    return NextResponse.json({ blacklist: data ?? [] }, { headers: privateCacheHeaders });
  } catch (error) {
    console.error('IP 黑名单读取失败:', error);
    return NextResponse.json({ error: '暂时无法加载黑名单' }, { status: 500, headers: privateCacheHeaders });
  }
}

/** 验证调用者是否为管理员 */
async function requireAdmin(request: NextRequest) {
  const authHeader = request.headers.get('authorization');
  if (!authHeader?.startsWith('Bearer ')) {
    return { error: '未认证', status: 401 };
  }
  const { data: { user }, error: authError } = await supabaseAdmin.auth.getUser(authHeader.slice(7));
  if (authError || !user) {
    return { error: '认证失败', status: 401 };
  }
  const { data: profile } = await supabaseAdmin.from('profiles').select('role').eq('id', user.id).single();
  if (profile?.role !== 'admin') {
    return { error: '无权限', status: 403 };
  }
  return { user };
}

// POST — 添加 IP 黑名单 + 同步地牢
export async function POST(req: NextRequest) {
  try {
    const adminCheck = await requireAdmin(req);
    if ('error' in adminCheck) {
      return NextResponse.json({ error: adminCheck.error }, { status: adminCheck.status });
    }

    const body = await req.json();
    const { ip, reason, punishment_type, punishment_result, admin_admonition, issued_by } = body;

    if (!ip?.trim()) {
      return NextResponse.json({ error: 'IP 不能为空' }, { status: 400 });
    }

    // 1. 插入 IP 黑名单
    const { error: blError } = await supabaseAdmin
      .from('ip_blacklist')
      .insert({ ip: ip.trim(), reason: reason?.trim() || null });

    if (blError) {
      return NextResponse.json({ error: blError.message }, { status: 500 });
    }

    // 2. 查找该 IP 对应的用户
    const { data: profiles } = await supabaseAdmin
      .from('profiles')
      .select('username, id')
      .eq('last_ip', ip.trim());

    // 3. 为每个匹配用户创建地牢公示
    if (profiles && profiles.length > 0 && punishment_result) {
      for (const p of profiles) {
        await supabaseAdmin.from('dungeon_punishments').insert({
          username: p.username,
          student_id: null,
          reason: reason?.trim() || 'IP 封禁',
          punishment_type: punishment_type || 'permanent_ban',
          punishment_result: punishment_result || '死刑',
          admin_admonition: admin_admonition?.trim() || null,
          issued_by: issued_by || '管理员',
        });
      }
    }

    return NextResponse.json({
      success: true,
      matched_users: profiles?.length || 0,
    });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

// DELETE — 移除 IP 黑名单
export async function DELETE(req: NextRequest) {
  try {
    const adminCheck = await requireAdmin(req);
    if ('error' in adminCheck) {
      return NextResponse.json({ error: adminCheck.error }, { status: adminCheck.status });
    }

    const body = await req.json();
    const { id } = body;

    if (!id) {
      return NextResponse.json({ error: 'id 不能为空' }, { status: 400 });
    }

    const { error } = await supabaseAdmin.from('ip_blacklist').delete().eq('id', id);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
