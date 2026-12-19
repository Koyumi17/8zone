import { getSupabaseAdmin } from '@/lib/supabase-admin';
import { checkRateLimit } from '@/lib/rate-limit';
import { NextResponse } from 'next/server';

const supabaseAdmin = getSupabaseAdmin();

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

    // 持久化速率限制：同一 IP 每分钟最多 20 次，同一接收者每分钟最多 10 次
    const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
    if (!(await checkRateLimit('notify_ip', ip, 20, 60))) {
      return NextResponse.json({ error: '请求过于频繁' }, { status: 429 });
    }
    if (!(await checkRateLimit('notify_recipient', recipient_id, 10, 60))) {
      return NextResponse.json({ error: '对该用户的请求过于频繁' }, { status: 429 });
    }

    // 发送者署名：admin/moderator 可用 overrideSender 自定义，普通用户忽略
    let sender_name: string;
    let sender_avatar: string | null;

    // 先查 profile（无论是否 override，都要用到用户自己的信息）
    const { data: senderProfile } = await supabaseAdmin
      .from('profiles')
      .select('username, avatar_url, role')
      .eq('id', user.id)
      .single();

    const canOverride = (senderProfile?.role === 'admin' || senderProfile?.role === 'moderator')
      && overrideSender && typeof overrideSender === 'string';

    if (canOverride) {
      if (overrideSender.length > 50) {
        return NextResponse.json({ error: '署名过长' }, { status: 400 });
      }
      sender_name = overrideSender;
      sender_avatar = null;
    } else {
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
