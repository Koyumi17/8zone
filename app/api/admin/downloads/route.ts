import { NextResponse } from 'next/server';
import { getReader, privateCacheHeaders } from '@/lib/read-server';
import {
  DOWNLOAD_LIST_SELECT,
  buildUploaderMap,
  normalizeDownloads,
  type DownloadRow,
} from '@/lib/downloads-data';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const reader = await getReader(request);
    if (!reader.user) {
      return NextResponse.json({ error: '未认证' }, { status: 401, headers: privateCacheHeaders });
    }
    const userId = reader.user.id;
    const supabase = reader.supabase;
    const allQuery = supabase
      .from('downloads')
      .select(DOWNLOAD_LIST_SELECT)
      .or(`privacy_type.is.null,privacy_type.eq.public,and(uploaded_by.eq.${userId})`)
      .order('created_at', { ascending: false });

    // 管理员页需要的待审核、全部列表、标签和上传者一次并行取回，避免三个私有接口各等一轮。
    const [roleRes, pendingRes, allRes, profilesRes, tagsRes] = await Promise.all([
      supabase.from('profiles').select('role').eq('id', userId).maybeSingle(),
      supabase.from('downloads').select(DOWNLOAD_LIST_SELECT).eq('status', 'pending').order('created_at', { ascending: false }),
      allQuery,
      supabase.from('profiles').select('id, username, avatar_url'),
      supabase.from('tags').select('*').order('name'),
    ]);
    if (roleRes.error) throw roleRes.error;
    if ((roleRes.data as { role?: string | null } | null)?.role !== 'admin') {
      return NextResponse.json({ error: '无权限' }, { status: 403, headers: privateCacheHeaders });
    }
    if (pendingRes.error) throw pendingRes.error;
    if (allRes.error) throw allRes.error;
    if (profilesRes.error) throw profilesRes.error;
    if (tagsRes.error) throw tagsRes.error;

    const uploaderMap = buildUploaderMap(
      profilesRes.data as { id: string; username: string | null; avatar_url: string | null }[] | null,
    );
    const pendingRows = (pendingRes.data ?? []) as unknown as DownloadRow[];
    const allRows = (allRes.data ?? []) as unknown as DownloadRow[];

    return NextResponse.json(
      {
        pendingCount: pendingRows.length,
        tags: tagsRes.data ?? [],
        pendingFiles: normalizeDownloads(pendingRows, uploaderMap, userId),
        allFiles: normalizeDownloads(allRows, uploaderMap, userId),
      },
      { headers: privateCacheHeaders },
    );
  } catch (error) {
    console.error('下载管理数据读取失败:', error);
    return NextResponse.json({ error: '暂时无法加载下载管理数据' }, { status: 500, headers: privateCacheHeaders });
  }
}
