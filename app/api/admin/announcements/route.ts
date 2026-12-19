import { NextResponse } from 'next/server';
import { requireRole } from '@/lib/api-guard';
import { privateCacheHeaders } from '@/lib/read-server';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const gate = await requireRole(request, ['admin']);
    if (!gate.ok) return gate.response;

    const { data, error } = await gate.reader.supabase
      .from('site_announcements')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) throw error;

    return NextResponse.json({ announcements: data ?? [] }, { headers: privateCacheHeaders });
  } catch (error) {
    console.error('管理公告读取失败:', error);
    return NextResponse.json({ error: '暂时无法加载公告' }, { status: 500, headers: privateCacheHeaders });
  }
}
