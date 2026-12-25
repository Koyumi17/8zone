import { NextResponse, after } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase-admin';
import { getReader, privateCacheHeaders } from '@/lib/read-server';
import { notifyUploaderOfReview } from '@/lib/download-upload-server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** 审核一个待审核文件：更新状态和通知上传者都在服务端完成。 */
export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => null)) as { id?: unknown; status?: unknown } | null;
    const id = Number(body?.id);
    const status = body?.status;
    if (!Number.isInteger(id) || id <= 0 || (status !== 'approved' && status !== 'rejected')) {
      return NextResponse.json({ error: '审核参数无效' }, { status: 400, headers: privateCacheHeaders });
    }

    const reader = await getReader(request);
    if (!reader.user) {
      return NextResponse.json({ error: '未认证' }, { status: 401, headers: privateCacheHeaders });
    }
    const { data: profile, error: roleError } = await reader.supabase
      .from('profiles')
      .select('role')
      .eq('id', reader.user.id)
      .maybeSingle();
    if (roleError) throw roleError;
    if ((profile as { role?: string | null } | null)?.role !== 'admin') {
      return NextResponse.json({ error: '无权限' }, { status: 403, headers: privateCacheHeaders });
    }

    const admin = getSupabaseAdmin();
    const { data, error } = await admin
      .from('downloads')
      .update({ status })
      .eq('id', id)
      .eq('status', 'pending')
      .select('id, file_name, uploaded_by')
      .maybeSingle();
    if (error) throw error;
    if (!data) {
      return NextResponse.json({ error: '文件已被处理或不存在' }, { status: 409, headers: privateCacheHeaders });
    }

    const updated = data as { id: number; file_name: string; uploaded_by: string | null };
    if (updated.uploaded_by) {
      after(async () => {
        try {
          await notifyUploaderOfReview(updated.uploaded_by as string, updated.file_name, status === 'approved');
        } catch (notifyError) {
          console.error('审核结果通知发送失败:', notifyError);
        }
      });
    }

    return NextResponse.json({ ok: true, id: updated.id, status }, { headers: privateCacheHeaders });
  } catch (error) {
    console.error('审核文件失败:', error);
    return NextResponse.json({ error: '审核失败，请稍后重试' }, { status: 500, headers: privateCacheHeaders });
  }
}
