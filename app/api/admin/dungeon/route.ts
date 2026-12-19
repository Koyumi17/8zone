import { NextResponse } from 'next/server';
import { requireRole } from '@/lib/api-guard';
import { privateCacheHeaders } from '@/lib/read-server';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const gate = await requireRole(request, ['admin']);
    if (!gate.ok) return gate.response;

    const { data, error } = await gate.reader.supabase
      .from('dungeon_punishments')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) throw error;

    return NextResponse.json({ punishments: data ?? [] }, { headers: privateCacheHeaders });
  } catch (error) {
    console.error('地牢管理数据读取失败:', error);
    return NextResponse.json({ error: '暂时无法加载处罚公示' }, { status: 500, headers: privateCacheHeaders });
  }
}
