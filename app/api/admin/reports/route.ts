import { NextResponse } from 'next/server';
import { requireRole } from '@/lib/api-guard';
import { privateCacheHeaders } from '@/lib/read-server';

export const dynamic = 'force-dynamic';

type ReportRow = {
  id: number;
  target_type: string;
  target_id: string;
  reporter_id: string;
  reason: string;
  status: string;
  created_at: string;
  resolution_note?: string | null;
};
type PostRef = { id: number; author_id: string };
type CommentRef = { id: number; author_id: string };

export async function GET(request: Request) {
  try {
    const gate = await requireRole(request, ['admin', 'moderator']);
    if (!gate.ok) return gate.response;

    const supabase = gate.reader.supabase;
    const { data, error } = await supabase.from('reports').select('*').order('created_at', { ascending: false });
    if (error) throw error;
    const reps = (data ?? []) as ReportRow[];
    if (reps.length === 0) return NextResponse.json({ reports: [] }, { headers: privateCacheHeaders });

    const allUserIds = new Set<string>();
    reps.forEach((r) => {
      allUserIds.add(r.reporter_id);
      if (r.target_type === 'user') allUserIds.add(r.target_id);
    });
    const postIds = reps.filter((r) => r.target_type === 'post').map((r) => r.target_id);
    const commentIds = reps.filter((r) => r.target_type === 'comment').map((r) => r.target_id);
    const [postsRes, commentsRes] = await Promise.all([
      postIds.length > 0
        ? supabase.from('forum_posts').select('id, author_id').in('id', postIds)
        : Promise.resolve({ data: [] as PostRef[], error: null }),
      commentIds.length > 0
        ? supabase.from('post_comments').select('id, author_id').in('id', commentIds)
        : Promise.resolve({ data: [] as CommentRef[], error: null }),
    ]);
    if (postsRes.error) throw postsRes.error;
    if (commentsRes.error) throw commentsRes.error;

    const postAuthorMap = new Map<string, string>();
    (postsRes.data ?? []).forEach((p) => { postAuthorMap.set(String(p.id), p.author_id); allUserIds.add(p.author_id); });
    const commentAuthorMap = new Map<string, string>();
    (commentsRes.data ?? []).forEach((c) => { commentAuthorMap.set(String(c.id), c.author_id); allUserIds.add(c.author_id); });

    const userIds = [...allUserIds];
    const { data: profiles, error: profilesError } = userIds.length > 0
      ? await supabase.from('profiles').select('id, username').in('id', userIds)
      : { data: [] as { id: string; username: string | null }[], error: null };
    if (profilesError) throw profilesError;
    const usernames = new Map<string, string>();
    (profiles ?? []).forEach((p) => usernames.set(p.id, p.username ?? '未知'));

    const reports = reps.map((r) => {
      let targetUsername = '';
      let targetLink = '';
      let targetOwnerId = '';
      if (r.target_type === 'user') {
        targetUsername = usernames.get(r.target_id) || '未知';
        targetLink = `/profile/${r.target_id}`;
        targetOwnerId = r.target_id;
      } else if (r.target_type === 'post') {
        const authorId = postAuthorMap.get(r.target_id) || '';
        targetUsername = authorId ? `${usernames.get(authorId) || '未知'} 的帖子` : '帖子';
        targetLink = `/forum/${r.target_id}`;
        targetOwnerId = authorId;
      } else if (r.target_type === 'comment') {
        const authorId = commentAuthorMap.get(r.target_id) || '';
        targetUsername = authorId ? `${usernames.get(authorId) || '未知'} 的评论` : '评论';
        targetLink = `/forum/${r.target_id.split('-')[0] || ''}`;
        targetOwnerId = authorId;
      }
      return {
        ...r,
        reporter_username: usernames.get(r.reporter_id) || '未知',
        target_username: targetUsername,
        target_link: targetLink,
        target_owner_id: targetOwnerId,
      };
    });

    return NextResponse.json({ reports }, { headers: privateCacheHeaders });
  } catch (error) {
    console.error('举报数据读取失败:', error);
    return NextResponse.json({ error: '暂时无法加载举报' }, { status: 500, headers: privateCacheHeaders });
  }
}
