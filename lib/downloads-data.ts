import type { FileStatus } from '@/lib/database.types';

export type DownloadTag = { id: number; name: string; is_admin_only: boolean };

export type DownloadRow = {
  id: number;
  file_name: string;
  file_url: string;
  created_at: string;
  status?: FileStatus;
  uploaded_by?: string | null;
  privacy_type?: string | null;
  download_count?: number;
  download_tags?: { tags?: DownloadTag | null }[] | null;
  download_votes?: { vote_value: number; user_id: string }[] | null;
};

export type DownloadUploader = { username: string; avatar_url: string | null };

export type DownloadFile = Omit<DownloadRow, 'download_tags' | 'download_votes' | 'status'> & {
  status?: FileStatus;
  uploader_name: string;
  uploader_avatar: string | null;
  tags: DownloadTag[];
  score: number;
  user_vote: number | null;
};

export const DOWNLOAD_LIST_SELECT = '*, download_tags(tags(id, name, is_admin_only)), download_votes(vote_value, user_id)';

export function normalizeDownloads(
  rows: DownloadRow[],
  uploaderMap: Map<string, DownloadUploader>,
  userId: string | null,
): DownloadFile[] {
  return rows.map((row) => {
    const { download_tags, download_votes, ...file } = row;
    const votes = download_votes ?? [];
    return {
      ...file,
      uploader_name: (file.uploaded_by && uploaderMap.get(file.uploaded_by)?.username) || '未知用户',
      uploader_avatar: (file.uploaded_by && uploaderMap.get(file.uploaded_by)?.avatar_url) || null,
      tags: (download_tags ?? []).map((r) => r.tags).filter((tag): tag is DownloadTag => Boolean(tag)),
      score: votes.reduce((sum, v) => sum + (v.vote_value || 0), 0),
      user_vote: userId ? votes.find((v) => v.user_id === userId)?.vote_value ?? null : null,
    };
  });
}

export function buildUploaderMap(
  profiles: { id: string; username: string | null; avatar_url: string | null }[] | null | undefined,
): Map<string, DownloadUploader> {
  const map = new Map<string, DownloadUploader>();
  profiles?.forEach((profile) =>
    map.set(profile.id, { username: profile.username ?? '', avatar_url: profile.avatar_url ?? null }),
  );
  return map;
}
