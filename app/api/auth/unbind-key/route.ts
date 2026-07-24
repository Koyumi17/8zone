import { getSupabaseAdmin } from '@/lib/supabase-admin';
import { NextResponse } from 'next/server';

const supabaseAdmin = getSupabaseAdmin();

export async function POST(request: Request) {
  try {
    const authHeader = request.headers.get('authorization');
    if (!authHeader?.startsWith('Bearer ')) {
      return NextResponse.json({ error: '未认证' }, { status: 401 });
    }

    const { data: { user }, error: authError } = await supabaseAdmin.auth.getUser(authHeader.slice(7));
    if (authError || !user) {
      return NextResponse.json({ error: '认证失败' }, { status: 401 });
    }

    const { key } = await request.json();
    if (!key || !key.trim()) {
      return NextResponse.json({ error: '密钥不能为空' }, { status: 400 });
    }

    const trimmedKey = key.trim();

    // 查找密钥
    const { data: keyData, error: keyError } = await supabaseAdmin
      .from('user_access_keys')
      .select('key_value, used_by')
      .eq('key_value', trimmedKey)
      .maybeSingle();

    if (keyError || !keyData) {
      return NextResponse.json({ error: '密钥不存在' }, { status: 404 });
    }

    if (keyData.used_by !== user.id) {
      return NextResponse.json({ error: '此密钥未绑定到你的账户' }, { status: 403 });
    }

    // 检查是否是唯一的密钥
    const { count } = await supabaseAdmin
      .from('user_access_keys')
      .select('*', { count: 'exact', head: true })
      .eq('used_by', user.id);

    if (count !== null && count <= 1) {
      return NextResponse.json({ error: '不能解绑唯一密钥，请先绑定其他密钥' }, { status: 400 });
    }

    // 解绑密钥
    const { error: unbindError } = await supabaseAdmin
      .from('user_access_keys')
      .update({ used_by: null, claimed_at: null })
      .eq('key_value', trimmedKey)
      .eq('used_by', user.id);

    if (unbindError) {
      return NextResponse.json({ error: '解绑失败' }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: '服务器错误' }, { status: 500 });
  }
}
