import { NextResponse } from 'next/server';
import { requireRole } from '@/lib/api-guard';
import { privateCacheHeaders } from '@/lib/read-server';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const gate = await requireRole(request, ['admin']);
    if (!gate.ok) return gate.response;

    const supabase = gate.reader.supabase;
    const [pRes, bRes, uRes] = await Promise.all([
      supabase.from('dungeon_punishments').select('*').order('created_at', { ascending: false }),
      supabase.from('ip_blacklist').select('*').order('created_at', { ascending: false }),
      supabase.from('profiles').select('id, username').order('username'),
    ]);
    if (pRes.error) throw pRes.error;
    if (bRes.error) throw bRes.error;
    if (uRes.error) throw uRes.error;

    return NextResponse.json(
      { punishments: pRes.data ?? [], blacklist: bRes.data ?? [], allUsers: uRes.data ?? [] },
      { headers: privateCacheHeaders },
    );
  } catch (error) {
    console.error('处罚管理数据读取失败:', error);
    return NextResponse.json({ error: '暂时无法加载处罚数据' }, { status: 500, headers: privateCacheHeaders });
  }
}
