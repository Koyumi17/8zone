'use client';

import { useVerifySecurity } from '@/lib/useVerifySecurity';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase';
import { useAuth } from '@/lib/AuthContext';
import FilePreview from '@/components/FilePreview';
import { sendNotification } from '@/lib/notifications';
import UserAvatar from '@/components/UserAvatar';
import { fetchForViewer } from '@/lib/read-api-client';
import type { FileStatus } from '@/lib/database.types';
import type { DownloadFile, DownloadTag } from '@/lib/downloads-data';

type Tag = DownloadTag;
type FileRecord = DownloadFile;

type Props = {
  /** 仅显示指定状态的文件（管理员审核页用） */
  filterStatus?: FileStatus;
  /** 是否显示上传者信息 */
  showUploader?: boolean;
  /** 是否显示标签 */
  showTags?: boolean;
  /** 按标签名筛选 */
  filterTag?: string;
  /** 审批回调 */
  onApprove?: (file: FileRecord) => void | Promise<void>;
  onReject?: (file: FileRecord) => void | Promise<void>;
  /** 由父组件直接提供文件（审核页用），提供时不再自行请求列表 */
  files?: FileRecord[];
  /** 仅自取列表时使用：改变该值可原位刷新，不清空现有内容 */
  refreshKey?: number;
};

function fileIcon(name: string): string {
  const ext = name.split('.').pop()?.toLowerCase() || '';
  if (ext === 'pdf') return '📕';
  if (['doc', 'docx', 'odt'].includes(ext)) return '📝';
  if (['xls', 'xlsx', 'ods', 'csv'].includes(ext)) return '📊';
  if (['ppt', 'pptx', 'odp'].includes(ext)) return '📽️';
  if (['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp', 'avif'].includes(ext)) return '🖼️';
  if (['mp4', 'webm', 'mov', 'avi', 'mkv'].includes(ext)) return '🎬';
  if (['mp3', 'wav', 'flac', 'aac'].includes(ext)) return '🎵';
  if (['txt', 'md', 'json', 'xml', 'html', 'css', 'js', 'ts', 'py', 'yaml', 'sql'].includes(ext)) return '📃';
  if (['zip', 'rar', '7z', 'tar', 'gz'].includes(ext)) return '📦';
  return '📄';
}

function statusBadge(status: string) {
  if (status === 'pending') return { label: '审核中', bg: 'var(--color-accent-blue)', color: 'white' };
  if (status === 'approved') return { label: '已通过', bg: 'var(--color-accent-green)', color: 'white' };
  return { label: '已拒绝', bg: 'var(--color-error)', color: 'white' };
}
function privacyLabel(type: string | null | undefined) {
  if (type === 'self_only') return '私有';
  if (type === 'key_protected') return '密钥';
  if (type === 'restricted') return '受限';
  return null;
}

const DOWNLOAD_COOLDOWN_MS = 24 * 60 * 60 * 1000; // 24h

