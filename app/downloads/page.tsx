'use client';

import { Suspense, useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { createClient } from '@/lib/supabase';
import { useAuth } from '@/lib/AuthContext';
import { sendNotification } from '@/lib/notifications';
import FileList from '@/components/FileList';

// 普通用户仅允许上传 FilePreview 支持预览的类型
const ALLOWED_EXTENSIONS = [
  'pdf',
  'png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp', 'ico', 'avif',
  'txt', 'md', 'markdown', 'csv', 'json', 'xml', 'html', 'css', 'js', 'ts', 'tsx', 'jsx', 'py', 'yaml', 'yml', 'sql',
  'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'odt', 'ods', 'odp',
  'mp3', 'wav', 'flac', 'aac', 'ogg',
];
const IMG_EXTS = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp', 'ico', 'avif'];

type Tag = { id: number; name: string; is_admin_only: boolean };

function DownloadsContent() {
  const { user, profile } = useAuth();
  const isAdmin = profile?.role === 'admin';
  const router = useRouter();
  const searchParams = useSearchParams();
  const activeTag = searchParams.get('tag');
  const supabase = createClient();

  const [showUpload, setShowUpload] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const fileRef = useRef<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [uploadSuccess, setUploadSuccess] = useState('');
  const [privacyType, setPrivacyType] = useState('public');

  // 标签
  const [tags, setTags] = useState<Tag[]>([]);
  const [selectedTags, setSelectedTags] = useState<number[]>([]);
  const [tagRequestName, setTagRequestName] = useState('');
  const [tagRequestMsg, setTagRequestMsg] = useState('');

  useEffect(() => {
    let cancelled = false;
    fetch('/api/tags')
      .then((res) => res.json() as Promise<{ tags?: Tag[] }>)
      .then((data) => { if (!cancelled) setTags(data.tags || []); })
      .catch((error) => console.error('标签加载失败:', error));
    return () => { cancelled = true; };
  }, []);

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    const selectedFile = fileRef.current || file; // ref 优先，避免 state 异步丢失
    if (!selectedFile || !selectedFile.name || !user) { setUploadError('请选择一个文件'); return; }
    const ext = selectedFile.name.split('.').pop()?.toLowerCase() || '';
    if (!ALLOWED_EXTENSIONS.includes(ext)) { setUploadError('不支持的文件类型，仅允许上传可预览的文档、图片、文本或音频文件'); return; }
    if (IMG_EXTS.includes(ext) && selectedFile.size > 100 * 1024 * 1024) { setUploadError('图片文件不得超过 100MB'); return; }

    setUploading(true); setUploadError(''); setUploadSuccess('');
    const fileExt = selectedFile.name.split('.').pop();
    const fileName = `${Date.now()}-${Math.random().toString(36).substring(2)}.${fileExt}`;
    const filePath = `public/${fileName}`;
    const { error: uploadErr } = await supabase.storage.from('downloads').upload(filePath, selectedFile);
    if (uploadErr) { setUploadError(`上传失败: ${uploadErr.message}`); setUploading(false); return; }
    const { data: urlData } = supabase.storage.from('downloads').getPublicUrl(filePath);
    const { error: dbError, data: inserted } = await supabase.from('downloads').insert({
      file_name: selectedFile.name,
      file_url: urlData.publicUrl,
      uploaded_by: user.id,
      status: 'pending',
      privacy_type: privacyType,
    }).select('id').single();
    if (dbError) { setUploadError(`提交失败: ${dbError.message}`); setUploading(false); return; }

    // 保存标签
    if (selectedTags.length > 0 && inserted) {
      await supabase.from('download_tags').insert(
        selectedTags.map(tagId => ({ download_id: inserted.id, tag_id: tagId }))
      );
    }

    setUploadSuccess('文件已提交，等待管理员审核');
    fileRef.current = null; setFile(null);
    setSelectedTags([]);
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
          title: '有新文件待审核', content: `${profile?.username || user.email} 上传了《${selectedFile.name}》，等待审核`, link: '/admin/downloads',
        }, token);
      }
    }
  };

  const toggleTag = (tagId: number) => {
    setSelectedTags(prev => prev.includes(tagId) ? prev.filter(id => id !== tagId) : [...prev, tagId]);
  };

  const requestTag = async () => {
    const name = tagRequestName.trim();
    if (!name || !user) return;
    if (!window.confirm(`确定请求添加标签 #${name} 吗？`)) return;
    const { error: reqError } = await supabase.from('tag_requests').insert({ name, requested_by: user.id });
    if (reqError) { setTagRequestMsg(reqError.message.includes('duplicate') ? '该标签已存在或已请求' : reqError.message); return; }
    setTagRequestName('');
    setTagRequestMsg('标签请求已提交，等待管理员审核');
  };

  const inputClass = "w-full px-4 py-3 text-[20px] transition-all duration-200";

  return (
    <div className="page-shell">
      <Link href="/" className="font-[family-name:var(--font-heading)] text-[20px] inline-block mb-8 transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-muted)' }}>返回首页</Link>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-12">
        <div className="min-w-0 flex-1">
          <h1 className="font-[family-name:var(--font-heading)] text-[28px] sm:text-[36px] md:text-[48px] font-normal tracking-[-0.02em] leading-[1.1]" style={{ color: 'var(--color-ink)' }}>下载中心</h1>
          <p className="font-[family-name:var(--font-body)] text-[16px] sm:text-[20px] mt-2" style={{ color: 'var(--color-muted)' }}>长篇文章，申论，散文小说</p>
          <p className="font-[family-name:var(--font-body)] text-[16px] sm:text-[20px] mt-1" style={{ color: 'var(--color-muted)' }}>仅支持可预览的文件类型（文档、图片、文本、音频），图片不超过 100MB</p>
        </div>
        <div className="flex gap-2 flex-shrink-0">
          {user && (
            <button onClick={() => { setShowUpload(!showUpload); if (showUpload) { setUploadSuccess(''); setUploadError(''); } }} className="inline-flex items-center justify-center h-10 px-3 sm:px-5 rounded-lg text-[16px] sm:text-[20px] font-medium text-white transition-colors duration-200 whitespace-nowrap" style={{ background: 'var(--color-accent)' }}>
              {showUpload ? '取消上传' : '上传文件'}
            </button>
          )}
          {isAdmin && (
            <button onClick={() => router.push('/admin/downloads')} className="inline-flex items-center justify-center h-10 px-3 sm:px-5 rounded-lg text-[16px] sm:text-[20px] font-medium transition-colors duration-200 whitespace-nowrap" style={{ color: 'var(--color-accent)', border: '1px solid var(--color-accent)' }}>管理</button>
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
              className={`relative border-2 border-dashed rounded-xl p-4 sm:p-8 text-center transition-all duration-200 cursor-pointer ${dragOver ? 'opacity-80' : ''}`}
              style={{ borderColor: dragOver ? 'var(--color-accent)' : 'var(--color-hairline)', background: dragOver ? 'var(--color-surface)' : 'var(--color-canvas)' }}
              onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => { e.preventDefault(); setDragOver(false); const dropped = e.dataTransfer.files?.[0]; if (dropped) { fileRef.current = dropped; setFile(dropped); } }}
              onClick={() => document.getElementById('publicFileInput')?.click()}
            >
              <span className="text-4xl block mb-3">{file ? '📎' : '📁'}</span>
              <p className="font-[family-name:var(--font-body)] text-[20px] font-medium mb-1" style={{ color: 'var(--color-ink)' }}>
                {file ? file.name : '点击或拖拽文件到此处'}
              </p>
              <p className="text-[20px]" style={{ color: 'var(--color-muted)' }}>
                {file && file.size > 0
                  ? `${(file.size / 1024 / 1024).toFixed(2)} MB · ${file.name.split('.').pop()?.toUpperCase() || '未知'}`
                  : file ? '已选取' : '仅支持可预览文件：文档、图片、文本、音频'}
              </p>
              {file && (
                <button type="button" onClick={(e) => { e.stopPropagation(); fileRef.current = null; setFile(null); }} className="mt-2 text-[16px] sm:text-[20px] font-medium transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-error)' }}>移除文件</button>
              )}
              <input id="publicFileInput" type="file" onChange={(e) => { const f = e.target.files?.[0] || null; fileRef.current = f; setFile(f); }} className="sr-only" required />
            </div>
            {uploadError && <p className="text-[20px] text-red-500">{uploadError}</p>}
            {uploadSuccess && <p className="text-[20px]" style={{ color: 'var(--color-accent)' }}>{uploadSuccess}</p>}

            {/* 标签选择 */}
            <div className="p-3" style={{ background: 'var(--color-surface)', border: '1px solid var(--color-hairline)' }}>
              <p className="text-[20px] font-medium mb-2" style={{ color: 'var(--color-ink)' }}>标签（已选 {selectedTags.length}）</p>
              <div className="flex flex-wrap gap-1.5 mb-2">
                {tags.map(tag => {
                  const disabled = tag.is_admin_only && !isAdmin;
                  return (
                    <button type="button" key={tag.id}
                      onClick={() => !disabled && toggleTag(tag.id)}
                      disabled={disabled}
                      className="px-2.5 py-1 text-[20px] transition-colors duration-200"
                      style={{
                        background: selectedTags.includes(tag.id) ? 'var(--color-accent)' : 'var(--color-canvas)',
                        color: selectedTags.includes(tag.id) ? 'white' : tag.is_admin_only ? 'var(--color-error)' : 'var(--color-body)',
                        border: `1px solid ${tag.is_admin_only ? 'var(--color-error)' : 'var(--color-hairline)'}`,
                        opacity: disabled ? 0.4 : 1,
                        cursor: disabled ? 'not-allowed' : 'pointer',
                      }}
                    >#{tag.name}</button>
                  );
                })}
              </div>
              <div className="flex gap-2 pt-2" style={{ borderTop: '1px solid var(--color-hairline)' }}>
                <input type="text" value={tagRequestName} onChange={(e) => setTagRequestName(e.target.value)}
                  className="flex-1 px-3 py-1.5 text-[20px]" style={{ background: 'var(--color-canvas)', border: '1px solid var(--color-hairline)', color: 'var(--color-ink)' }}
                  placeholder="请求新标签..." />
                <button type="button" onClick={requestTag} disabled={!tagRequestName.trim()}
                  className="px-3 py-1.5 text-[20px] font-medium text-white transition-colors duration-200 disabled:opacity-50"
                  style={{ background: 'var(--color-muted)' }}>请求</button>
              </div>
              {tagRequestMsg && <p className="text-[20px] mt-1" style={{ color: tagRequestMsg.includes('提交') ? 'var(--color-accent)' : 'var(--color-error)' }}>{tagRequestMsg}</p>}
            </div>

            <div className="flex items-center gap-3">
              <span className="text-[20px] font-medium" style={{ color: 'var(--color-ink)' }}>可见性</span>
              <select value={privacyType} onChange={(e) => setPrivacyType(e.target.value)}
                className="px-3 py-1.5 text-[20px] cursor-pointer rounded" style={{ background: 'var(--color-surface)', border: '1px solid var(--color-hairline)', color: 'var(--color-body)' }}>
                <option value="public">公开</option>
                <option value="self_only">仅自己可见</option>
              </select>
            </div>

            <button type="submit" disabled={uploading || !file || !file.name} className="px-6 py-2 text-[20px] font-medium text-white rounded-lg transition-colors duration-200 disabled:opacity-50" style={{ background: 'var(--color-accent)' }}>
              {uploading ? '上传中...' : '提交审核'}
            </button>
          </form>
        </div>
      )}

      {/* 标签过滤栏 */}
      <div className="flex flex-wrap gap-2 mb-8">
        <Link href="/downloads" className={`px-3 py-1 text-[20px] font-medium transition-colors duration-200 ${!activeTag ? 'text-white' : ''}`}
          style={{ background: !activeTag ? 'var(--color-accent)' : 'var(--color-surface)', color: !activeTag ? 'white' : 'var(--color-body)', border: '1px solid var(--color-hairline)' }}
        >全部</Link>
        {tags.map(tag => {
          const isActive = activeTag === tag.name;
          return (
            <Link key={tag.id} href={isActive ? '/downloads' : `/downloads?tag=${encodeURIComponent(tag.name)}`}
              className="px-3 py-1 text-[20px] font-medium transition-colors duration-200"
              style={{
                background: isActive ? 'var(--color-accent)' : 'var(--color-surface)',
                color: isActive ? 'white' : tag.is_admin_only ? 'var(--color-error)' : 'var(--color-body)',
                border: '1px solid var(--color-hairline)',
              }}
            >#{tag.name}</Link>
          );
        })}
      </div>

      {activeTag && (
        <p className="text-[20px] mb-4" style={{ color: 'var(--color-muted)' }}>
          标签：<span style={{ color: 'var(--color-accent)' }}>#{activeTag}</span>
          <Link href="/downloads" className="ml-2 hover:opacity-70" style={{ color: 'var(--color-muted)' }}>✕ 清除</Link>
        </p>
      )}

      <FileList showTags showUploader filterTag={activeTag || undefined} />
    </div>
  );
}

export default function DownloadsPage() {
  return (
    <Suspense fallback={<div className="page-shell"><p className="text-center py-8" style={{ color: 'var(--color-muted)' }}>加载中...</p></div>}>
      <DownloadsContent />
    </Suspense>
  );
}
