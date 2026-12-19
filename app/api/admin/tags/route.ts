import { NextResponse } from 'next/server';
import { requireRole } from '@/lib/api-guard';
import { privateCacheHeaders } from '@/lib/read-server';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const gate = await requireRole(request, ['admin']);
    if (!gate.ok) return gate.response;

    const supabase = gate.reader.supabase;
    const [tagsRes, requestsRes] = await Promise.all([
      supabase.from('tags').select('*').order('name'),
      supabase.from('tag_requests').select('*').order('created_at', { ascending: false }),
    ]);
    if (tagsRes.error) throw tagsRes.error;
    if (requestsRes.error) throw requestsRes.error;

    const requests = requestsRes.data ?? [];
    const names = new Map<string, string>();
    if (requests.length > 0) {
      const userIds = [...new Set(requests.map((r) => r.requested_by))];
      const { data: profiles, error } = await supabase
        .from('profiles')
        .select('id, username')
        .in('id', userIds);
      if (error) throw error;
      (profiles ?? []).forEach((p) => names.set(p.id, p.username ?? '未知'));
    }

    return NextResponse.json(
      { tags: tagsRes.data ?? [], requests: requests.map((r) => ({ ...r, requester_username: names.get(r.requested_by) || '未知' })) },
      { headers: privateCacheHeaders },
    );
  } catch (error) {
    console.error('管理标签读取失败:', error);
    return NextResponse.json({ error: '暂时无法加载标签' }, { status: 500, headers: privateCacheHeaders });
  }
}
