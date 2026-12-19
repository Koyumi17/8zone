import { createClient } from '@supabase/supabase-js';
import { checkRateLimit } from '@/lib/rate-limit';
import { NextResponse } from 'next/server';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!
);

export async function POST(request: Request) {
  try {
    // 持久化速率限制：同一 IP 每分钟最多 30 次搜索
    const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
    const { query } = await request.json();
    if (!query) {
      return NextResponse.json({ results: [] });
    }

    const searchTerm = query.trim();

    // 限流检查与三个表的搜索同时发出；作者通过外键内嵌在帖子结果里，不再单独查一轮。
    const [allowed, postsRes, downloadsRes, profilesRes] = await Promise.all([
      checkRateLimit('search', ip, 30, 60),
      supabase
        .from('forum_posts')
        .select('id, title, content, created_at, author:profiles!forum_posts_author_id_fkey(username)')
        .or(`title.ilike.%${searchTerm}%,content.ilike.%${searchTerm}%`)
        .eq('status', 'approved')
        .limit(20),
      supabase
        .from('downloads')
        .select('id, file_name, file_url, created_at')
        .ilike('file_name', `%${searchTerm}%`)
        .or('privacy_type.eq.public,privacy_type.is.null')
        .limit(20),
      supabase
        .from('profiles')
        .select('id, username, avatar_url, bio, created_at')
        .ilike('username', `%${searchTerm}%`)
        .limit(20),
    ]);
    if (!allowed) {
      return NextResponse.json({ error: '请求过于频繁，请1分钟后再试' }, { status: 429 });
    }

    // 构建统一结果
    const results = [
      ...(postsRes.data?.map((p: any) => ({
        id: `post-${p.id}`,
        type: 'post' as const,
        title: p.title,
        description: p.content?.slice(0, 100) + (p.content?.length > 100 ? '...' : ''),
        url: `/forum/${p.id}`,
        created_at: p.created_at,
        author: p.author?.username || '未知用户',
      })) || []),
      ...(downloadsRes.data?.map((d: any) => ({
        id: `download-${d.id}`,
        type: 'download' as const,
        title: d.file_name,
        description: '下载文件',
        url: d.file_url,
        created_at: d.created_at,
      })) || []),
      ...(profilesRes.data?.map((u: any) => ({
        id: `user-${u.id}`,
        type: 'user' as const,
        title: u.username,
        description: u.bio || '还没有填写简介',   // 实时读取简介
        url: `/profile/${u.id}`,
        created_at: u.created_at,
        avatar_url: u.avatar_url,
      })) || []),
    ].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

    return NextResponse.json({ results });
  } catch (error) {
    console.error('搜索失败:', error);
    return NextResponse.json({ error: '搜索服务暂时不可用' }, { status: 500 });
  }
}
