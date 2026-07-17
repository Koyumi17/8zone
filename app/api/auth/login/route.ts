import { createClient } from '@supabase/supabase-js';
import { NextResponse } from 'next/server';
import { createHash } from 'crypto';

export const runtime = 'nodejs';

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

function signToken(keyValue: string): string {
  const secret = process.env.SERVER_SECRET!;
  const signature = createHash('sha256').update(keyValue + ':' + secret).digest('hex');
  return `${keyValue}.${signature}`;
}

function getClientIp(request: Request): string {
  return request.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
    || request.headers.get('x-real-ip')
    || 'unknown';
}

async function updateLastIp(userId: string, ip: string) {
  await supabaseAdmin.from('profiles').upsert({ id: userId, last_ip: ip }, { onConflict: 'id' });
}

async function getRulesAccepted(userId: string): Promise<boolean> {
  try {
    const { data } = await supabaseAdmin
      .from('profiles').select('rules_accepted').eq('id', userId).maybeSingle();
    return data?.rules_accepted ?? false;
  } catch {
    // 列不存在时（迁移未执行）默认 true，不阻断登录
    return true;
  }
}

// 速率限制：同一 IP 每分钟最多 10 次登录尝试
const rateLimitMap = new Map<string, { count: number; resetAt: number }>();
const WINDOW_MS = 60_000;
const LOGIN_MAX = 10;

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const state = rateLimitMap.get(ip);
  if (!state || now >= state.resetAt) {
    rateLimitMap.set(ip, { count: 1, resetAt: now + WINDOW_MS });
    return true;
  }
  if (state.count >= LOGIN_MAX) return false;
  state.count += 1;
  return true;
}

// 定期清理过期限速条目
function cleanRateLimitMap() {
  if (rateLimitMap.size > 10000) {
    const now = Date.now();
    for (const [k, v] of rateLimitMap) {
      if (now >= v.resetAt) rateLimitMap.delete(k);
    }
  }
}

/** 通过 RPC 函数高效查找用户邮箱对应的 UUID（避免 listUsers 全量拉取） */
async function findUserByEmail(email: string): Promise<{ id: string } | null> {
  const { data, error } = await supabaseAdmin.rpc('find_auth_user_by_email', { target_email: email });
  if (error || !data || data.length === 0) return null;
  return data[0] as { id: string };
}

export async function POST(request: Request) {
  try {
    const clientIp = getClientIp(request);

    // 速率限制检查
    if (!checkRateLimit(clientIp)) {
      return NextResponse.json({ error: '登录请求过于频繁，请1分钟后再试' }, { status: 429 });
    }
    cleanRateLimitMap();

    const { key, email, password } = await request.json();

    if (!key || !email || !password) {
      return NextResponse.json({ error: '密钥、邮箱、密码不能为空' }, { status: 400 });
    }

    const trimmedKey = key.trim();
    const trimmedEmail = email.trim().toLowerCase();

    // 1. 查找密钥
    const { data: keyData, error: keyError } = await supabaseAdmin
      .from('user_access_keys')
      .select('key_value, used_by, is_active, birthday')
      .eq('key_value', trimmedKey)
      .eq('is_active', true)
      .maybeSingle();

    if (keyError || !keyData) {
      return NextResponse.json({ error: '密钥无效或已被禁用' }, { status: 403 });
    }

    // 2. 如果密钥已被使用
    if (keyData.used_by) {
      const { data: authUser } = await supabaseAdmin.auth.admin.getUserById(keyData.used_by);
      const boundEmail = authUser?.user?.email?.toLowerCase();

      if (boundEmail === trimmedEmail) {
        await updateLastIp(keyData.used_by, clientIp);
        const rulesAccepted = await getRulesAccepted(keyData.used_by);
        const token = signToken(trimmedKey);
        return NextResponse.json({ token, newUser: false, rulesAccepted, userId: keyData.used_by });
      } else {
        return NextResponse.json({ error: '密钥已被其他人使用' }, { status: 403 });
      }
    }

    // 3. 密钥未被使用 → 通过 RPC 查找邮箱是否已注册（避免全量 listUsers）
    const existingAuthUser = await findUserByEmail(trimmedEmail);

    if (existingAuthUser) {
      // 确保 profile 存在（绑 key 的外键约束要求 profiles 里有记录）
      // 已有用户只更新 last_ip，不覆盖已有的昵称
      const { data: existingProfile } = await supabaseAdmin
        .from('profiles')
        .select('id')
        .eq('id', existingAuthUser.id)
        .maybeSingle();

      if (existingProfile) {
        await supabaseAdmin.from('profiles').update({ last_ip: clientIp }).eq('id', existingAuthUser.id);
      } else {
        // 极端情况：auth user 存在但没有 profile
        await supabaseAdmin.from('profiles').insert({
          id: existingAuthUser.id,
          username: `user_${existingAuthUser.id.slice(0, 8)}`,
          role: 'user',
          last_ip: clientIp,
        });
      }

      const { error: bindError } = await supabaseAdmin
        .from('user_access_keys')
        .update({ used_by: existingAuthUser.id, claimed_at: new Date().toISOString() })
        .eq('key_value', trimmedKey)
        .is('used_by', null);

      if (bindError) {
        return NextResponse.json({ error: '绑定密钥失败' }, { status: 500 });
      }

      const rulesAccepted = await getRulesAccepted(existingAuthUser.id);
      const token = signToken(trimmedKey);
      return NextResponse.json({ token, newUser: false, rulesAccepted, userId: existingAuthUser.id });
    }

    // 4. 新用户 → 创建 Supabase 账号 + 创建 profile + 绑定密钥
    const { data: newUser, error: createError } = await supabaseAdmin.auth.admin.createUser({
      email: trimmedEmail,
      password,
      email_confirm: true,
    });

    if (createError || !newUser.user) {
      return NextResponse.json({ error: createError?.message || '创建账号失败' }, { status: 500 });
    }

    // 先创建 profile，因为 user_access_keys.used_by 有外键引用 profiles(id)
    const tempUsername = `user_${newUser.user.id.slice(0, 8)}`;
    const { error: profileError } = await supabaseAdmin
      .from('profiles')
      .insert({ id: newUser.user.id, username: tempUsername, role: 'user', last_ip: clientIp });

    if (profileError) {
      await supabaseAdmin.auth.admin.deleteUser(newUser.user.id);
      return NextResponse.json({ error: '创建用户资料失败' }, { status: 500 });
    }

    const { error: bindError } = await supabaseAdmin
      .from('user_access_keys')
      .update({ used_by: newUser.user.id, claimed_at: new Date().toISOString() })
      .eq('key_value', trimmedKey)
      .is('used_by', null);

    if (bindError) {
      // 清理已创建的 auth user 和 profile
      await supabaseAdmin.from('profiles').delete().eq('id', newUser.user.id);
      await supabaseAdmin.auth.admin.deleteUser(newUser.user.id);
      return NextResponse.json({ error: '绑定密钥失败' }, { status: 500 });
    }

    const token = signToken(trimmedKey);
    return NextResponse.json({ token, newUser: true, userId: newUser.user.id, rulesAccepted: false });

  } catch (e) {
    console.error('登录API错误:', e);
    return NextResponse.json({ error: '服务器错误' }, { status: 500 });
  }
}
