import { NextResponse } from 'next/server';
import { getReader, privateCacheHeaders } from '@/lib/read-server';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const viewer = url.searchParams.get('viewer');
    const reader = await getReader(request);
    if (!reader.user || (viewer && reader.user.id !== viewer)) {
      return NextResponse.json({ error: '未认证' }, { status: 401, headers: privateCacheHeaders });
    }

    const [postsRes, downloadsRes] = await Promise.all([
      reader.supabase
        .from('forum_posts')
        .select('id, title, content, created_at, privacy_type, author_id')
        .eq('author_id', reader.user.id)
        .neq('status', 'rejected')
        .order('created_at', { ascending: false }),
      reader.supabase
        .from('downloads')
        .select('id, file_name, file_url, created_at, privacy_type, uploaded_by')
        .eq('uploaded_by', reader.user.id)
        .order('created_at', { ascending: false }),
    ]);
    if (postsRes.error) throw postsRes.error;
    if (downloadsRes.error) throw downloadsRes.error;

    return NextResponse.json(
      { posts: postsRes.data ?? [], downloads: downloadsRes.data ?? [] },
      { headers: privateCacheHeaders },
    );
  } catch (error) {
    console.error('我的作品加载失败:', error);
    return NextResponse.json({ error: '暂时无法加载作品' }, { status: 500, headers: privateCacheHeaders });
  }
}
