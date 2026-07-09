'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { createClient } from '@/lib/supabase';
import { useAuth } from '@/lib/AuthContext';
import { sendNotification } from '@/lib/notifications';
import FileList from '@/components/FileList';

const FORBIDDEN_VIDEO = ['mp4', 'webm', 'mov', 'avi', 'mkv', 'wmv', 'flv', 'm4v', '3gp'];
const FORBIDDEN_ARCHIVE = ['zip', 'rar', '7z', 'tar', 'gz', 'bz2', 'xz', 'iso', 'cab', 'arj'];

export default function DownloadsPage() {
  const { user, profile } = useAuth();
  const isAdmin = profile?.role === 'admin';
  const router = useRouter();
  const supabase = createClient();

  const [showUpload, setShowUpload] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [uploadSuccess, setUploadSuccess] = useState('');

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file || !user) { setUploadError('请选择一个文件'); return; }
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    if (FORBIDDEN_VIDEO.includes(ext)) { setUploadError('禁止上传视频文件'); return; }
    if (FORBIDDEN_ARCHIVE.includes(ext)) { setUploadError('禁止上传压缩包文件（安全风险）'); return; }
    const imgExts = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp', 'ico'];
    if (imgExts.includes(ext) && file.size > 100 * 1024 * 1024) { setUploadError('图片文件不得超过 100MB'); return; }

    setUploading(true); setUploadError(''); setUploadSuccess('');
    const fileExt = file.name.split('.').pop();
    const fileName = `${Date.now()}-${Math.random().toString(36).substring(2)}.${fileExt}`;
    const filePath = `public/${fileName}`;
    const { error: uploadErr } = await supabase.storage.from('downloads').upload(filePath, file);
    if (uploadErr) { setUploadError(`上传失败: ${uploadErr.message}`); setUploading(false); return; }
    const { data: urlData } = supabase.storage.from('downloads').getPublicUrl(filePath);
    const { error: dbError } = await supabase.from('downloads').insert({
      file_name: file.name,
      file_url: urlData.publicUrl,
      uploaded_by: user.id,
      status: 'pending',
    });
    if (dbError) { setUploadError(`提交失败: ${dbError.message}`); setUploading(false); return; }
    setUploadSuccess('文件已提交，等待管理员审核');
    setFile(null);
    setShowUpload(false);
    setUploading(false);

    // 通知所有管理员有新文件待审核
    const { data: admins } = await supabase.from('profiles').select('id').in('role', ['admin', 'moderator']);
    if (admins && admins.length > 0) {
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token || '';
      for (const admin of admins) {
        await sendNotification({
          recipient_id: admin.id, type: 'file_pending',
          title: '有新文件待审核', content: `${profile?.username || user.email} 上传了《${file.name}》，等待审核`, link: '/admin/downloads',
        }, token);
      }
    }
  };

  const inputClass = "w-full px-4 py-3 text-[20px] transition-all duration-200";

  return (
    <div className="max-w-3xl mx-auto px-6 py-24">
      <Link href="/" className="font-[family-name:var(--font-heading)] text-[20px] inline-block mb-8 transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-muted)' }}>返回首页</Link>
      <div className="flex items-center justify-between mb-12">
        <div>
          <h1 className="font-[family-name:var(--font-heading)] text-[36px] sm:text-[48px] font-normal tracking-[-0.02em] leading-[1.1]" style={{ color: 'var(--color-ink)' }}>下载中心</h1>
          <p className="font-[family-name:var(--font-body)] text-[20px] mt-2" style={{ color: 'var(--color-muted)' }}>长篇文章，申论，散文小说</p>
          <p className="font-[family-name:var(--font-body)] text-[20px] mt-1" style={{ color: 'var(--color-muted)' }}>禁止上传视频及压缩包，图片不超过 100MB</p>
        </div>
        <div className="flex gap-2">
          {user && (
            <button onClick={() => setShowUpload(!showUpload)} className="inline-flex items-center justify-center h-10 px-5 rounded-lg text-[20px] font-medium text-white transition-colors duration-200" style={{ background: 'var(--color-accent)' }}>
              {showUpload ? '取消上传' : '上传文件'}
            </button>
          )}
          {isAdmin && (
            <button onClick={() => router.push('/admin/downloads')} className="inline-flex items-center justify-center h-10 px-5 rounded-lg text-[20px] font-medium transition-colors duration-200" style={{ color: 'var(--color-accent)', border: '1px solid var(--color-accent)' }}>管理</button>
          )}
        </div>
      </div>

      {/* 上传区域 */}
      {showUpload && (
        <div className="rounded-xl p-6 mb-8" style={{ background: 'var(--color-canvas)', border: '1px solid var(--color-hairline)' }}>
          <h2 className="font-[family-name:var(--font-heading)] text-[24px] font-normal mb-4" style={{ color: 'var(--color-ink)' }}>上传文件</h2>
          <p className="text-[20px] mb-3" style={{ color: 'var(--color-muted)' }}>上传后需管理员审核通过才会公开显示</p>
          <form onSubmit={handleUpload} className="space-y-4">
            <div
              className={`relative border-2 border-dashed rounded-xl p-8 text-center transition-all duration-200 cursor-pointer ${dragOver ? 'opacity-80' : ''}`}
              style={{ borderColor: dragOver ? 'var(--color-accent)' : 'var(--color-hairline)', background: dragOver ? 'var(--color-surface)' : 'var(--color-canvas)' }}
              onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => { e.preventDefault(); setDragOver(false); const dropped = e.dataTransfer.files?.[0]; if (dropped) setFile(dropped); }}
              onClick={() => document.getElementById('publicFileInput')?.click()}
            >
              <span className="text-4xl block mb-3">📁</span>
              <p className="font-[family-name:var(--font-body)] text-[20px] font-medium mb-1" style={{ color: 'var(--color-ink)' }}>
                {file ? file.name : '点击或拖拽文件到此处'}
              </p>
              <p className="text-[20px]" style={{ color: 'var(--color-muted)' }}>
                {file ? `${(file.size / 1024 / 1024).toFixed(1)} MB` : '支持文档/图片/文本/音频'}
              </p>
              <input id="publicFileInput" type="file" onChange={(e) => setFile(e.target.files?.[0] || null)} className="sr-only" required />
            </div>
            {uploadError && <p className="text-[20px] text-red-500">{uploadError}</p>}
            {uploadSuccess && <p className="text-[20px]" style={{ color: 'var(--color-accent)' }}>{uploadSuccess}</p>}
            <button type="submit" disabled={uploading || !file} className="px-6 py-2 text-[20px] font-medium text-white rounded-lg transition-colors duration-200 disabled:opacity-50" style={{ background: 'var(--color-accent)' }}>
              {uploading ? '上传中...' : '提交审核'}
            </button>
          </form>
        </div>
      )}

      <FileList />
    </div>
  );
}
