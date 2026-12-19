import { NextResponse } from 'next/server';
import { getReader, privateCacheHeaders } from '@/lib/read-server';
import { getSupabaseAdmin } from '@/lib/supabase-admin';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const viewer = url.searchParams.get('viewer');
    const reader = await getReader(request);
    if (!reader.user || (viewer && reader.user.id !== viewer)) {
      return NextResponse.json({ error: '未认证' }, { status: 401, headers: privateCacheHeaders });
    }

    const [profileRes, keysRes, securityRes] = await Promise.all([
      reader.supabase
        .from('profiles')
        .select('id, username, role, created_at, avatar_url, bio')
        .eq('id', reader.user.id)
        .single(),
      reader.supabase.from('user_access_keys').select('key_value').eq('used_by', reader.user.id),
      getSupabaseAdmin()
        .from('profiles')
        .select('security_password_hash')
        .eq('id', reader.user.id)
        .maybeSingle(),
    ]);
    if (profileRes.error || !profileRes.data) {
      return NextResponse.json({ error: '资料不存在' }, { status: 404, headers: privateCacheHeaders });
    }

    return NextResponse.json(
      {
        profile: { ...profileRes.data, hasSecurityPassword: !!securityRes.data?.security_password_hash },
        keys: (keysRes.data ?? []).map((k: { key_value: string }) => k.key_value),
      },
      { headers: privateCacheHeaders },
    );
  } catch (error) {
    console.error('个人资料加载失败:', error);
    return NextResponse.json({ error: '暂时无法加载个人资料' }, { status: 500, headers: privateCacheHeaders });
  }
}
