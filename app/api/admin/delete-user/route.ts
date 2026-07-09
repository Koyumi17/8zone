import { createClient } from '@supabase/supabase-js';
import { NextResponse } from 'next/server';

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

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

    // 只有 admin 可以删除他人
    const { data: profile } = await supabaseAdmin.from('profiles').select('role').eq('id', user.id).single();
    if (profile?.role !== 'admin') {
      return NextResponse.json({ error: '无权限' }, { status: 403 });
    }

    const { userId } = await request.json();
    if (!userId || userId === user.id) {
      return NextResponse.json({ error: '不能删除自己' }, { status: 400 });
    }

    await supabaseAdmin.from('notifications').delete().eq('recipient_id', userId);
    await supabaseAdmin.from('comment_votes').delete().eq('user_id', userId);
    await supabaseAdmin.from('post_votes').delete().eq('user_id', userId);
    await supabaseAdmin.from('post_comments').delete().eq('author_id', userId);
    await supabaseAdmin.from('forum_posts').delete().eq('author_id', userId);
    await supabaseAdmin.from('downloads').delete().eq('uploaded_by', userId);
    await supabaseAdmin.from('profiles').delete().eq('id', userId);
    await supabaseAdmin.from('user_access_keys').update({ used_by: null, claimed_at: null }).eq('used_by', userId);
    await supabaseAdmin.auth.admin.deleteUser(userId);

    return NextResponse.json({ success: true });
  } catch (e) {
    console.error('删除用户失败:', e);
    return NextResponse.json({ error: '服务器错误' }, { status: 500 });
  }
}
