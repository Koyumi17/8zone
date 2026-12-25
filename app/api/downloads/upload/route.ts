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
import {
  MAX_PROXY_UPLOAD_BYTES,
  fileExtension,
  normalizePrivacy,
  validateDownloadUpload,
} from '@/lib/download-upload';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** 小文件走同源 API：浏览器到 Vercel 更快，服务端把 Storage 上传与写库重叠。 */
export async function POST(request: Request) {
  try {
    const authResult = await authenticateDownloadUpload(request);
    if (!authResult.ok) return authResult.response;
    const { auth } = authResult;

    const form = await request.formData();
    const fileValue = form.get('file');
    if (!(fileValue instanceof File)) {
      return NextResponse.json({ error: '请选择一个文件' }, { status: 400, headers: privateCacheHeaders });
    }
    const file = fileValue;
    const privacyType = normalizePrivacy(form.get('privacyType') ?? 'public');
    if (!privacyType) {
      return NextResponse.json({ error: '无效的可见性设置' }, { status: 400, headers: privateCacheHeaders });
    }
    if (file.size > MAX_PROXY_UPLOAD_BYTES) {
      return NextResponse.json(
        { error: '文件较大，请使用大文件上传通道', code: 'LARGE_FILE' },
        { status: 413, headers: privateCacheHeaders },
      );
    }
    const validationError = validateDownloadUpload(file.name, file.size, auth.isAdmin);
    if (validationError) {
      return NextResponse.json({ error: validationError }, { status: 400, headers: privateCacheHeaders });
    }

    const tagResult = await resolveUploadTagIds(auth.isAdmin, form.get('tagIds'));
    if (!tagResult.ok) {
      return NextResponse.json({ error: tagResult.message }, { status: 400, headers: privateCacheHeaders });
    }

    const ext = fileExtension(file.name).replace(/[^a-z0-9]/g, '').slice(0, 16);
    const path = `public/${Date.now()}-${crypto.randomUUID()}${ext ? `.${ext}` : ''}`;
    const fileUrl = publicDownloadUrl(path);
    const admin = getSupabaseAdmin();
    const status = auth.isAdmin ? 'approved' : 'pending';

    // Storage 上传和数据库写入互不依赖，并行执行可省掉一次完整往返。
    const uploadPromise = admin.storage.from('downloads').upload(path, file, {
      contentType: file.type || 'application/octet-stream',
      upsert: false,
    });
    const insertPromise = admin
      .from('downloads')
      .insert({
        file_name: file.name,
        file_url: fileUrl,
        uploaded_by: auth.userId,
        status,
        privacy_type: privacyType,
      })
      .select('id')
      .single();

    const [uploadResult, insertResult] = await Promise.all([uploadPromise, insertPromise]);
    if (uploadResult.error || insertResult.error) {
      // 一边成功一边失败时，回滚已成功的一边，避免留下孤儿记录/孤儿对象。
      const rollback: Promise<unknown>[] = [];
      if (!uploadResult.error) rollback.push(admin.storage.from('downloads').remove([path]));
      if (!insertResult.error && insertResult.data) {
        const insertedId = insertResult.data.id;
        rollback.push((async () => {
          await admin.from('downloads').delete().eq('id', insertedId);
        })());
      }
      await Promise.allSettled(rollback);
      console.error('文件上传提交失败:', uploadResult.error || insertResult.error);
      return NextResponse.json(
        { error: uploadResult.error ? `上传失败: ${uploadResult.error.message}` : '提交失败，请稍后重试' },
        { status: 500, headers: privateCacheHeaders },
      );
    }

    const inserted = insertResult.data as { id: number };
    try {
      await saveDownloadTags(inserted.id, tagResult.ids);
    } catch (tagError) {
      console.error('下载标签保存失败:', tagError);
    }

    if (status === 'pending') {
      // after() 在响应结束后继续跑；通知慢一点不会再拖住上传按钮。
      after(async () => {
        try {
          await notifyReviewersOfPending(file.name, { username: auth.username, avatarUrl: auth.avatarUrl });
        } catch (notifyError) {
          console.error('待审核通知发送失败:', notifyError);
        }
      });
    }

    return NextResponse.json({ ok: true, id: inserted.id, status, fileUrl }, { headers: privateCacheHeaders });
  } catch (error) {
    console.error('文件上传失败:', error);
    return NextResponse.json({ error: '上传失败，请稍后重试' }, { status: 500, headers: privateCacheHeaders });
  }
}
