'use client';

import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase';
import { useAuth } from '@/lib/AuthContext';
import { fetchForViewer } from '@/lib/read-api-client';
import { sendNotification } from '@/lib/notifications';
import FileList from '@/components/FileList';

type FileRecord = {
  id: number;
  file_name: string;
  file_url: string;
  created_at: string;
  uploaded_by?: string;
  uploader_name?: string;
  status?: string;
};

type Tag = { id: number; name: string; is_admin_only: boolean };

export default function AdminDownloadsPage() {
  const [file, setFile] = useState<File | null>(null); const fileRef = useRef<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [privacyType, setPrivacyType] = useState('public');
  const [error, setError] = useState(''); const [success, setSuccess] = useState('');
  const [pendingCount, setPendingCount] = useState(0);
  const [refreshKey, setRefreshKey] = useState(0);
  const [tags, setTags] = useState<Tag[]>([]);
  const [selectedTags, setSelectedTags] = useState<number[]>([]);
  const { user, profile, loading: authLoading } = useAuth(); const isAdmin = profile?.role === 'admin';
  const router = useRouter(); const supabase = createClient();

  useEffect(() => {
    if (authLoading) return;
    if (!user) { router.push('/auth'); return; }
    if (!isAdmin) { router.push('/'); return; }
  }, [user, isAdmin, router, authLoading]);

  const FORBIDDEN_VIDEO = ['mp4', 'webm', 'mov', 'avi', 'mkv', 'wmv', 'flv', 'm4v', '3gp'];
  const FORBIDDEN_ARCHIVE = ['zip', 'rar', '7z', 'tar', 'gz', 'bz2', 'xz', 'iso', 'cab', 'arj'];
  const FORBIDDEN_EXECUTABLE = ['exe', 'dll', 'msi', 'bat', 'cmd', 'ps1', 'scr', 'com', 'vbs', 'pif', 'reg', 'app'];

  // 获取待审核数量
  useEffect(() => {
    if (authLoading || !isAdmin) return;
    fetchForViewer('/api/admin/downloads')
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((data) => {
        setPendingCount(data.pendingCount || 0);
        setTags(data.tags || []);
      })
      .catch((error) => console.error('加载下载管理数据失败:', error));
  }, [authLoading, isAdmin]);

  if (!user || !isAdmin) return null;

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    const selectedFile = fileRef.current || file;
    if (!selectedFile || !selectedFile.name) { setError('请选择一个文件'); return; }
    const ext = selectedFile.name.split('.').pop()?.toLowerCase() || '';
    if (FORBIDDEN_VIDEO.includes(ext)) { setError('禁止上传视频文件'); return; }
    if (FORBIDDEN_ARCHIVE.includes(ext)) { setError('禁止上传压缩包文件（安全风险）'); return; }
    if (FORBIDDEN_EXECUTABLE.includes(ext)) { setError('禁止上传可执行文件（安全风险）'); return; }
    const imgExts = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp', 'ico'];
    if (imgExts.includes(ext) && selectedFile.size > 100 * 1024 * 1024) { setError('图片文件不得超过 100MB'); return; }
    setUploading(true); setError(''); setSuccess('');
    const fileExt = selectedFile.name.split('.').pop(); const fileName = `${Date.now()}-${Math.random().toString(36).substring(2)}.${fileExt}`;
    const filePath = `public/${fileName}`;
    const { error: uploadError } = await supabase.storage.from('downloads').upload(filePath, selectedFile);
    if (uploadError) { setError(`上传失败: ${uploadError.message}`); setUploading(false); return; }
    const { data: urlData } = supabase.storage.from('downloads').getPublicUrl(filePath);
    // 管理员上传直接通过
    const { error: dbError, data: inserted } = await supabase.from('downloads').insert({ file_name: selectedFile.name, file_url: urlData.publicUrl, uploaded_by: user?.id, status: 'approved', privacy_type: privacyType }).select('id').single();
    if (dbError) { setError(`数据库写入失败: ${dbError.message}`); setUploading(false); return; }
    // 保存标签
    if (selectedTags.length > 0 && inserted) {
      await supabase.from('download_tags').insert(
        selectedTags.map(tagId => ({ download_id: inserted.id, tag_id: tagId }))
      );
    }
    setSuccess('文件上传成功！'); fileRef.current = null; setFile(null); setSelectedTags([]);
    const fi = document.getElementById('fileInput') as HTMLInputElement; if (fi) fi.value = ''; setRefreshKey(k => k + 1);
    setUploading(false);
  };

  const getToken = async () => { const { data } = await supabase.auth.getSession(); return data.session?.access_token || ''; };

  const handleApprove = async (file: FileRecord) => {
    const { error } = await supabase.from('downloads').update({ status: 'approved' }).eq('id', file.id);
    if (error) return;
    setPendingCount(c => c - 1);
    if (file.uploaded_by) {
      const token = await getToken();
      await sendNotification({
        recipient_id: file.uploaded_by, type: 'file_approved',
        title: '文件审核通过', content: `你上传的文件《${file.file_name}》已通过审核`, link: '/downloads',
      }, token);
    }
    setRefreshKey(k => k + 1);
  };

  const handleReject = async (file: FileRecord) => {
    if (!window.confirm(`确定拒绝文件《${file.file_name}》吗？`)) return;
    const { error } = await supabase.from('downloads').update({ status: 'rejected' }).eq('id', file.id);
    if (error) return;
    setPendingCount(c => c - 1);
    if (file.uploaded_by) {
      const token = await getToken();
      await sendNotification({
        recipient_id: file.uploaded_by, type: 'file_rejected',
        title: '文件未通过审核', content: `你上传的文件《${file.file_name}》未通过审核，请修改后重试`, link: '/downloads',
      }, token);
    }
    setRefreshKey(k => k + 1);
  };

  return (
    <div className="page-shell">
      <button onClick={() => router.back()} className="font-[family-name:var(--font-heading)] text-[20px] inline-block mb-8 transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-muted)' }}>返回</button>
      <h1 className="font-[family-name:var(--font-heading)] text-[28px] sm:text-[36px] font-normal tracking-[-0.02em] leading-[1.1] mb-10" style={{ color: 'var(--color-ink)' }}>下载管理</h1>

      {/* 上传区 */}
      <div className="rounded-xl p-6 mb-8" style={{ background: 'var(--color-canvas)', border: '1px solid var(--color-hairline)' }}>
        <h2 className="font-[family-name:var(--font-heading)] text-[24px] font-normal mb-4" style={{ color: 'var(--color-ink)' }}>上传新文件（直接通过）</h2>
        <form onSubmit={handleUpload} className="space-y-4">
          <input type="file" onChange={(e) => { const f = e.target.files?.[0] || null; fileRef.current = f; setFile(f); }} className="text-[20px] mb-3 block" style={{ color: 'var(--color-body)' }} />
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
        <FileList key={`pending-${refreshKey}`} filterStatus="pending" showUploader showTags onApprove={handleApprove} onReject={handleReject} />
      </div>

      {/* 所有文件 */}
      <h2 className="font-[family-name:var(--font-heading)] text-[24px] font-normal mb-4" style={{ color: 'var(--color-ink)' }}>所有文件</h2>
      <FileList key={`all-${refreshKey}`} showUploader showTags />
    </div>
  );
}
