// Database row types — matches Supabase table schemas

export interface Profile {
  id: string;
  username: string;
  role: UserRole;
  created_at: string;
  avatar_url: string | null;
  identity_code: string | null;
  bio: string | null;
  security_password_hash: string | null;
}

export interface ForumBoard {
  id: number;
  name: string;
  slug: string;
  description: string | null;
  display_order: number;
  created_at: string;
}

export interface ForumPost {
  id: number;
  title: string;
  content: string;
  created_at: string;
  author_id: string;
  status: PostStatus;
  visibility: Visibility;
  privacy_type?: string | null;
  access_key?: string | null;
  visible_to?: string[] | null;
  reviewer_id?: string | null;
  board_id?: number | null;
}

export interface PostComment {
  id: number;
  post_id: number;
  author_id: string;
  content: string;
  created_at: string;
}

export interface PostVote {
  post_id: number;
  user_id: string;
  vote_value: VoteValue;
}

export interface CommentVote {
  comment_id: number;
  user_id: string;
  vote_value: VoteValue;
}

export interface Download {
  id: number;
  file_name: string;
  file_url: string;
  created_at: string;
  visibility: Visibility;
  uploaded_by: string;
  status: FileStatus;
}

export interface Notification {
  id: number;
  recipient_id: string;
  sender_name: string;
  sender_avatar: string | null;
  type: string;
  title: string;
  content: string;
  link: string | null;
  is_read: boolean;
  created_at: string;
}

export interface SiteKey {
  key_value: string;
  is_active: boolean;
}

export interface ProtectedUsername {
  username: string;
  owner_id: string;
}

export interface UserAccessKey {
  id: number;
  key_value: string;
  is_active: boolean;
  used_by: string | null;
  birthday: string | null;
  claimed_at: string | null;
  created_at: string;
}

export interface DeveloperAllowlist {
  user_id: string;
}

export interface DownloadTag {
  download_id: number;
  tag_id: number;
}

// Enums / union types
export type UserRole = 'user' | 'admin' | 'moderator';
export type PostStatus = 'pending' | 'approved' | 'rejected';
export type FileStatus = 'pending' | 'approved' | 'rejected';
export type Visibility = 'public' | 'private';
export type VoteValue = 1 | -1;
