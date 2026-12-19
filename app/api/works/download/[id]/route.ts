import { NextResponse } from 'next/server';
import { getReader, privateCacheHeaders } from '@/lib/read-server';

export const dynamic = 'force-dynamic';

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id: rawId } = await params;
    const id = Number(rawId);
    if (!Number.isInteger(id) || id < 1 || id > 2147483647) {
      return NextResponse.json({ error: '无效的文件编号' }, { status: 400, headers: privateCacheHeaders });
    }
    const viewer = new URL(request.url).searchParams.get('viewer');
    const reader = await getReader(request);
    if (!reader.user || (viewer && reader.user.id !== viewer)) {
      return NextResponse.json({ error: '未认证' }, { status: 401, headers: privateCacheHeaders });
    }

    const { data, error } = await reader.supabase
      .from('downloads')
      .select('*')
      .eq('id', id)
      .eq('uploaded_by', reader.user.id)
      .maybeSingle();
    if (error) throw error;
    if (!data) {
      return NextResponse.json({ error: '文件不存在或不可见' }, { status: 404, headers: privateCacheHeaders });
    }
    return NextResponse.json({ download: data }, { headers: privateCacheHeaders });
  } catch (error) {
    console.error('下载作品加载失败:', error);
    return NextResponse.json({ error: '暂时无法加载作品' }, { status: 500, headers: privateCacheHeaders });
  }
}
