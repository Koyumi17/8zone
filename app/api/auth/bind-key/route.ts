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
      .select('key_value, used_by, is_active')
      .eq('key_value', trimmedKey)
      .maybeSingle();

    if (keyError || !keyData) {
      return NextResponse.json({ error: '密钥不存在' }, { status: 404 });
    }

    if (!keyData.is_active) {
      return NextResponse.json({ error: '密钥已被禁用' }, { status: 403 });
    }

    if (keyData.used_by) {
      if (keyData.used_by === user.id) {
        return NextResponse.json({ error: '此密钥已绑定到你的账户' }, { status: 409 });
      }
      return NextResponse.json({ error: '密钥已被其他人使用' }, { status: 403 });
    }

    // 绑定密钥
    const { error: bindError } = await supabaseAdmin
      .from('user_access_keys')
      .update({ used_by: user.id, claimed_at: new Date().toISOString() })
      .eq('key_value', trimmedKey)
      .is('used_by', null);

    if (bindError) {
      return NextResponse.json({ error: '绑定失败' }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: '服务器错误' }, { status: 500 });
  }
}
