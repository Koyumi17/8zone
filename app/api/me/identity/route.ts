import { NextResponse } from 'next/server';
import { getReader, privateCacheHeaders } from '@/lib/read-server';

export const dynamic = 'force-dynamic';

/** 登录用户的最小身份信息，供 AuthContext 使用（不返回密钥等敏感数据）。 */
export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const viewer = url.searchParams.get('viewer');
    const reader = await getReader(request);
    if (!reader.user || (viewer && reader.user.id !== viewer)) {
      return NextResponse.json({ error: '未认证' }, { status: 401, headers: privateCacheHeaders });
    }

    const { data, error } = await reader.supabase
      .from('profiles')
      .select('username, role, avatar_url')
      .eq('id', reader.user.id)
      .single();
    if (error || !data) {
      return NextResponse.json({ error: '资料不存在' }, { status: 404, headers: privateCacheHeaders });
    }

    return NextResponse.json({ profile: data }, { headers: privateCacheHeaders });
  } catch (error) {
    console.error('身份信息加载失败:', error);
    return NextResponse.json({ error: '暂时无法加载身份信息' }, { status: 500, headers: privateCacheHeaders });
  }
}
