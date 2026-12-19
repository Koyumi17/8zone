import { getReader } from '@/lib/read-server';
import { NextResponse } from 'next/server';

export async function GET(request: Request) {
  // 仅返回站长用户名（公开），UUID 仅对已认证用户返回
  let uuid = '';

  const reader = await getReader(request);
  if (reader.user) {
    uuid = process.env.WEBMASTER_UUID || '';
  }

  return NextResponse.json({
    webmasterUsername: process.env.WEBMASTER_USERNAME || 'Admin Kino',
    webmasterUuid: uuid,
  });
}
