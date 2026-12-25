import type { SupabaseClient } from '@supabase/supabase-js';
import { MAX_PROXY_UPLOAD_BYTES } from '@/lib/download-upload';

type UploadDownloadFileOptions = {
  supabase: SupabaseClient;
  token: string;
  file: File;
  privacyType: string;
  tagIds: number[];
};

type UploadResult = { id?: number; status?: string; error?: string };

/**
 * 小文件走同源 API（服务端并行上传 Storage 和写库）；
 * 超过函数请求体上限的文件走 Storage 签名直传，再让服务端写记录。
 */
export async function uploadDownloadFile({
  supabase, token, file, privacyType, tagIds,
}: UploadDownloadFileOptions): Promise<UploadResult> {
  const authHeaders = { Authorization: `Bearer ${token}` };

  const uploadSmall = async () => {
    const form = new FormData();
    form.append('file', file);
    form.append('privacyType', privacyType);
    form.append('tagIds', JSON.stringify(tagIds));
    const res = await fetch('/api/downloads/upload', { method: 'POST', headers: authHeaders, body: form });
    const payload = await res.json().catch(() => null) as UploadResult | null;
    return { res, payload };
  };

  const uploadLarge = async (): Promise<UploadResult> => {
    const signRes = await fetch('/api/downloads/upload-sign', {
      method: 'POST',
      headers: { ...authHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify({ fileName: file.name, size: file.size, privacyType, tagIds }),
    });
    const signed = await signRes.json().catch(() => null) as {
      error?: string; path?: string; token?: string;
    } | null;
    if (!signRes.ok || !signed?.path || !signed.token) throw new Error(signed?.error || '准备上传失败，请重试');

    const { error: storageError } = await supabase.storage
      .from('downloads')
      .uploadToSignedUrl(signed.path, signed.token, file);
    if (storageError) throw new Error(`上传失败: ${storageError.message}`);

    const finalizeRes = await fetch('/api/downloads/upload-finalize', {
      method: 'POST',
      headers: { ...authHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify({ path: signed.path, fileName: file.name, size: file.size, privacyType, tagIds }),
    });
    const finalized = await finalizeRes.json().catch(() => null) as UploadResult | null;
    if (!finalizeRes.ok) throw new Error(finalized?.error || '保存文件记录失败，请重试');
    return finalized ?? {};
  };

  if (file.size > MAX_PROXY_UPLOAD_BYTES) return uploadLarge();

  const { res, payload } = await uploadSmall();
  if (res.status === 413) return uploadLarge(); // 函数请求体超限时改走签名直传
  if (!res.ok) throw new Error(payload?.error || '上传失败，请稍后重试');
  return payload ?? {};
}
