'use client';

import { useState, useEffect } from 'react';
import mammoth from 'mammoth';

type FilePreviewProps = {
  fileName: string;
  fileUrl: string;
  open: boolean;
  onClose: () => void;
};

function getFileType(fileName: string): 'pdf' | 'image' | 'text' | 'office' | 'video' | 'audio' | 'other' {
  const ext = fileName.split('.').pop()?.toLowerCase() || '';
  if (ext === 'pdf') return 'pdf';
  if (['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp', 'ico'].includes(ext)) return 'image';
  if (['txt', 'md', 'markdown', 'csv', 'json', 'xml', 'html', 'css', 'js', 'ts', 'tsx', 'jsx', 'py', 'yaml', 'yml', 'sql'].includes(ext)) return 'text';
  if (['doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'odt', 'ods', 'odp'].includes(ext)) return 'office';
  if (['mp4', 'webm', 'ogg', 'mov', 'avi', 'mkv'].includes(ext)) return 'video';
  if (['mp3', 'wav', 'flac', 'aac', 'ogg'].includes(ext)) return 'audio';
  return 'other';
}

export default function FilePreview({ fileName, fileUrl, open, onClose }: FilePreviewProps) {
  const [textContent, setTextContent] = useState<string | null>(null);
  const [textLoading, setTextLoading] = useState(false);
  const fileType = getFileType(fileName);
  const isDocx = fileName.toLowerCase().endsWith('.docx');

  useEffect(() => {
    if (!open || (fileType !== 'text' && fileType !== 'office')) return;
    setTextLoading(true);
    setTextContent(null);

    let promise: Promise<string>;
    if (isDocx) {
      promise = fetch(fileUrl)
        .then(res => res.arrayBuffer())
        .then(buf => mammoth.extractRawText({ arrayBuffer: buf }))
        .then(r => r.value);
    } else if (fileType === 'office') {
      promise = fetch(fileUrl)
        .then(res => res.text())
        .then(raw => {
          const cleaned = raw
            .replace(/[^\x20-\x7E一-鿿　-〿＀-￯\n\r]/g, '')
            .replace(/[a-zA-Z0-9]{40,}/g, '')
            .replace(/\s+/g, ' ')
            .trim();
          return cleaned.slice(0, 500) || '无法提取文本内容，请下载后查看';
        });
    } else {
      promise = fetch(fileUrl).then(res => res.text());
    }

    promise
      .then(text => setTextContent(text.length > 500 ? text.slice(0, 500) + '\n\n…（仅展示前500字，完整内容请下载）' : text))
      .catch(() => setTextContent('无法加载文件内容'))
      .finally(() => setTextLoading(false));
  }, [open, fileUrl, fileType, fileName]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 animate-overlay" style={{ background: 'rgba(0,0,0,0.6)' }} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="rounded-xl shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col animate-modal" style={{ background: 'var(--color-canvas)' }}>
        <div className="flex items-center justify-between px-6 py-4" style={{ borderBottom: '1px solid var(--color-hairline)' }}>
          <h2 className="font-[family-name:var(--font-heading)] text-[20px] font-normal truncate" style={{ color: 'var(--color-ink)' }}>{fileName}</h2>
          <div className="flex items-center gap-3 ml-4 flex-shrink-0">
            <button onClick={async () => {
              try {
                const res = await fetch(fileUrl);
                const blob = await res.blob();
                const blobUrl = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = blobUrl; a.download = fileName;
                document.body.appendChild(a); a.click();
                document.body.removeChild(a);
                URL.revokeObjectURL(blobUrl);
              } catch { window.open(fileUrl, '_blank'); }
            }} className="inline-flex items-center justify-center h-9 px-4 rounded-lg text-[20px] font-medium text-white transition-colors duration-200" style={{ background: 'var(--color-accent)' }}>下载</button>
            <button onClick={onClose} className="inline-flex items-center justify-center h-9 px-4 rounded-lg text-[20px] font-medium transition-colors duration-200" style={{ background: 'var(--color-surface)', color: 'var(--color-body)' }}>关闭</button>
          </div>
        </div>
        <div className="flex-1 overflow-auto">
          {fileType === 'pdf' && <iframe src={fileUrl} className="w-full h-full min-h-[75vh]" title={fileName} />}
          {fileType === 'image' && (
            <div className="flex items-center justify-center p-4 min-h-[60vh]">
              <img src={fileUrl} alt={fileName} className="max-w-full max-h-[80vh] object-contain rounded-lg shadow" />
            </div>
          )}
          {fileType === 'text' && (
            <div className="p-6">
              {textLoading ? (
                <p className="text-center py-16 text-[20px]" style={{ color: 'var(--color-muted)' }}>加载中...</p>
              ) : (
                <pre className="whitespace-pre-wrap font-mono text-[20px] leading-relaxed rounded-lg p-4 max-h-[70vh] overflow-auto" style={{ background: 'var(--color-surface)', color: 'var(--color-body)' }}>{textContent || '无内容'}</pre>
              )}
            </div>
          )}
          {fileType === 'office' && (
            <div className="p-6">
              {textLoading ? (
                <p className="text-center py-16 text-[20px]" style={{ color: 'var(--color-muted)' }}>正在提取文本...</p>
              ) : (
                <>
                  <pre className="whitespace-pre-wrap text-[20px] leading-relaxed rounded-lg p-4 max-h-[60vh] overflow-auto mb-4" style={{ background: 'var(--color-surface)', color: 'var(--color-body)' }}>{textContent || '无内容'}</pre>
                  <p className="text-[20px] text-center" style={{ color: 'var(--color-muted)' }}>{isDocx ? '以上为 docx 文本提取，完整格式请下载查看' : '以上为自动提取的文本预览，完整内容请下载查看'}</p>
                </>
              )}
            </div>
          )}
          {fileType === 'video' && (
            <div className="flex items-center justify-center p-4 min-h-[60vh]">
              <video controls className="max-w-full max-h-[80vh] rounded-lg" style={{ background: '#000' }}>
                <source src={fileUrl} />
                您的浏览器不支持视频播放
              </video>
            </div>
          )}
          {fileType === 'audio' && (
            <div className="flex items-center justify-center p-8 min-h-[40vh]">
              <div className="text-center">
                <span className="text-5xl mb-4 block">🎵</span>
                <p className="text-[20px] mb-4" style={{ color: 'var(--color-ink)' }}>{fileName}</p>
                <audio controls className="w-full max-w-md">
                  <source src={fileUrl} />
                  您的浏览器不支持音频播放
                </audio>
              </div>
            </div>
          )}
          {fileType === 'other' && (
            <div className="flex flex-col items-center justify-center py-20" style={{ color: 'var(--color-muted)' }}>
              <span className="text-5xl mb-4">📄</span>
              <p className="text-[20px]">此文件类型不支持在线预览</p>
              <button onClick={async () => {
                try {
                  const res = await fetch(fileUrl);
                  const blob = await res.blob();
                  const blobUrl = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = blobUrl; a.download = fileName;
                  document.body.appendChild(a); a.click();
                  document.body.removeChild(a);
                  URL.revokeObjectURL(blobUrl);
                } catch { window.open(fileUrl, '_blank'); }
              }} className="mt-4 inline-flex items-center justify-center h-10 px-6 rounded-lg text-[20px] font-medium text-white transition-colors duration-200" style={{ background: 'var(--color-accent)' }}>点击下载</button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
