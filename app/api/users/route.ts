import { NextResponse } from 'next/server';
import { cachedRead, createReadClient, publicCacheHeaders } from '@/lib/read-server';

export const dynamic = 'force-dynamic';

async function loadUsers() {
  const supabase = createReadClient();
  const { data, error } = await supabase.from('profiles').select('id, username').order('username');
  if (error) throw error;
  return data ?? [];
}

export async function GET() {
  try {
    const users = await cachedRead('users:list:v1', 60_000, loadUsers);
    return NextResponse.json({ users }, { headers: publicCacheHeaders(60, 300) });
  } catch (error) {
    console.error('用户列表加载失败:', error);
    return NextResponse.json({ error: '暂时无法加载用户列表' }, { status: 500 });
  }
}
