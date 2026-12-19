import { NextResponse } from 'next/server';
import { cachedRead, createReadClient, publicCacheHeaders } from '@/lib/read-server';

export const dynamic = 'force-dynamic';

type Tag = { id: number; name: string; is_admin_only: boolean };

type FeedItem = {
  type: 'post' | 'download';
  id: number;
  title?: string;
  content?: string;
  file_name?: string;
  file_url?: string;
  created_at: string;
  author_username?: string;
  score?: number;
  privacy_type?: string;
  tags?: Tag[];
};

type PostRow = {
  id: number;
  title: string | null;
  content: string | null;
  created_at: string;
  privacy_type?: string | null;
  author?: { username?: string | null } | null;
  post_tags?: { tags?: Tag | null }[] | null;
  post_votes?: { vote_value: number }[] | null;
};

type DownloadRow = {
  id: number;
  file_name: string | null;
  file_url: string | null;
  created_at: string;
  download_tags?: { tags?: Tag | null }[] | null;
};

function tagsOf(rows: { tags?: Tag | null }[] | null | undefined): Tag[] {
  return (rows ?? []).map((row) => row.tags).filter((tag): tag is Tag => Boolean(tag));
}

async function loadHomeData() {
  const supabase = createReadClient();

  // 帖子、作者、标签、票数一次取回；下载列表与它并行。
  const [postsRes, downloadsRes] = await Promise.all([
    supabase
      .from('forum_posts')
      .select('id, title, content, created_at, privacy_type, author:profiles!forum_posts_author_id_fkey(username), post_tags(tags(id, name, is_admin_only)), post_votes(vote_value)')
      .eq('status', 'approved')
      .in('privacy_type', ['public', 'key_protected'])
      .order('created_at', { ascending: false })
      .limit(100),
    supabase
      .from('downloads')
      .select('id, file_name, file_url, created_at, download_tags(tags(id, name, is_admin_only))')
      .order('created_at', { ascending: false })
      .limit(6),
  ]);
  if (postsRes.error) throw postsRes.error;
  if (downloadsRes.error) throw downloadsRes.error;

  const posts = (postsRes.data ?? []) as unknown as PostRow[];
  const downloads = (downloadsRes.data ?? []) as unknown as DownloadRow[];

  const allPosts: FeedItem[] = posts.map((p) => ({
    type: 'post',
    id: p.id,
    title: p.title ?? undefined,
    content: p.content ?? undefined,
    created_at: p.created_at,
    author_username: p.author?.username ?? '未知用户',
    privacy_type: p.privacy_type ?? undefined,
    tags: tagsOf(p.post_tags),
    score: (p.post_votes ?? []).reduce((sum, vote) => sum + vote.vote_value, 0),
  }));
  const recentDownloads: FeedItem[] = downloads.map((d) => ({
    type: 'download',
    id: d.id,
    file_name: d.file_name ?? undefined,
    file_url: d.file_url ?? undefined,
    created_at: d.created_at,
    tags: tagsOf(d.download_tags),
  }));

  const recentItems = [...allPosts, ...recentDownloads]
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    .slice(0, 6);
  const hotItems = [...allPosts]
    .sort((a, b) => (b.score ?? 0) - (a.score ?? 0))
    .slice(0, 3);

  return { recentItems, hotItems };
}

export async function GET() {
  try {
    const data = await cachedRead('home:v1', 15_000, loadHomeData);
    return NextResponse.json(data, { headers: publicCacheHeaders(20, 120) });
  } catch (error) {
    console.error('首页数据加载失败:', error);
    return NextResponse.json({ error: '首页数据暂时不可用' }, { status: 500 });
  }
}
