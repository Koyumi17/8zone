import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase-admin';
import { privateCacheHeaders } from '@/lib/read-server';
import { authenticateDownloadUpload, publicDownloadUrl, resolveUploadTagIds } from '@/lib/download-upload-server';
import { fileExtension, normalizePrivacy, validateDownloadUpload } from '@/lib/download-upload';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** 大文件第一步：只签发一个短时 Storage 上传地址，文件本体由浏览器直传 Storage。 */
export async function POST(request: Request) {
  try {
    const authResult = await authenticateDownloadUpload(request);
    if (!authResult.ok) return authResult.response;
    const { auth } = authResult;

    const body = (await request.json().catch(() => null)) as {
      fileName?: unknown;
      size?: unknown;
      privacyType?: unknown;
      tagIds?: unknown;
    } | null;
    if (!body) {
      return NextResponse.json({ error: '请求格式无效' }, { status: 400, headers: privateCacheHeaders });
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

    const ext = fileExtension(fileName).replace(/[^a-z0-9]/g, '').slice(0, 16);
    const path = `public/${Date.now()}-${crypto.randomUUID()}${ext ? `.${ext}` : ''}`;
    const admin = getSupabaseAdmin();
    const { data, error } = await admin.storage.from('downloads').createSignedUploadUrl(path);
    if (error || !data) throw error ?? new Error('没有拿到签名上传地址');

    return NextResponse.json(
      {
        ok: true,
        path,
        token: data.token,
        signedUrl: data.signedUrl,
        fileUrl: publicDownloadUrl(path),
        status: auth.isAdmin ? 'approved' : 'pending',
      },
      { headers: privateCacheHeaders },
    );
  } catch (error) {
    console.error('创建文件上传地址失败:', error);
    return NextResponse.json({ error: '暂时无法准备上传，请稍后重试' }, { status: 500, headers: privateCacheHeaders });
  }
}
