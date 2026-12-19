import { getSupabaseAdmin } from '@/lib/supabase-admin';
import { NextRequest, NextResponse } from 'next/server';

const supabaseAdmin = getSupabaseAdmin();

function generateStrongPassword(length = 20): string {
  const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  const array = new Uint32Array(length);
  crypto.getRandomValues(array);
  let result = '';
  for (let i = 0; i < length; i++) {
    result += chars[array[i] % chars.length];
  }
  return result;
}

/** 验证调用者是否为站长 */
async function requireWebmaster(request: NextRequest) {
  const authHeader = request.headers.get('authorization');
  if (!authHeader?.startsWith('Bearer ')) {
    return { error: '未认证', status: 401 };
  }
  const { data: { user }, error: authError } = await supabaseAdmin.auth.getUser(authHeader.slice(7));
  if (authError || !user) {
    return { error: '认证失败', status: 401 };
  }
  const { data: profile } = await supabaseAdmin.from('profiles').select('username, role').eq('id', user.id).single();
  if (profile?.role !== 'admin' || profile?.username !== (process.env.WEBMASTER_USERNAME || 'Admin Kino')) {
    return { error: '无权限', status: 403 };
  }
  return { user };
}

// GET — 读取密钥列表（仅站长；客户端直连会被 RLS 拦住，统一走服务端）
export async function GET(req: NextRequest) {
  try {
    const adminCheck = await requireWebmaster(req);
    if ('error' in adminCheck) {
      return NextResponse.json({ error: adminCheck.error }, { status: adminCheck.status });
    }

    const { data, error } = await supabaseAdmin
      .from('user_access_keys')
      .select('*, profiles!used_by(username, last_ip)')
      .order('key_value', { ascending: true });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ keys: data || [] });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

// POST — 生成密钥（仅站长）
export async function POST(req: NextRequest) {
  try {
    const adminCheck = await requireWebmaster(req);
    if ('error' in adminCheck) {
      return NextResponse.json({ error: adminCheck.error }, { status: adminCheck.status });
    }

    const body = await req.json();
    const { count } = body;
    const generateCount = Math.max(1, Math.min(50, Number(count) || 1));

    // 获取所有现有密钥，找空缺编号自动补位
    const { data: allKeys } = await supabaseAdmin
      .from('user_access_keys')
      .select('key_value')
      .order('key_value', { ascending: true });

    const existingNums = (allKeys || [])
      .map(k => parseInt(k.key_value.split('-')[0], 10))
      .filter(n => !isNaN(n))
      .sort((a, b) => a - b);

    console.log('[generate-keys] existingNums:', JSON.stringify(existingNums));
    console.log('[generate-keys] existingNums count:', existingNums.length);

    // 计算需要生成的编号列表：先填空缺，再往后延续
    const numsToGenerate: number[] = [];
    let next = 1;
    while (numsToGenerate.length < generateCount) {
      if (!existingNums.includes(next)) {
        numsToGenerate.push(next);
      }
      next++;
    }

    const newKeys: string[] = [];
    const rows: { key_value: string; is_active: boolean }[] = [];

    for (const num of numsToGenerate) {
      const numStr = String(num).padStart(3, '0');
      const password = generateStrongPassword(20);
      const keyValue = `${numStr}-${password}`;
      newKeys.push(keyValue);
      rows.push({ key_value: keyValue, is_active: true });
    }

    console.log('[generate-keys] numsToGenerate:', JSON.stringify(numsToGenerate));
    console.log('[generate-keys] newKeys:', JSON.stringify(newKeys));

    const { error } = await supabaseAdmin
      .from('user_access_keys')
      .insert(rows);

    if (error) {
      console.error('[generate-keys] insert error:', error.message);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ keys: newKeys, count: newKeys.length });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

// PUT — 切换密钥启用/禁用状态
export async function PUT(req: NextRequest) {
  try {
    const adminCheck = await requireWebmaster(req);
    if ('error' in adminCheck) {
      return NextResponse.json({ error: adminCheck.error }, { status: adminCheck.status });
    }

    const { id, is_active } = await req.json();
    if (!id) {
      return NextResponse.json({ error: 'id 不能为空' }, { status: 400 });
    }

    const { error } = await supabaseAdmin
      .from('user_access_keys')
      .update({ is_active })
      .eq('id', id);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

// PATCH — 设置密钥生日
export async function PATCH(req: NextRequest) {
  try {
    const adminCheck = await requireWebmaster(req);
    if ('error' in adminCheck) {
      return NextResponse.json({ error: adminCheck.error }, { status: adminCheck.status });
    }

    const { id, birthday } = await req.json();
    if (!id || !birthday) {
      return NextResponse.json({ error: 'id 和 birthday 不能为空' }, { status: 400 });
    }
    if (!/^\d{8}$/.test(birthday)) {
      return NextResponse.json({ error: '生日格式不正确，应为8位数字' }, { status: 400 });
    }

    const { error } = await supabaseAdmin
      .from('user_access_keys')
      .update({ birthday })
      .eq('id', id);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

// DELETE — 删除密钥
export async function DELETE(req: NextRequest) {
  try {
    const adminCheck = await requireWebmaster(req);
    if ('error' in adminCheck) {
      return NextResponse.json({ error: adminCheck.error }, { status: adminCheck.status });
    }

    const { id } = await req.json();
    if (!id) {
      return NextResponse.json({ error: 'id 不能为空' }, { status: 400 });
    }

    const { error } = await supabaseAdmin
      .from('user_access_keys')
      .delete()
      .eq('id', id);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
