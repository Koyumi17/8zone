import type { UserRole } from './database.types';

export const FORBIDDEN_NAMES = [
  'admin',
  'administrator',
  'moderator',
  'developer',
  '管理员',
  '开发者',
  '版主',
] as const;

export const FORUM_PAGE_SIZE = 10;

export const SEARCH_PAGE_SIZE = 20;

export const SEARCH_MAX_TOTAL_RESULTS = 30;

export const FORUM_TITLE_MAX_LENGTH = 100;

export const FORUM_CONTENT_MAX_LENGTH = 10_000;

export const FORUM_COMMENT_MAX_LENGTH = 2_000;

export const ROLES = {
  ADMIN: 'admin' as UserRole,
  MODERATOR: 'moderator' as UserRole,
  USER: 'user' as UserRole,
} as const;

export const REVIEWER_ROLES: UserRole[] = [ROLES.ADMIN, ROLES.MODERATOR];
