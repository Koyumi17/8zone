import { NextResponse } from 'next/server';
import { cachedRead, createReadClient, publicCacheHeaders } from '@/lib/read-server';

export const dynamic = 'force-dynamic';

async function loadAnnouncement(id: number) {
  const supabase = createReadClient();
  const [announcementRes, commentsRes] = await Promise.all([
    supabase.from('site_announcements').select('*').eq('id', id).maybeSingle(),
    supabase.from('announcement_comments').select('*').eq('announcement_id', id).order('created_at', { ascending: true }),
  ]);
  if (announcementRes.error) throw announcementRes.error;
  if (commentsRes.error) throw commentsRes.error;
  if (!announcementRes.data) return null;

  const comments = commentsRes.data ?? [];
  const authorIds = [...new Set([announcementRes.data.author_id, ...comments.map((c) => c.author_id as string)])];
  const profilesRes = await supabase.from('profiles').select('id, username').in('id', authorIds);
  if (profilesRes.error) throw profilesRes.error;
  const names = new Map<string, string>();
  (profilesRes.data ?? []).forEach((p: { id: string; username: string }) => names.set(p.id, p.username));

  return {
    announcement: { ...announcementRes.data, author_username: names.get(announcementRes.data.author_id) || '未知用户' },
    comments: comments.map((c) => ({ ...c, author_username: names.get(c.author_id) || '未知用户' })),
  };
}

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id: rawId } = await params;
    const id = Number(rawId);
    if (!Number.isInteger(id) || id < 1 || id > 2147483647) {
      return NextResponse.json({ error: '无效的公告编号' }, { status: 400 });
    }
    const fresh = new URL(request.url).searchParams.get('fresh') === '1';
    const data = fresh
      ? await loadAnnouncement(id)
      : await cachedRead(`announcement:v1:${id}`, 15_000, () => loadAnnouncement(id));
    if (!data) return NextResponse.json({ error: '公告不存在' }, { status: 404 });
    return NextResponse.json(data, { headers: publicCacheHeaders(20, 120) });
  } catch (error) {
    console.error('公告加载失败:', error);
    return NextResponse.json({ error: '暂时无法加载公告' }, { status: 500 });
  }
}
