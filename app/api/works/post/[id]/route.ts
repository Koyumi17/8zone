import { NextResponse } from 'next/server';
import { getReader, privateCacheHeaders } from '@/lib/read-server';

export const dynamic = 'force-dynamic';

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id: rawId } = await params;
    const id = Number(rawId);
    if (!Number.isInteger(id) || id < 1 || id > 2147483647) {
      return NextResponse.json({ error: '无效的帖子编号' }, { status: 400, headers: privateCacheHeaders });
    }
    const viewer = new URL(request.url).searchParams.get('viewer');
    const reader = await getReader(request);
    if (!reader.user || (viewer && reader.user.id !== viewer)) {
      return NextResponse.json({ error: '未认证' }, { status: 401, headers: privateCacheHeaders });
    }

    const [postRes, votesRes] = await Promise.all([
      reader.supabase.from('forum_posts').select('*').eq('id', id).eq('author_id', reader.user.id).maybeSingle(),
      reader.supabase.from('post_votes').select('vote_value').eq('post_id', id),
    ]);
    if (postRes.error) throw postRes.error;
    if (!postRes.data) {
      return NextResponse.json({ error: '作品不存在或不可见' }, { status: 404, headers: privateCacheHeaders });
    }
    const votes = votesRes.error ? [] : votesRes.data ?? [];
    return NextResponse.json({ post: postRes.data, votes }, { headers: privateCacheHeaders });
  } catch (error) {
    console.error('作品加载失败:', error);
    return NextResponse.json({ error: '暂时无法加载作品' }, { status: 500, headers: privateCacheHeaders });
  }
}
