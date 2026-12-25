import { NextResponse } from 'next/server';
import { getReader, privateCacheHeaders } from '@/lib/read-server';
import { getSupabaseAdmin } from '@/lib/supabase-admin';
import { parseTagIds } from '@/lib/download-upload';

export type UploadAuth = {
  userId: string;
  isAdmin: boolean;
  username: string;
  avatarUrl: string | null;
};

type UploadAuthResult =
  | { ok: true; auth: UploadAuth }
  | { ok: false; response: NextResponse };

export async function authenticateDownloadUpload(request: Request): Promise<UploadAuthResult> {
  const reader = await getReader(request);
  if (!reader.user) {
    return {
      ok: false,
      response: NextResponse.json({ error: '请先登录' }, { status: 401, headers: privateCacheHeaders }),
    };
  }

  const { data, error } = await reader.supabase
    .from('profiles')
    .select('role, username, avatar_url')
    .eq('id', reader.user.id)
    .maybeSingle();
  if (error) throw error;

  const profile = data as { role?: string | null; username?: string | null; avatar_url?: string | null } | null;
  return {
    ok: true,
    auth: {
      userId: reader.user.id,
      isAdmin: profile?.role === 'admin',
      username: profile?.username ?? '',
      avatarUrl: profile?.avatar_url ?? null,
    },
  };
}

export async function resolveUploadTagIds(
  isAdmin: boolean,
  rawIds: unknown,
): Promise<{ ok: true; ids: number[] } | { ok: false; message: string }> {
  const ids = parseTagIds(rawIds);
  if (!ids) return { ok: false, message: '标签格式无效' };
  if (ids.length === 0) return { ok: true, ids: [] };

  const admin = getSupabaseAdmin();
  const { data, error } = await admin.from('tags').select('id, is_admin_only').in('id', ids);
  if (error) throw error;
  const rows = (data ?? []) as { id: number; is_admin_only: boolean }[];
  if (rows.length !== ids.length) return { ok: false, message: '包含不存在的标签' };
  if (!isAdmin && rows.some((tag) => tag.is_admin_only)) return { ok: false, message: '无权使用管理标签' };
  return { ok: true, ids };
}

export async function saveDownloadTags(downloadId: number, tagIds: number[]): Promise<void> {
  if (tagIds.length === 0) return;
  const { error } = await getSupabaseAdmin()
    .from('download_tags')
    .insert(tagIds.map((tagId) => ({ download_id: downloadId, tag_id: tagId })));
  if (error) throw error;
}

export function publicDownloadUrl(path: string): string {
  const { data } = getSupabaseAdmin().storage.from('downloads').getPublicUrl(path);
  return data.publicUrl;
}

/** 后台任务：通知审核者，不占用上传响应时间。 */
export async function notifyReviewersOfPending(
  fileName: string,
  uploader: { username: string; avatarUrl: string | null },
): Promise<void> {
  const admin = getSupabaseAdmin();
  const { data, error } = await admin.from('profiles').select('id').in('role', ['admin', 'moderator']);
  if (error) throw error;
  const reviewers = (data ?? []) as { id: string }[];
  if (reviewers.length === 0) return;

  const rows = reviewers.map((reviewer) => ({
    recipient_id: reviewer.id,
    sender_name: uploader.username || '一位用户',
    sender_avatar: uploader.avatarUrl,
    type: 'system',
    title: '有新文件待审核',
    content: `${uploader.username || '一位用户'} 上传了《${fileName}》，等待审核`,
    link: '/admin/downloads',
  }));
  const { error: notifyError } = await admin.from('notifications').insert(rows);
  if (notifyError) throw notifyError;
}

export async function notifyUploaderOfReview(
  recipientId: string,
  fileName: string,
  approved: boolean,
): Promise<void> {
  const admin = getSupabaseAdmin();
  const { error } = await admin.from('notifications').insert({
    recipient_id: recipientId,
    sender_name: '8zone',
    sender_avatar: null,
    type: 'system',
    title: approved ? '文件审核通过' : '文件未通过审核',
    content: approved
      ? `你上传的文件《${fileName}》已通过审核`
      : `你上传的文件《${fileName}》未通过审核，请修改后重试`,
    link: '/downloads',
  });
  if (error) throw error;
}
