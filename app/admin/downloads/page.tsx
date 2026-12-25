'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase';
import { useAuth } from '@/lib/AuthContext';
import { fetchForViewer } from '@/lib/read-api-client';
import FileList from '@/components/FileList';
import { validateDownloadUpload } from '@/lib/download-upload';
import { uploadDownloadFile } from '@/lib/download-upload-client';
import type { DownloadFile } from '@/lib/downloads-data';

type FileRecord = DownloadFile;
type Tag = { id: number; name: string; is_admin_only: boolean };

type AdminDownloadsPayload = {
  pendingCount: number;
  tags: Tag[];
  pendingFiles: FileRecord[];
  allFiles: FileRecord[];
};

export default function AdminDownloadsPage() {
  const [file, setFile] = useState<File | null>(null); const fileRef = useRef<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [privacyType, setPrivacyType] = useState('public');
  const [error, setError] = useState(''); const [success, setSuccess] = useState('');
  const [pendingFiles, setPendingFiles] = useState<FileRecord[]>([]);
  const [allFiles, setAllFiles] = useState<FileRecord[]>([]);
  const [dataLoading, setDataLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [tags, setTags] = useState<Tag[]>([]);
  const [selectedTags, setSelectedTags] = useState<number[]>([]);
  const { user, profile, loading: authLoading } = useAuth(); const isAdmin = profile?.role === 'admin';
  const router = useRouter(); const supabase = createClient();
  const pendingCount = pendingFiles.length;

  useEffect(() => {
    if (authLoading) return;
    if (!user) { router.push('/auth'); return; }
    if (!isAdmin) { router.push('/'); return; }
  }, [user, isAdmin, router, authLoading]);

  const loadDownloads = useCallback(async (silent = false) => {
    if (authLoading || !isAdmin) return;
    if (!silent) setDataLoading(true);
    try {
      const res = await fetchForViewer('/api/admin/downloads');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json() as Partial<AdminDownloadsPayload>;
      setPendingFiles(Array.isArray(data.pendingFiles) ? data.pendingFiles : []);
      setAllFiles(Array.isArray(data.allFiles) ? data.allFiles : []);
      setTags(Array.isArray(data.tags) ? data.tags : []);
      setLoadError('');
    } catch (loadError) {
      console.error('加载下载管理数据失败:', loadError);
      if (!silent) setLoadError('下载管理数据加载失败，请重试');
    } finally {
      if (!silent) setDataLoading(false);
    }
  }, [authLoading, isAdmin]);

  // 待审核、全部文件、标签和上传者由同一个聚合接口一次返回。
  useEffect(() => { void loadDownloads(); }, [loadDownloads]);

  if (!user || !isAdmin) return null;

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    const selectedFile = fileRef.current || file;
    if (!selectedFile || !selectedFile.name) { setError('请选择一个文件'); return; }
    const validationError = validateDownloadUpload(selectedFile.name, selectedFile.size, isAdmin);
    if (validationError) { setError(validationError); return; }

    setUploading(true); setError(''); setSuccess('');
    const { data: { session } } = await supabase.auth.getSession();
    const token = session?.access_token || '';
    if (!token) { setError('登录状态已失效，请刷新页面重试'); setUploading(false); return; }
    try {
      // 管理员上传由服务端按角色直接标记为已通过。
      await uploadDownloadFile({ supabase, token, file: selectedFile, privacyType, tagIds: selectedTags });
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : '上传失败，请稍后重试');
      setUploading(false);
      return;
    }

    setSuccess('文件上传成功！'); fileRef.current = null; setFile(null); setSelectedTags([]);
    const fi = document.getElementById('fileInput') as HTMLInputElement; if (fi) fi.value = '';
    setUploading(false);
    void loadDownloads(true);
  };

  const getToken = async () => { const { data } = await supabase.auth.getSession(); return data.session?.access_token || ''; };

  const reviewFile = async (target: FileRecord, status: 'approved' | 'rejected') => {
    const previousPending = pendingFiles;
    const previousAll = allFiles;
    // 先更新界面：待审核卡立即消失、全部列表的徽标立即变化，不等服务端往返。
    setPendingFiles((prev) => prev.filter((item) => item.id !== target.id));
    setAllFiles((prev) => prev.map((item) => (item.id === target.id ? { ...item, status } : item)));

    try {
      const token = await getToken();
      if (!token) throw new Error('登录状态已失效，请刷新页面重试');
      const res = await fetch('/api/admin/downloads/review', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: target.id, status }),
      });
      const payload = await res.json().catch(() => null) as { error?: string } | null;
      if (!res.ok) throw new Error(payload?.error || '审核失败，请稍后重试');
    } catch (reviewError) {
      setPendingFiles(previousPending);
      setAllFiles(previousAll);
      void loadDownloads(true);
      throw reviewError;
    }
  };

  const handleApprove = async (target: FileRecord) => {
    await reviewFile(target, 'approved');
  };

  const handleReject = async (target: FileRecord) => {
    if (!window.confirm(`确定拒绝文件《${target.file_name}》吗？`)) return;
    await reviewFile(target, 'rejected');
  };

  return (
    <div className="page-shell">
      <button onClick={() => router.back()} className="font-[family-name:var(--font-heading)] text-[20px] inline-block mb-8 transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-muted)' }}>返回</button>
      <h1 className="font-[family-name:var(--font-heading)] text-[28px] sm:text-[36px] font-normal tracking-[-0.02em] leading-[1.1] mb-10" style={{ color: 'var(--color-ink)' }}>下载管理</h1>

      {/* 上传区 */}
      <div className="rounded-xl p-6 mb-8" style={{ background: 'var(--color-canvas)', border: '1px solid var(--color-hairline)' }}>
        <h2 className="font-[family-name:var(--font-heading)] text-[24px] font-normal mb-4" style={{ color: 'var(--color-ink)' }}>上传新文件（直接通过）</h2>
        <form onSubmit={handleUpload} className="space-y-4">
          <input id="fileInput" type="file" onChange={(e) => { const f = e.target.files?.[0] || null; fileRef.current = f; setFile(f); }} className="text-[20px] mb-3 block" style={{ color: 'var(--color-body)' }} />
          {!file && (
          <div
            className={`border-2 border-dashed rounded-xl p-4 sm:p-6 text-center transition-all duration-200 ${dragOver ? 'opacity-80' : ''}`}
            style={{ borderColor: dragOver ? 'var(--color-accent)' : 'var(--color-hairline)', background: dragOver ? 'var(--color-surface)' : 'var(--color-canvas)' }}
            onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => { e.preventDefault(); setDragOver(false); const dropped = e.dataTransfer.files?.[0]; if (dropped) { fileRef.current = dropped; setFile(dropped); } }}
          >
            <p className="text-[20px]" style={{ color: 'var(--color-muted)' }}>或拖拽文件到此处</p>
          </div>
          )}
          {file && (
          <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 p-3 rounded-lg" style={{ background: 'var(--color-surface)' }}>
            <span className="text-[16px] sm:text-[20px] font-medium truncate" style={{ color: 'var(--color-ink)' }}>{file.name}</span>
            <span className="text-[16px] sm:text-[20px] flex-shrink-0" style={{ color: 'var(--color-muted)' }}>{file.size > 0 ? `${(file.size / 1024 / 1024).toFixed(2)} MB` : '大小未知'}</span>
            <button type="button" onClick={() => { fileRef.current = null; setFile(null); }} className="text-[16px] sm:text-[20px] font-medium transition-colors duration-200 hover:opacity-70 self-start sm:self-auto" style={{ color: 'var(--color-error)' }}>移除</button>
          </div>
          )}
          {error && <p className="text-[20px] text-red-500">{error}</p>}
          {success && <p className="text-[20px]" style={{ color: 'var(--color-accent)' }}>{success}</p>}

          {/* 标签选择 */}
          <div className="p-3" style={{ background: 'var(--color-surface)', border: '1px solid var(--color-hairline)' }}>
            <p className="text-[20px] font-medium mb-2" style={{ color: 'var(--color-ink)' }}>标签（已选 {selectedTags.length}）</p>
            <div className="flex flex-wrap gap-1.5">
              {tags.map(tag => (
                <button type="button" key={tag.id}
                  onClick={() => setSelectedTags(prev => prev.includes(tag.id) ? prev.filter(id => id !== tag.id) : [...prev, tag.id])}
                  className="px-2.5 py-1 text-[20px] transition-colors duration-200"
                  style={{
                    background: selectedTags.includes(tag.id) ? 'var(--color-accent)' : 'var(--color-canvas)',
                    color: selectedTags.includes(tag.id) ? 'white' : tag.is_admin_only ? 'var(--color-error)' : 'var(--color-body)',
                    border: `1px solid ${tag.is_admin_only ? 'var(--color-error)' : 'var(--color-hairline)'}`,
                  }}
                >#{tag.name}</button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="text-[20px] font-medium" style={{ color: 'var(--color-ink)' }}>可见性</span>
            <select value={privacyType} onChange={(e) => setPrivacyType(e.target.value)}
              className="px-3 py-1.5 text-[20px] cursor-pointer rounded" style={{ background: 'var(--color-surface)', border: '1px solid var(--color-hairline)', color: 'var(--color-body)' }}>
              <option value="public">公开</option>
              <option value="self_only">仅自己可见</option>
            </select>
          </div>

          <button type="submit" disabled={uploading} className="px-6 py-2 text-[20px] font-medium text-white rounded-lg transition-colors duration-200 disabled:opacity-50" style={{ background: 'var(--color-accent)' }}>{uploading ? '上传中...' : '上传'}</button>
        </form>
      </div>

      {/* 待审核区 */}
      <div className="rounded-xl p-6 mb-8" style={{ background: 'var(--color-canvas)', border: '1px solid var(--color-hairline)' }}>
        <h2 className="font-[family-name:var(--font-heading)] text-[24px] font-normal mb-4" style={{ color: 'var(--color-ink)' }}>
          待审核文件
          {pendingCount > 0 && <span className="ml-2 inline-flex items-center justify-center w-7 h-7 rounded-full text-[16px] font-medium text-white" style={{ background: 'var(--color-error)' }}>{pendingCount}</span>}
        </h2>
        {loadError && (
          <p className="text-[20px] mb-3" style={{ color: 'var(--color-error)' }} role="alert">
            {loadError}
            <button type="button" onClick={() => void loadDownloads()} className="ml-2 underline">重试</button>
          </p>
        )}
        {dataLoading ? (
          <p className="text-center py-8" style={{ color: 'var(--color-muted)' }}>加载中...</p>
        ) : (
          <FileList files={pendingFiles} showUploader showTags onApprove={handleApprove} onReject={handleReject} />
        )}
      </div>

      {/* 所有文件 */}
      <h2 className="font-[family-name:var(--font-heading)] text-[24px] font-normal mb-4" style={{ color: 'var(--color-ink)' }}>所有文件</h2>
      {dataLoading ? (
        <p className="text-center py-8" style={{ color: 'var(--color-muted)' }}>加载中...</p>
      ) : (
        <FileList files={allFiles} showUploader showTags />
      )}
    </div>
  );
}
