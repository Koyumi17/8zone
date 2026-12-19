import { NextResponse } from 'next/server';
import { cachedRead, createReadClient, publicCacheHeaders } from '@/lib/read-server';

export const dynamic = 'force-dynamic';

async function loadTags() {
  const supabase = createReadClient();
  const { data, error } = await supabase.from('tags').select('*').order('name');
  if (error) throw error;
  return data ?? [];
}

export async function GET() {
  try {
    const tags = await cachedRead('tags:v1', 60_000, loadTags);
    return NextResponse.json({ tags }, { headers: publicCacheHeaders(60, 300) });
  } catch (error) {
    console.error('标签加载失败:', error);
    return NextResponse.json({ error: '暂时无法加载标签' }, { status: 500 });
  }
}