export default function FileList({ filterStatus, showUploader, showTags, filterTag, onApprove, onReject, files: providedFiles, refreshKey }: Props) {
  const [files, setFiles] = useState<FileRecord[]>(providedFiles ?? []);
  const [loading, setLoading] = useState(providedFiles === undefined);
  const [actingId, setActingId] = useState<number | null>(null);
  const [reviewError, setReviewError] = useState('');
  const [previewFile, setPreviewFile] = useState<FileRecord | null>(null);
  const { user, profile } = useAuth();
  const { verifySecurityAction } = useVerifySecurity();
  const router = useRouter();
  const isAdmin = profile?.role === 'admin';
  const supabase = createClient();

  useEffect(() => {
    if (providedFiles === undefined) return;
    setLoading(false);
    setFiles(showTags === false ? providedFiles.map((file) => ({ ...file, tags: [] })) : providedFiles);
  }, [providedFiles, showTags]);

  useEffect(() => {
    if (providedFiles !== undefined) return;
    let cancelled = false;
    const fetchFiles = async () => {
      try {
        const params = new URLSearchParams();
        if (filterStatus) params.set('status', filterStatus);
        const qs = params.toString();
        const res = await fetchForViewer(qs ? `/api/downloads?${qs}` : '/api/downloads');
        if (!res.ok) throw new Error(`下载接口返回 ${res.status}`);
        const payload = (await res.json()) as { files: FileRecord[] };
        if (!cancelled) {
          const files = payload.files ?? [];
          setFiles(showTags === false ? files.map((file) => ({ ...file, tags: [] })) : files);
        }
      } catch (err) {
        console.error('获取文件列表失败:', err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    fetchFiles();
    return () => { cancelled = true; };
  }, [filterStatus, showTags, user?.id, providedFiles, refreshKey]);

  const runReview = async (action: ((file: FileRecord) => void | Promise<void>) | undefined, file: FileRecord) => {
    if (!action || actingId !== null) return;
    setActingId(file.id);
    setReviewError('');
    try {
      await action(file);
    } catch (err) {
      setReviewError(err instanceof Error ? err.message : '操作失败，请重试');
    } finally {
      setActingId(null);
    }
  };

  const getToken = async () => { const { data } = await supabase.auth.getSession(); return data.session?.access_token || ''; };

  const handleDownload = async (file: FileRecord) => {
    // Track download (non-author only, with cooldown)
    if (user?.id && file.uploaded_by !== user.id) {
      const since = new Date(Date.now() - DOWNLOAD_COOLDOWN_MS).toISOString();
      const { count } = await supabase
        .from('download_logs')
        .select('id', { count: 'exact', head: true })
        .eq('download_id', file.id)
        .eq('user_id', user.id)
        .gte('downloaded_at', since);
      if (!count || count === 0) {
        await supabase.from('download_logs').insert({ download_id: file.id, user_id: user.id });
        await supabase.rpc('increment_download_count', { download_id: file.id });
        setFiles(prev => prev.map(f => f.id === file.id ? { ...f, download_count: (f.download_count || 0) + 1 } : f));
      }
    }
    // Actually download
    try {
      const res = await fetch(file.file_url);
      const blob = await res.blob();
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = file.file_name;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(blobUrl);
    } catch {
      window.open(file.file_url, '_blank');
    }
  };

  const handleVote = async (file: FileRecord, value: 1 | -1) => {
    if (!user) { router.push('/auth'); return; }
    if (file.uploaded_by === user.id) return;
    const cv = file.user_vote;
    let nv: number | null = value;
    if (cv === value) nv = null;
    const os = file.score || 0;
    setFiles(prev => prev.map(f =>
      f.id === file.id ? { ...f, score: os + ((nv || 0) - (cv || 0)), user_vote: nv } : f
    ));
    const { error } = nv === null
      ? await supabase.from('download_votes').delete().eq('download_id', file.id).eq('user_id', user.id)
      : await supabase.from('download_votes').upsert({ download_id: file.id, user_id: user.id, vote_value: nv }, { onConflict: 'download_id, user_id' });
    if (error) console.error('Vote error:', error.message);
  };

  const handleDelete = async (file: FileRecord) => {
    if (!user) return;
    const ok = await verifySecurityAction(user.id);
    if (!ok) return;
    const urlParts = file.file_url.split('/public/downloads/');
    if (urlParts.length < 2) return;
    const filePath = `public/${urlParts[1]}`;
    const { error: storageError } = await supabase.storage.from('downloads').remove([filePath]);
    if (storageError) return;
    const { data: deleted, error: dbError } = await supabase.from('downloads').delete().eq('id', file.id).select();
    if (dbError || !deleted || deleted.length === 0) return;
    setFiles(files.filter(f => f.id !== file.id));
    if (file.uploaded_by && file.uploaded_by !== user.id) {
      const token = await getToken();
      if (token) await sendNotification({
        recipient_id: file.uploaded_by,
        type: 'system',
        title: '你的文件已被删除',
        content: `你上传的文件《${file.file_name}》已被管理员删除`,
        link: '/downloads',
      }, token);
    }
  };

  if (loading) return <p className="text-center py-8" style={{ color: 'var(--color-muted)' }}>加载中...</p>;

  const displayFiles = filterTag ? files.filter(f => f.tags?.some(t => t.name === filterTag)) : files;

  if (displayFiles.length === 0) return <p className="text-center py-8" style={{ color: 'var(--color-muted)' }}>
    {filterTag ? <>没有 <span style={{ color: 'var(--color-accent)' }}>#{filterTag}</span> 标签的文件</> : '暂无文件'}
  </p>;

  return (
    <div className="space-y-3">
      {reviewError && <p className="text-[20px] text-red-500" role="alert">{reviewError}</p>}
      {displayFiles.map((file) => {
        const badge = file.status && file.status !== 'approved' ? statusBadge(file.status) : null;
        const privLabel = privacyLabel(file.privacy_type);
        return (
        <div key={file.id} className="flex flex-col sm:flex-row sm:items-center sm:justify-between p-3 sm:p-4 rounded-xl card-lift" style={{ background: 'var(--color-canvas)', border: '1px solid var(--color-hairline)' }}>
          <div className="flex items-center gap-3 min-w-0">
            <span className="flex-shrink-0 text-[24px]">{fileIcon(file.file_name)}</span>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <p className="font-[family-name:var(--font-heading)] text-[20px] font-normal truncate" style={{ color: 'var(--color-ink)' }}>{file.file_name}</p>
                {badge && (
                  <span className="inline-block px-2 py-0.5 rounded text-[16px] font-medium flex-shrink-0" style={{ background: badge.bg, color: badge.color }}>{badge.label}</span>
                )}
                {privLabel && (
                  <span className="inline-block px-2 py-0.5 rounded text-[16px] font-medium flex-shrink-0" style={{ color: 'var(--color-muted)', background: 'var(--color-surface)' }}>{privLabel}</span>
                )}
              </div>
              <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[16px] sm:text-[20px]" style={{ color: 'var(--color-muted)' }}>
                {new Date(file.created_at).toLocaleDateString('zh-CN')}
                {showUploader && file.uploader_name && file.uploaded_by && (
                  <span className="inline-flex items-center gap-1">
                    <span>·</span>
                    <UserAvatar userId={file.uploaded_by} username={file.uploader_name} avatarUrl={file.uploader_avatar} size={20} />
                    <button onClick={(e) => { e.stopPropagation(); router.push(`/profile/${file.uploaded_by}`); }} className="transition-colors duration-200 hover:opacity-70">{file.uploader_name}</button>
                  </span>
                )}
                {file.tags && file.tags.length > 0 && (
                  <span className="ml-2 inline-flex flex-wrap gap-1 align-middle">
                    {file.tags.map(t => (
                      <span key={t.id} className="inline-block px-1.5 py-0.5 text-[16px]"
                        style={{ color: t.is_admin_only ? 'var(--color-error)' : 'var(--color-muted)', background: 'var(--color-surface)' }}
                      >#{t.name}</span>
                    ))}
                  </span>
                )}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0 mt-2 sm:mt-0 sm:ml-4">
            {onApprove && onReject ? (
              <>
                <button onClick={() => setPreviewFile(file)} className="inline-flex items-center justify-center h-9 px-4 rounded-lg text-[20px] font-medium transition-colors duration-200" style={{ background: 'var(--color-surface)', color: 'var(--color-accent)' }}>预览</button>
                <button onClick={() => runReview(onApprove, file)} disabled={actingId !== null} className="inline-flex items-center justify-center h-9 px-4 rounded-lg text-[20px] font-medium text-white transition-colors duration-200 disabled:opacity-50" style={{ background: 'var(--color-accent)' }}>{actingId === file.id ? '处理中...' : '通过'}</button>
                <button onClick={() => runReview(onReject, file)} disabled={actingId !== null} className="inline-flex items-center justify-center h-9 px-4 rounded-lg text-[20px] font-medium text-white transition-colors duration-200 disabled:opacity-50" style={{ background: 'var(--color-error)' }}>{actingId === file.id ? '处理中...' : '拒绝'}</button>
              </>
            ) : (
              <>
                {/* Vote buttons */}
                <button onClick={() => handleVote(file, 1)} className="text-[16px] sm:text-[20px] px-1.5 py-0.5 transition-colors duration-200" style={{ color: file.user_vote === 1 ? 'var(--color-accent)' : 'var(--color-muted)' }}>
                  好评{(file.score && file.score > 0) ? ` ${file.score}` : ''}
                </button>
                <button onClick={() => handleVote(file, -1)} className="text-[16px] sm:text-[20px] px-1.5 py-0.5 transition-colors duration-200" style={{ color: file.user_vote === -1 ? 'var(--color-error)' : 'var(--color-muted)' }}>
                  差评{(file.score && file.score < 0) ? ` ${Math.abs(file.score)}` : ''}
                </button>
                {/* Download count */}
                <span className="text-[16px] sm:text-[20px]" style={{ color: 'var(--color-muted)' }} title="下载次数">
                  下载 {(file.download_count || 0)}
                </span>
                <button onClick={() => setPreviewFile(file)} className="inline-flex items-center justify-center h-9 px-4 rounded-lg text-[20px] font-medium transition-colors duration-200" style={{ background: 'var(--color-surface)', color: 'var(--color-accent)' }}>预览</button>
                <button onClick={() => handleDownload(file)} className="inline-flex items-center justify-center h-9 px-4 rounded-lg text-[20px] font-medium text-white transition-colors duration-200" style={{ background: 'var(--color-accent)' }}>下载</button>
                {(isAdmin || (user && file.uploaded_by === user.id)) && (
                  <button onClick={() => handleDelete(file)} className="inline-flex items-center justify-center h-9 px-4 rounded-lg text-[20px] font-medium text-white transition-colors duration-200" style={{ background: 'var(--color-error)' }}>删除</button>
                )}
              </>
            )}
          </div>
        </div>
      )})}
      <FilePreview fileName={previewFile?.file_name || ''} fileUrl={previewFile?.file_url || ''} open={!!previewFile} onClose={() => setPreviewFile(null)} />
    </div>
  );
}
