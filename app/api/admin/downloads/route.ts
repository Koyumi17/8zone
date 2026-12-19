import { NextResponse } from 'next/server';
import { requireRole } from '@/lib/api-guard';
import { privateCacheHeaders } from '@/lib/read-server';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const gate = await requireRole(request, ['admin']);
    if (!gate.ok) return gate.response;

    const supabase = gate.reader.supabase;
    const [pendingRes, tagsRes] = await Promise.all([
      supabase.from('downloads').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
      supabase.from('tags').select('*').order('name'),
    ]);
    if (pendingRes.error) throw pendingRes.error;
    if (tagsRes.error) throw tagsRes.error;

    return NextResponse.json(
      { pendingCount: pendingRes.count ?? 0, tags: tagsRes.data ?? [] },
      { headers: privateCacheHeaders },
    );
  } catch (error) {
    console.error('下载管理数据读取失败:', error);
    return NextResponse.json({ error: '暂时无法加载下载管理数据' }, { status: 500, headers: privateCacheHeaders });
  }
}
