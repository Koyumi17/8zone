import { NextResponse } from 'next/server';
import { requireRole } from '@/lib/api-guard';
import { privateCacheHeaders } from '@/lib/read-server';

export const dynamic = 'force-dynamic';

type ReviewTag = { id: number; name: string; is_admin_only: boolean };

export async function GET(request: Request) {
  try {
    const gate = await requireRole(request, ['admin', 'moderator']);
    if (!gate.ok) return gate.response;

    const supabase = gate.reader.supabase;
    const userId = gate.reader.user!.id;
    const { data, error } = await supabase
      .from('forum_posts')
      .select('id, title, content, created_at, author_id, reviewer_id, privacy_type, access_key, board_id')
      .eq('status', 'pending')
      .order('created_at', { ascending: false });
    if (error) throw error;

    const filtered = (data ?? []).filter((p) => !p.reviewer_id || p.reviewer_id === userId);
    const allUserIds = [...new Set([...filtered.map((p) => p.author_id), ...filtered.map((p) => p.reviewer_id).filter(Boolean)])];
    const postIds = filtered.map((p) => p.id);

    const [profilesRes, boardsRes, tagsRes] = await Promise.all([
      allUserIds.length > 0
        ? supabase.from('profiles').select('id, username').in('id', allUserIds as string[])
        : Promise.resolve({ data: [] as { id: string; username: string | null }[], error: null }),
      supabase.from('forum_boards').select('id, name, slug'),
      postIds.length > 0
        ? supabase.from('post_tags').select('post_id, tag_id, tags!inner(id, name, is_admin_only)').in('post_id', postIds)
        : Promise.resolve({ data: [] as { post_id: number; tags: ReviewTag | null }[], error: null }),
    ]);
    if (profilesRes.error) throw profilesRes.error;
    if (boardsRes.error) throw boardsRes.error;
    if (tagsRes.error) throw tagsRes.error;

    const usernameMap = new Map<string, string>();
    (profilesRes.data ?? []).forEach((p) => usernameMap.set(p.id, p.username ?? '未知'));
    const boardMap = new Map<number, string>();
    (boardsRes.data ?? []).forEach((b) => boardMap.set(b.id, b.name));
    const tagMap = new Map<number, ReviewTag[]>();
    (tagsRes.data ?? []).forEach((r: any) => {
      if (!r.tags) return;
      const list = tagMap.get(r.post_id) ?? [];
      list.push(r.tags);
      tagMap.set(r.post_id, list);
    });

    return NextResponse.json(
      {
        posts: filtered.map((p) => ({
          ...p,
          author_username: usernameMap.get(p.author_id) || '未知用户',
          reviewer_username: p.reviewer_id ? usernameMap.get(p.reviewer_id) || '未知' : undefined,
          board_name: p.board_id ? boardMap.get(p.board_id) : undefined,
          tags: tagMap.get(p.id) || [],
        })),
      },
      { headers: privateCacheHeaders },
    );
  } catch (error) {
    console.error('待审核帖子读取失败:', error);
    return NextResponse.json({ error: '暂时无法加载待审核内容' }, { status: 500, headers: privateCacheHeaders });
  }
}
