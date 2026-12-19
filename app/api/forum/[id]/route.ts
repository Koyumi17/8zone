import { NextResponse } from 'next/server';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { ReaderUser } from '@/lib/read-server';
import {
  cachedRead,
  createReadClient,
  getReader,
  privateCacheHeaders,
  publicCacheHeaders,
} from '@/lib/read-server';

export const dynamic = 'force-dynamic';

type Tag = { id: number; name: string; is_admin_only: boolean };
type Board = { id: number; name: string; slug: string };
type Vote = { user_id: string; vote_value: number };
type ProfileRef = { username: string | null; avatar_url: string | null } | null;

type CommentRow = {
  id: number;
  content: string;
  created_at: string;
  author_id: string;
  parent_id: number | null;
  author?: ProfileRef;
  comment_votes?: Vote[] | null;
};

type PostRow = {
  id: number;
  title: string;
  content: string;
  created_at: string;
  author_id: string;
  status: string;
  privacy_type: string | null;
  access_key: string | null;
  visible_to: string[] | null;
  board_id: number | null;
  is_pinned: boolean;
  author?: ProfileRef;
  post_tags?: { tags?: Tag | null }[] | null;
  post_votes?: Vote[] | null;
  comments?: CommentRow[] | null;
};

type DetailResult =
  | { kind: 'ok'; post: unknown; comments: unknown[]; boards: Board[] }
  | { kind: 'denied'; message: string }
  | { kind: 'not_found' };

const POST_FIELDS =
  'id, title, content, created_at, author_id, status, privacy_type, access_key, visible_to, board_id, is_pinned, ' +
  'author:profiles!forum_posts_author_id_fkey(username, avatar_url), ' +
  'post_tags(tags(id, name, is_admin_only)), post_votes(user_id, vote_value), ' +
  'comments:post_comments(id, content, created_at, author_id, parent_id, ' +
  'author:profiles!post_comments_author_id_fkey(username, avatar_url), comment_votes(user_id, vote_value))';

async function loadBoards(): Promise<Board[]> {
  const supabase = createReadClient();
  const { data, error } = await supabase
    .from('forum_boards')
    .select('id, name, slug')
    .order('display_order');
  if (error) throw error;
  return (data ?? []) as Board[];
}

async function loadDetail(supabase: SupabaseClient, user: ReaderUser | null, id: number): Promise<DetailResult> {
  const [postResult, boards, roleResult] = await Promise.all([
    supabase.from('forum_posts').select(POST_FIELDS).eq('id', id).maybeSingle(),
    cachedRead('forum:boards:v1', 60_000, loadBoards),
    user
      ? supabase.from('profiles').select('role').eq('id', user.id).maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ]);
  if (postResult.error) throw postResult.error;

  const row = postResult.data as unknown as PostRow | null;
  if (!row) return { kind: 'not_found' };

  const isAuthor = Boolean(user && user.id === row.author_id);
  if (row.status !== 'approved' && !(isAuthor && row.status !== 'rejected')) {
    return { kind: 'not_found' };
  }
  const isAdmin = roleResult.data?.role === 'admin';
  if (!isAuthor && !isAdmin) {
    if (row.privacy_type === 'self_only') {
      return { kind: 'denied', message: '此帖子仅作者自己可见' };
    }
    if (row.privacy_type === 'restricted' && row.visible_to) {
      if (!user || !row.visible_to.includes(user.id)) {
        return { kind: 'denied', message: '你不在该帖子的可见范围内' };
      }
    }
  }

  const postVotes = row.post_votes ?? [];
  const comments = [...(row.comments ?? [])]
    .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime())
    .map((comment) => {
      const votes = comment.comment_votes ?? [];
      return {
        id: comment.id,
        content: comment.content,
        created_at: comment.created_at,
        author_id: comment.author_id,
        parent_id: comment.parent_id,
        author_username: comment.author?.username || '未知用户',
        author_avatar_url: comment.author?.avatar_url || null,
        score: votes.reduce((sum, vote) => sum + vote.vote_value, 0),
        user_vote: user ? votes.find((vote) => vote.user_id === user.id)?.vote_value ?? null : null,
      };
    });

  const post = {
    id: row.id,
    title: row.title,
    content: row.content,
    created_at: row.created_at,
    author_id: row.author_id,
    status: row.status,
    privacy_type: row.privacy_type,
    access_key: row.access_key,
    visible_to: row.visible_to,
    board_id: row.board_id,
    is_pinned: row.is_pinned,
    author_username: row.author?.username || '未知用户',
    author_avatar: row.author?.avatar_url || null,
    score: postVotes.reduce((sum, vote) => sum + vote.vote_value, 0),
    user_vote: user ? postVotes.find((vote) => vote.user_id === user.id)?.vote_value ?? null : null,
    tags: (row.post_tags ?? []).map((link) => link.tags).filter((tag): tag is Tag => Boolean(tag)),
  };

  return { kind: 'ok', post, comments, boards };
}

function respond(result: DetailResult, headers: Record<string, string>) {
  if (result.kind === 'not_found') {
    return NextResponse.json({ error: '帖子不存在或不可见' }, { status: 404 });
  }
  if (result.kind === 'denied') {
    return NextResponse.json({ accessDenied: result.message }, { status: 200, headers });
  }
  return NextResponse.json({ post: result.post, comments: result.comments, boards: result.boards }, { headers });
}

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id: rawId } = await params;
    const id = Number(rawId);
    if (!Number.isInteger(id) || id < 1 || id > 2147483647) {
      return NextResponse.json({ error: '无效的帖子编号' }, { status: 400 });
    }

    const url = new URL(request.url);
    const viewer = url.searchParams.get('viewer');
    const reader = await getReader(request);
    if (viewer && reader.user?.id !== viewer) {
      return NextResponse.json({ error: '登录状态已失效，请刷新页面' }, { status: 401, headers: privateCacheHeaders });
    }

    if (reader.user) {
      const result = await loadDetail(reader.supabase, reader.user, id);
      return respond(result, privateCacheHeaders);
    }

    const result = await cachedRead(`forum:detail:v1:${id}`, 15_000, () =>
      loadDetail(createReadClient(), null, id),
    );
    return respond(result, publicCacheHeaders(20, 120));
  } catch (error) {
    console.error('帖子详情加载失败:', error);
    return NextResponse.json({ error: '帖子暂时无法加载' }, { status: 500 });
  }
}
