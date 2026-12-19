import { NextResponse } from 'next/server';
import { requireRole } from '@/lib/api-guard';
import { privateCacheHeaders } from '@/lib/read-server';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const gate = await requireRole(request, ['admin']);
    if (!gate.ok) return gate.response;

    const supabase = gate.reader.supabase;
    const status = new URL(request.url).searchParams.get('status');
    let query = supabase.from('tag_requests').select('*').order('created_at', { ascending: false });
    if (status && status !== 'all') query = query.eq('status', status);
    const { data: requests, error } = await query;
    if (error) throw error;

    const reqs = requests ?? [];
    const names = new Map<string, string>();
    if (reqs.length > 0) {
      const userIds = [...new Set(reqs.map((r) => r.requested_by))];
      const { data: profiles, error: profilesError } = await supabase
        .from('profiles')
        .select('id, username')
        .in('id', userIds);
      if (profilesError) throw profilesError;
      (profiles ?? []).forEach((p) => names.set(p.id, p.username ?? '未知'));
    }

    return NextResponse.json(
      { requests: reqs.map((r) => ({ ...r, requester_username: names.get(r.requested_by) || '未知' })) },
      { headers: privateCacheHeaders },
    );
  } catch (error) {
    console.error('标签申请读取失败:', error);
    return NextResponse.json({ error: '暂时无法加载标签申请' }, { status: 500, headers: privateCacheHeaders });
  }
}
