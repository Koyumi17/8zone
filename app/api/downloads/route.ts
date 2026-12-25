import { NextResponse } from 'next/server';
import { cachedRead, createReadClient, getReader, privateCacheHeaders, publicCacheHeaders } from '@/lib/read-server';
import {
  DOWNLOAD_LIST_SELECT,
  buildUploaderMap,
  normalizeDownloads,
  type DownloadRow,
  type DownloadTag,
} from '@/lib/downloads-data';

export const dynamic = 'force-dynamic';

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
      const userId = reader.user.id;
      const rolePromise = reader.supabase.from('profiles').select('role').eq('id', userId).maybeSingle();

      let query = reader.supabase
        .from('downloads')
        .select(DOWNLOAD_LIST_SELECT)
        .order('created_at', { ascending: false });

      if (filterStatus) {
        query = query.eq('status', filterStatus);
      } else {
        query = query.or(`privacy_type.is.null,privacy_type.eq.public,and(uploaded_by.eq.${userId})`);
      }

      // 先取回 RLS 允许的行，再按本人角色过滤；不必等角色查询回来才开始下载列表。
      const [{ data, error }, profilesResult, tagsResult, roleResult] = await Promise.all([
        query,
        reader.supabase.from('profiles').select('id, username, avatar_url'),
        reader.supabase.from('tags').select('*').order('name'),
        rolePromise,
      ]);
      if (error) throw error;
      if (tagsResult.error) throw tagsResult.error;
      if (roleResult.error) throw roleResult.error;
      const role = (roleResult.data as { role?: string | null } | null)?.role;
      const isReviewer = role === 'admin' || role === 'moderator';

      let rows = (data ?? []) as unknown as DownloadRow[];
      if (!filterStatus && !isReviewer) {
        rows = rows.filter(
          (row) => row.status === 'approved' || (row.uploaded_by === userId && row.status !== 'rejected'),
        );
      }

      const uploaderMap = buildUploaderMap(
        profilesResult.data as { id: string; username: string | null; avatar_url: string | null }[] | null,
      );
      const files = normalizeDownloads(rows, uploaderMap, userId);
      return NextResponse.json({ files, tags: tagsResult.data ?? [] }, { headers: privateCacheHeaders });
    }

    const files = await cachedRead('downloads:public:v1', 15_000, async () => {
      const supabase = createReadClient();
      const [{ data, error }, profilesResult, tagsResult] = await Promise.all([
        supabase
          .from('downloads')
          .select(DOWNLOAD_LIST_SELECT)
          .or('privacy_type.is.null,privacy_type.eq.public')
          .eq('status', 'approved')
          .order('created_at', { ascending: false }),
        supabase.from('profiles').select('id, username, avatar_url'),
        supabase.from('tags').select('*').order('name'),
      ]);
      if (error) throw error;
      if (tagsResult.error) throw tagsResult.error;

      const uploaderMap = buildUploaderMap(
        profilesResult.data as { id: string; username: string | null; avatar_url: string | null }[] | null,
      );
      return {
        files: normalizeDownloads((data ?? []) as unknown as DownloadRow[], uploaderMap, null),
        tags: (tagsResult.data ?? []) as DownloadTag[],
      };
    });
    return NextResponse.json(files, { headers: publicCacheHeaders(20, 120) });
  } catch (error) {
    console.error('下载列表加载失败:', error);
    return NextResponse.json({ error: '下载数据暂时不可用' }, { status: 500 });
  }
}
