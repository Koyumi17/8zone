import { NextResponse } from 'next/server';
import { cachedRead, createReadClient, publicCacheHeaders } from '@/lib/read-server';

export const dynamic = 'force-dynamic';

async function loadBlacklist() {
  const supabase = createReadClient();
  const { data, error } = await supabase
    .from('ip_blacklist')
    .select('*')
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data ?? [];
}

export async function GET() {
  try {
    const blacklist = await cachedRead('notice:blacklist:v1', 30_000, loadBlacklist);
    return NextResponse.json({ blacklist }, { headers: publicCacheHeaders(30, 120) });
  } catch (error) {
    console.error('IP 黑名单加载失败:', error);
    return NextResponse.json({ error: '暂时无法加载 IP 黑名单' }, { status: 500 });
  }
}
