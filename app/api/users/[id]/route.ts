import { NextResponse } from 'next/server';
import { cachedRead, createReadClient, publicCacheHeaders } from '@/lib/read-server';

export const dynamic = 'force-dynamic';

async function loadProfile(id: string) {
  const supabase = createReadClient();
  const { data, error } = await supabase
    .from('profiles')
    .select('id, username, role, created_at, avatar_url, bio')
    .eq('id', id)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    if (!id) return NextResponse.json({ error: '无效的用户' }, { status: 400 });
    const profile = await cachedRead(`users:profile:v1:${id}`, 30_000, () => loadProfile(id));
    if (!profile) return NextResponse.json({ error: '用户不存在' }, { status: 404 });
    return NextResponse.json({ profile }, { headers: publicCacheHeaders(30, 120) });
  } catch (error) {
    console.error('用户资料加载失败:', error);
    return NextResponse.json({ error: '暂时无法加载用户资料' }, { status: 500 });
  }
}
