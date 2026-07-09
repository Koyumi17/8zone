import { createClient } from '@supabase/supabase-js';
import { NextResponse } from 'next/server';

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

// 内存限速 — 同一 IP 每分钟最多 20 次，同一接收者每分钟最多 10 次
const rateLimitMap = new Map<string, { count: number; resetAt: number }>();
const WINDOW_MS = 60_000;
const IP_MAX = 20;
const RECIPIENT_MAX = 10;

export async function POST(request: Request) {
  try {
    // 验证发送者身份
    const authHeader = request.headers.get('authorization');
    if (!authHeader?.startsWith('Bearer ')) {
      return NextResponse.json({ error: '未认证' }, { status: 401 });
    }

    const { data: { user }, error: authError } = await supabaseAdmin.auth.getUser(authHeader.slice(7));
    if (authError || !user) {
      return NextResponse.json({ error: '认证失败' }, { status: 401 });
    }

    const { recipient_id, type, title, content, link, sender_name: overrideSender } = await request.json();
    if (!recipient_id || !type || !title || !content) {
      return NextResponse.json({ error: '缺少必要参数' }, { status: 400 });
    }

    // 验证 link 不允许 javascript:/data: 等危险协议
    if (link && typeof link === 'string') {
      const dangerous = /^(javascript|data|vbscript):/i;
      if (dangerous.test(link.trim())) {
        return NextResponse.json({ error: '链接格式不允许' }, { status: 400 });
      }
    }

    // 限制输入长度
    if (title.length > 200 || content.length > 2000 || (link && link.length > 500)) {
      return NextResponse.json({ error: '内容过长' }, { status: 400 });
    }

    // 速率限制检查
    const now = Date.now();
    const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
    const ipKey = `ip:${ip}`;
    const ipState = rateLimitMap.get(ipKey);
    if (ipState && now < ipState.resetAt && ipState.count >= IP_MAX) {
      return NextResponse.json({ error: '请求过于频繁' }, { status: 429 });
    }

    const recKey = `rec:${recipient_id}`;
    const recState = rateLimitMap.get(recKey);
    if (recState && now < recState.resetAt && recState.count >= RECIPIENT_MAX) {
      return NextResponse.json({ error: '对该用户的请求过于频繁' }, { status: 429 });
    }

    // 更新计数器
    for (const [key, max] of [[ipKey, IP_MAX], [recKey, RECIPIENT_MAX]] as const) {
      const state = rateLimitMap.get(key);
      if (!state || now >= state.resetAt) {
        rateLimitMap.set(key, { count: 1, resetAt: now + WINDOW_MS });
      } else {
        state.count += 1;
      }
    }

    // 定期清理过期条目
    if (rateLimitMap.size > 10000) {
      for (const [k, v] of rateLimitMap) {
        if (now >= v.resetAt) rateLimitMap.delete(k);
      }
    }

    // 发送者署名：仅 admin/moderator 可用 overrideSender，否则从 profile 派生
    let sender_name: string;
    let sender_avatar: string | null;

    if (overrideSender && typeof overrideSender === 'string') {
      const { data: senderProfile } = await supabaseAdmin
        .from('profiles')
        .select('role')
        .eq('id', user.id)
        .single();
      const canOverride = senderProfile?.role === 'admin' || senderProfile?.role === 'moderator';
      if (!canOverride) {
        return NextResponse.json({ error: '无权限使用自定义署名' }, { status: 403 });
      }
      if (overrideSender.length > 50) {
        return NextResponse.json({ error: '署名过长' }, { status: 400 });
      }
      sender_name = overrideSender;
      sender_avatar = null;
    } else {
      const { data: senderProfile } = await supabaseAdmin
        .from('profiles')
        .select('username, avatar_url')
        .eq('id', user.id)
        .single();
      sender_name = senderProfile?.username || '未知用户';
      sender_avatar = senderProfile?.avatar_url || null;
    }

    const { error } = await supabaseAdmin
      .from('notifications')
      .insert({
        recipient_id,
        sender_name,
        sender_avatar,
        type,
        title,
        content,
        link,
      });

    if (error) {
      console.error('发送通知失败:', error);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    return NextResponse.json({ error: '服务器错误' }, { status: 500 });
  }
}
