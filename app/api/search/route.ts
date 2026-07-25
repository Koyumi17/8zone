import { createClient } from '@supabase/supabase-js';
import { NextResponse } from 'next/server';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!
);

// 速率限制：同一 IP 每分钟最多 30 次搜索（per-instance，内存存储，重启清零）
const rateLimitMap = new Map<string, { count: number; resetAt: number }>();
const WINDOW_MS = 60_000;
const MAX_REQUESTS = 30;

export async function POST(request: Request) {
  try {
    // 速率限制
    const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
    const now = Date.now();
    const state = rateLimitMap.get(ip);
    if (state && now < state.resetAt && state.count >= MAX_REQUESTS) {
      return NextResponse.json({ error: '请求过于频繁，请1分钟后再试' }, { status: 429 });
    }
    if (!state || now >= state.resetAt) {
      rateLimitMap.set(ip, { count: 1, resetAt: now + WINDOW_MS });
    } else {
      state.count += 1;
    }
    // 定期清理
    if (rateLimitMap.size > 10000) {
      for (const [k, v] of rateLimitMap) {
        if (now >= v.resetAt) rateLimitMap.delete(k);
      }
    }

    const { query } = await request.json();
    if (!query) {
      return NextResponse.json({ results: [] });
    }

    const searchTerm = query.trim();

    // 并行搜索三个表
    const [postsRes, downloadsRes, profilesRes] = await Promise.all([
      supabase
        .from('forum_posts')
        .select('id, title, content, created_at, author_id')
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

    // 收集作者信息
    const authorIds = postsRes.data?.map((p: any) => p.author_id) || [];
    let authorMap = new Map<string, string>();
    if (authorIds.length > 0) {
      const { data: authors } = await supabase
        .from('profiles')
        .select('id, username')
        .in('id', authorIds);
      authors?.forEach((a: any) => authorMap.set(a.id, a.username));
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
        author: authorMap.get(p.author_id) || '未知用户',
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
        description: u.bio || '一名8班学生',   // 实时读取简介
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