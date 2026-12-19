import { NextResponse } from 'next/server';
import { getReader, privateCacheHeaders } from '@/lib/read-server';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const viewer = new URL(request.url).searchParams.get('viewer');
    const reader = await getReader(request);
    if (!reader.user || (viewer && reader.user.id !== viewer)) {
      return NextResponse.json({ error: '未认证' }, { status: 401, headers: privateCacheHeaders });
    }

    const [revRes, usersRes, tagsRes, boardsRes] = await Promise.all([
      reader.supabase.from('profiles').select('id, username').in('role', ['admin', 'moderator']),
      reader.supabase.from('profiles').select('id, username').order('username'),
      reader.supabase.from('tags').select('*').order('name'),
      reader.supabase.from('forum_boards').select('id, name, slug').order('display_order'),
    ]);
    for (const res of [revRes, usersRes, tagsRes, boardsRes]) {
      if (res.error) throw res.error;
    }

    return NextResponse.json(
      {
        reviewers: revRes.data ?? [],
        users: usersRes.data ?? [],
        tags: tagsRes.data ?? [],
        boards: boardsRes.data ?? [],
      },
      { headers: privateCacheHeaders },
    );
  } catch (error) {
    console.error('发帖选项加载失败:', error);
    return NextResponse.json({ error: '暂时无法加载发帖选项' }, { status: 500, headers: privateCacheHeaders });
  }
}
