import { NextResponse, after } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase-admin';
import { privateCacheHeaders } from '@/lib/read-server';
import {
  authenticateDownloadUpload,
  notifyReviewersOfPending,
  publicDownloadUrl,
  resolveUploadTagIds,
  saveDownloadTags,
} from '@/lib/download-upload-server';
import { normalizePrivacy, validateDownloadUpload } from '@/lib/download-upload';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// 只接受 upload-sign 生成的对象路径格式，避免把任意 file_url 写入数据库。
const UPLOAD_PATH_PATTERN =
  /^public\/\d{13}-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(\.[a-z0-9]{1,16})?$/;

/** 大文件第二步：浏览器直传 Storage 成功后，由服务端验证身份并写入文件记录。 */
export async function POST(request: Request) {
  try {
    const authResult = await authenticateDownloadUpload(request);
    if (!authResult.ok) return authResult.response;
    const { auth } = authResult;

    const body = (await request.json().catch(() => null)) as {
      path?: unknown;
      fileName?: unknown;
      size?: unknown;
      privacyType?: unknown;
      tagIds?: unknown;
    } | null;
    if (!body) {
      return NextResponse.json({ error: '请求格式无效' }, { status: 400, headers: privateCacheHeaders });
    }

    const path = typeof body.path === 'string' ? body.path : '';
    if (!UPLOAD_PATH_PATTERN.test(path)) {
      return NextResponse.json({ error: '上传路径无效' }, { status: 400, headers: privateCacheHeaders });
    }
    const fileName = typeof body.fileName === 'string' ? body.fileName : '';
    const size = Number(body.size);
    if (!Number.isFinite(size) || size < 0) {
      return NextResponse.json({ error: '文件大小无效' }, { status: 400, headers: privateCacheHeaders });
    }
    const privacyType = normalizePrivacy(body.privacyType ?? 'public');
    if (!privacyType) {
      return NextResponse.json({ error: '无效的可见性设置' }, { status: 400, headers: privateCacheHeaders });
    }
    const validationError = validateDownloadUpload(fileName, size, auth.isAdmin);
    if (validationError) {
      return NextResponse.json({ error: validationError }, { status: 400, headers: privateCacheHeaders });
    }
    const tagResult = await resolveUploadTagIds(auth.isAdmin, body.tagIds);
    if (!tagResult.ok) {
      return NextResponse.json({ error: tagResult.message }, { status: 400, headers: privateCacheHeaders });
    }

    const admin = getSupabaseAdmin();
    const status = auth.isAdmin ? 'approved' : 'pending';
    const { data, error } = await admin
      .from('downloads')
      .insert({
        file_name: fileName,
        file_url: publicDownloadUrl(path),
        uploaded_by: auth.userId,
        status,
        privacy_type: privacyType,
      })
      .select('id')
      .single();
    if (error) throw error;

    const inserted = data as { id: number };
    try {
      await saveDownloadTags(inserted.id, tagResult.ids);
    } catch (tagError) {
      console.error('下载标签保存失败:', tagError);
    }

    if (status === 'pending') {
      after(async () => {
        try {
          await notifyReviewersOfPending(fileName, { username: auth.username, avatarUrl: auth.avatarUrl });
        } catch (notifyError) {
          console.error('待审核通知发送失败:', notifyError);
        }
      });
    }

    return NextResponse.json(
      { ok: true, id: inserted.id, status, fileUrl: publicDownloadUrl(path) },
      { headers: privateCacheHeaders },
    );
  } catch (error) {
    console.error('完成文件上传失败:', error);
    return NextResponse.json({ error: '保存文件记录失败，请稍后重试' }, { status: 500, headers: privateCacheHeaders });
  }
}
