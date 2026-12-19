import { NextResponse } from 'next/server';
import { requireUser } from '@/lib/api-guard';
import { privateCacheHeaders } from '@/lib/read-server';

export const dynamic = 'force-dynamic';

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const gate = await requireUser(request);
    if (!gate.ok) return gate.response;
    const id = Number((await params).id);
    if (!Number.isInteger(id) || id < 1 || id > 2147483647) {
      return NextResponse.json({ error: '帖子不存在' }, { status: 404, headers: privateCacheHeaders });
    }

    const supabase = gate.reader.supabase;
    const [postRes, profilesRes, revsRes, tagsRes, boardsRes, postTagsRes] = await Promise.all([
      supabase.from('forum_posts').select('*').eq('id', id).maybeSingle(),
      supabase.from('profiles').select('id, username').order('username'),
      supabase.from('profiles').select('id, username').in('role', ['admin', 'moderator']),
      supabase.from('tags').select('*').order('name'),
      supabase.from('forum_boards').select('id, name, slug').order('display_order'),
      supabase.from('post_tags').select('tag_id').eq('post_id', id),
    ]);
    if (postRes.error) throw postRes.error;
    if (profilesRes.error) throw profilesRes.error;
    if (revsRes.error) throw revsRes.error;
    if (tagsRes.error) throw tagsRes.error;
    if (boardsRes.error) throw boardsRes.error;
    if (postTagsRes.error) throw postTagsRes.error;

    const post = postRes.data;
    if (!post) return NextResponse.json({ error: '帖子不存在' }, { status: 404, headers: privateCacheHeaders });
    if (post.author_id !== gate.reader.user!.id) {
      return NextResponse.json({ error: '无权编辑此帖子' }, { status: 403, headers: privateCacheHeaders });
    }

    return NextResponse.json(
      {
        post,
        allUsers: profilesRes.data ?? [],
        reviewers: revsRes.data ?? [],
        tags: tagsRes.data ?? [],
        boards: boardsRes.data ?? [],
        selectedTags: (postTagsRes.data ?? []).map((row) => row.tag_id),
      },
      { headers: privateCacheHeaders },
    );
  } catch (error) {
    console.error('编辑帖子数据读取失败:', error);
    return NextResponse.json({ error: '暂时无法加载帖子' }, { status: 500, headers: privateCacheHeaders });
  }
}
