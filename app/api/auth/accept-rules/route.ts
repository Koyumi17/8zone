import { createClient } from '@supabase/supabase-js';
import { NextResponse } from 'next/server';

export const runtime = 'nodejs';

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export async function POST(request: Request) {
  try {
    const { userId, token } = await request.json();

    if (!userId || !token) {
      return NextResponse.json({ error: '缺少参数' }, { status: 400 });
    }

    // 更新 rules_accepted
    const { error: updateError } = await supabaseAdmin
      .from('profiles')
      .update({ rules_accepted: true })
      .eq('id', userId);

    if (updateError) {
      return NextResponse.json({ error: updateError.message }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch (e) {
    console.error('accept-rules API error:', e);
    return NextResponse.json({ error: '服务器错误' }, { status: 500 });
  }
}
