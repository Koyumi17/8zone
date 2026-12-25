// 普通用户仅允许上传 FilePreview 支持预览的类型
export const PREVIEW_EXTENSIONS = [
  'pdf',
  'png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp', 'ico', 'avif',
  'txt', 'md', 'markdown', 'csv', 'json', 'xml', 'html', 'css', 'js', 'ts', 'tsx', 'jsx', 'py', 'yaml', 'yml', 'sql',
  'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'odt', 'ods', 'odp',
  'mp3', 'wav', 'flac', 'aac', 'ogg',
];

export const IMAGE_EXTENSIONS = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp', 'ico', 'avif'];

// 管理员上传同样要拦截高风险类型
const FORBIDDEN_VIDEO = ['mp4', 'webm', 'mov', 'avi', 'mkv', 'wmv', 'flv', 'm4v', '3gp'];
const FORBIDDEN_ARCHIVE = ['zip', 'rar', '7z', 'tar', 'gz', 'bz2', 'xz', 'iso', 'cab', 'arj'];
const FORBIDDEN_EXECUTABLE = ['exe', 'dll', 'msi', 'bat', 'cmd', 'ps1', 'scr', 'com', 'vbs', 'pif', 'reg', 'app'];

export const MAX_IMAGE_BYTES = 100 * 1024 * 1024;
// Vercel Function 请求体上限约 4.5MB，留出 multipart 包装的余量；大文件走 Storage 签名直传。
export const MAX_PROXY_UPLOAD_BYTES = 3.5 * 1024 * 1024;

export type DownloadPrivacy = 'public' | 'self_only';

export function fileExtension(fileName: string): string {
  const base = fileName.split(/[\\/]/).pop() || '';
  const dot = base.lastIndexOf('.');
  return dot > 0 ? base.slice(dot + 1).toLowerCase() : '';
}

export function normalizePrivacy(value: unknown): DownloadPrivacy | null {
  return value === 'public' || value === 'self_only' ? value : null;
}

export function validateDownloadUpload(fileName: string, size: number, isAdmin: boolean): string | null {
  if (!fileName.trim()) return '请选择一个文件';
  const ext = fileExtension(fileName);

  if (isAdmin) {
    if (FORBIDDEN_VIDEO.includes(ext)) return '禁止上传视频文件';
    if (FORBIDDEN_ARCHIVE.includes(ext)) return '禁止上传压缩包文件（安全风险）';
    if (FORBIDDEN_EXECUTABLE.includes(ext)) return '禁止上传可执行文件（安全风险）';
  } else if (!PREVIEW_EXTENSIONS.includes(ext)) {
    return '不支持的文件类型，仅允许上传可预览的文档、图片、文本或音频文件';
  }

  if (IMAGE_EXTENSIONS.includes(ext) && size > MAX_IMAGE_BYTES) return '图片文件不得超过 100MB';
  return null;
}

export function parseTagIds(raw: unknown): number[] | null {
  let source = raw;
  if (typeof raw === 'string') {
    try {
      source = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  if (source == null) return [];
  if (!Array.isArray(source) || source.length > 100) return null;
  const ids = source.map((value) => Number(value));
  if (ids.some((id) => !Number.isInteger(id) || id <= 0)) return null;
  return Array.from(new Set(ids));
}
