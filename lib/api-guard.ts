import { NextResponse } from 'next/server';
import { getReader, privateCacheHeaders, type Reader } from './read-server';

type GateFailure = { ok: false; response: NextResponse };
type GateSuccess = { ok: true; reader: Reader; role: string; username: string | null };
type Gate = GateSuccess | GateFailure;

const unauthenticated = () =>
  NextResponse.json({ error: '未认证' }, { status: 401, headers: privateCacheHeaders });

/**
 * 管理员接口共用鉴权：必须带有效登录态，并通过 RLS 读取自己的角色。
 * 传入的 viewer 必须与 token 用户一致，避免拿别人的身份套缓存。
 */
export async function requireRole(request: Request, roles: string[]): Promise<Gate> {
  const viewer = new URL(request.url).searchParams.get('viewer');
  const reader = await getReader(request);
  if (!reader.user || (viewer && reader.user.id !== viewer)) return { ok: false, response: unauthenticated() };

  const { data, error } = await reader.supabase
    .from('profiles')
    .select('role, username')
    .eq('id', reader.user.id)
    .maybeSingle();
  if (error) throw error;
  if (!data || !roles.includes(data.role)) {
    return { ok: false, response: NextResponse.json({ error: '无权限' }, { status: 403, headers: privateCacheHeaders }) };
  }

  return { ok: true, reader, role: data.role, username: data.username ?? null };
}

export async function requireUser(request: Request): Promise<Gate> {
  const viewer = new URL(request.url).searchParams.get('viewer');
  const reader = await getReader(request);
  if (!reader.user || (viewer && reader.user.id !== viewer)) return { ok: false, response: unauthenticated() };
  return { ok: true, reader, role: 'authenticated', username: null };
}
