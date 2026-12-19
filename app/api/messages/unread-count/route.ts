import { NextResponse } from 'next/server';
import { getReader, privateCacheHeaders } from '@/lib/read-server';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const viewer = url.searchParams.get('viewer');
    const reader = await getReader(request);
    if (!reader.user || (viewer && reader.user.id !== viewer)) {
      return NextResponse.json({ error: '未认证' }, { status: 401, headers: privateCacheHeaders });
    }

    const { count, error } = await reader.supabase
      .from('notifications')
      .select('*', { count: 'exact', head: true })
      .eq('recipient_id', reader.user.id)
      .eq('is_read', false);
    if (error) throw error;

    return NextResponse.json({ count: count ?? 0 }, { headers: privateCacheHeaders });
  } catch (error) {
    console.error('未读消息数加载失败:', error);
    return NextResponse.json({ error: '暂时无法加载未读消息数' }, { status: 500, headers: privateCacheHeaders });
  }
}
