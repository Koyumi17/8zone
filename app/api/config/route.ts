import { createClient } from '@supabase/supabase-js';
import { NextResponse } from 'next/server';

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export async function GET(request: Request) {
  // 仅返回站长用户名（公开），UUID 仅对已认证用户返回
  const authHeader = request.headers.get('authorization');
  let uuid = '';

  if (authHeader?.startsWith('Bearer ')) {
    const { data: { user } } = await supabaseAdmin.auth.getUser(authHeader.slice(7));
    if (user) {
      uuid = process.env.WEBMASTER_UUID || '';
    }
  }

  return NextResponse.json({
    webmasterUsername: process.env.WEBMASTER_USERNAME || 'Admin Kino',
    webmasterUuid: uuid,
  });
}
