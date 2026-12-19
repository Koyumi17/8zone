import { NextResponse } from 'next/server';
import { getReader, privateCacheHeaders } from '@/lib/read-server';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const viewer = new URL(request.url).searchParams.get('viewer');
    const reader = await getReader(request);
    if (!reader.user || (viewer && reader.user.id !== viewer)) {
      return NextResponse.json({ error: '未认证' }, { status: 401, headers: privateCacheHeaders });
    }

    const { data, error } = await reader.supabase
      .from('notifications')
      .select('*')
      .eq('recipient_id', reader.user.id)
      .order('created_at', { ascending: false });
    if (error) throw error;
    return NextResponse.json({ notifications: data ?? [] }, { headers: privateCacheHeaders });
  } catch (error) {
    console.error('消息加载失败:', error);
    return NextResponse.json({ error: '暂时无法加载消息' }, { status: 500, headers: privateCacheHeaders });
  }
}
