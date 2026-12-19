import { NextResponse } from 'next/server';
import { cachedRead, createReadClient, publicCacheHeaders } from '@/lib/read-server';

export const dynamic = 'force-dynamic';

async function loadDungeon(pinnedOnly: boolean) {
  const supabase = createReadClient();
  let query = supabase.from('dungeon_punishments').select('*');
  if (pinnedOnly) query = query.eq('is_pinned', true);
  query = query.order('is_pinned', { ascending: false }).order('created_at', { ascending: false });

  const [punishmentsRes, announcementsRes] = await Promise.all([
    query,
    pinnedOnly
      ? supabase.from('site_announcements').select('*').order('created_at', { ascending: false })
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (punishmentsRes.error) throw punishmentsRes.error;
  if (announcementsRes.error) throw announcementsRes.error;

  return {
    punishments: punishmentsRes.data ?? [],
    announcements: (announcementsRes.data ?? []).map((a) => ({ ...a, _type: 'announcement' as const })),
  };
}

export async function GET(request: Request) {
  try {
    const pinnedOnly = new URL(request.url).searchParams.get('pinned') === 'true';
    const data = await cachedRead(`dungeon:v1:${pinnedOnly ? 'pinned' : 'all'}`, 20_000, () => loadDungeon(pinnedOnly));
    return NextResponse.json(data, { headers: publicCacheHeaders(20, 120) });
  } catch (error) {
    console.error('地牢数据加载失败:', error);
    return NextResponse.json({ error: '暂时无法加载地牢数据' }, { status: 500 });
  }
}
