import { NextResponse } from 'next/server';
import { cachedRead, createReadClient, getReader, privateCacheHeaders, publicCacheHeaders } from '@/lib/read-server';

export const dynamic = 'force-dynamic';

type Tag = { id: number; name: string; is_admin_only: boolean };

type DownloadRow = {
  id: number;
  file_name: string;
  file_url: string;
  created_at: string;
  status?: string;
  uploaded_by?: string;
  privacy_type?: string | null;
  download_count?: number;
  download_tags?: { tags?: Tag | null }[] | null;
  download_votes?: { vote_value: number; user_id: string }[] | null;
};

type DownloadFile = Omit<DownloadRow, 'download_tags' | 'download_votes'> & {
  uploader_name: string;
  uploader_avatar: string | null;
  tags: Tag[];
  score: number;
  user_vote: number | null;
};

function normalizeDownloads(
  rows: DownloadRow[],
  uploaderMap: Map<string, { username: string; avatar_url: string | null }>,
  userId: string | null,
): DownloadFile[] {
  return rows.map((row) => {
    const { download_tags, download_votes, ...file } = row;
    const votes = download_votes ?? [];
    return {
      ...file,
      uploader_name: (file.uploaded_by && uploaderMap.get(file.uploaded_by)?.username) || '未知用户',
      uploader_avatar: (file.uploaded_by && uploaderMap.get(file.uploaded_by)?.avatar_url) || null,
      tags: (download_tags ?? []).map((r) => r.tags).filter((tag): tag is Tag => Boolean(tag)),
      score: votes.reduce((sum, v) => sum + (v.vote_value || 0), 0),
      user_vote: userId ? votes.find((v) => v.user_id === userId)?.vote_value ?? null : null,
    };
  });
}

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const filterStatus = (url.searchParams.get('status') || '').trim();
    if (filterStatus && !['pending', 'approved', 'rejected'].includes(filterStatus)) {
      return NextResponse.json({ error: '无效的状态筛选' }, { status: 400 });
    }
    const viewer = url.searchParams.get('viewer');

    const reader = await getReader(request);
    if (viewer && reader.user?.id !== viewer) {
      return NextResponse.json({ error: '登录状态已失效，请刷新页面' }, { status: 401, headers: privateCacheHeaders });
    }
    if (filterStatus && !reader.user) {
      return NextResponse.json({ error: '未认证' }, { status: 401, headers: privateCacheHeaders });
    }

    if (reader.user) {
      const { data: profile } = await reader.supabase
        .from('profiles')
        .select('role')
        .eq('id', reader.user.id)
        .single();
      const role = (profile as { role?: string } | null)?.role;
      const isReviewer = role === 'admin' || role === 'moderator';

      let query = reader.supabase
        .from('downloads')
        .select('*, download_tags(tags(id, name, is_admin_only)), download_votes(vote_value, user_id)')
        .order('created_at', { ascending: false });

      if (filterStatus) {
        query = query.eq('status', filterStatus);
      } else {
        query = query.or(`privacy_type.is.null,privacy_type.eq.public,and(uploaded_by.eq.${reader.user.id})`);
        if (!isReviewer) {
          query = query.or(`status.eq.approved,and(uploaded_by.eq.${reader.user.id},status.neq.rejected)`);
        }
      }

      const [{ data, error }, profilesResult, tagsResult] = await Promise.all([
        query,
        reader.supabase.from('profiles').select('id, username, avatar_url'),
        reader.supabase.from('tags').select('*').order('name'),
      ]);
      if (error) throw error;
      if (tagsResult.error) throw tagsResult.error;

      const uploaderMap = new Map<string, { username: string; avatar_url: string | null }>();
      profilesResult.data?.forEach((p: { id: string; username: string; avatar_url: string | null }) =>
        uploaderMap.set(p.id, { username: p.username, avatar_url: p.avatar_url }),
      );
      const files = normalizeDownloads((data ?? []) as unknown as DownloadRow[], uploaderMap, reader.user.id);
      return NextResponse.json({ files, tags: tagsResult.data ?? [] }, { headers: privateCacheHeaders });
    }

    const files = await cachedRead('downloads:public:v1', 15_000, async () => {
      const supabase = createReadClient();
      const [{ data, error }, profilesResult, tagsResult] = await Promise.all([
        supabase
          .from('downloads')
          .select('*, download_tags(tags(id, name, is_admin_only)), download_votes(vote_value, user_id)')
          .or('privacy_type.is.null,privacy_type.eq.public')
          .eq('status', 'approved')
          .order('created_at', { ascending: false }),
        supabase.from('profiles').select('id, username, avatar_url'),
        supabase.from('tags').select('*').order('name'),
      ]);
      if (error) throw error;
      if (tagsResult.error) throw tagsResult.error;

      const uploaderMap = new Map<string, { username: string; avatar_url: string | null }>();
      profilesResult.data?.forEach((p: { id: string; username: string; avatar_url: string | null }) =>
        uploaderMap.set(p.id, { username: p.username, avatar_url: p.avatar_url }),
      );
      return {
        files: normalizeDownloads((data ?? []) as unknown as DownloadRow[], uploaderMap, null),
        tags: (tagsResult.data ?? []) as Tag[],
      };
    });
    return NextResponse.json(files, { headers: publicCacheHeaders(20, 120) });
  } catch (error) {
    console.error('下载列表加载失败:', error);
    return NextResponse.json({ error: '下载数据暂时不可用' }, { status: 500 });
  }
}
