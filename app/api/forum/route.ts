import { NextResponse } from 'next/server';
import { cachedRead, createReadClient, getReader, privateCacheHeaders, publicCacheHeaders, type ReaderUser } from '@/lib/read-server';
import type { SupabaseClient } from '@supabase/supabase-js';

export const dynamic = 'force-dynamic';

const PAGE_SIZE = 10;

type Tag = { id: number; name: string; is_admin_only: boolean };
type Board = { id: number; name: string; slug: string };

type PostRow = {
  id: number;
  title: string | null;
  content: string | null;
  created_at: string;
  author_id: string;
  status?: string;
  privacy_type?: string;
  board_id?: number | null;
  is_pinned?: boolean;
  author?: { username?: string | null; avatar_url?: string | null } | null;
  post_tags?: { tags?: Tag | null }[] | null;
};

type ForumPost = Omit<PostRow, 'author' | 'post_tags'> & {
  author_username: string;
  author_avatar: string | null;
  tags: Tag[];
};

async function loadBoards(): Promise<Board[]> {
  const supabase = createReadClient();
  const { data, error } = await supabase
    .from('forum_boards')
    .select('id, name, slug')
    .order('display_order');
  if (error) throw error;
  return (data ?? []) as Board[];
}

async function loadForumPage(
  supabase: SupabaseClient,
  user: ReaderUser | null,
  page: number,
  boardSlug: string,
  activeTag: string | null,
) {
  const boardsPromise = cachedRead('forum:boards:v1', 60_000, loadBoards);
  let boardId: number | undefined;
  if (boardSlug) {
    const boards = await boardsPromise;
    const board = boards.find((b) => b.slug === boardSlug);
    if (!board) return { posts: [], hasMore: false, boards };
    boardId = board.id;
  }

  const from = page * PAGE_SIZE;
  const to = from + PAGE_SIZE - 1;
  let query = supabase
    .from('forum_posts')
    .select('id, title, content, created_at, author_id, status, privacy_type, board_id, is_pinned, author:profiles!forum_posts_author_id_fkey(username, avatar_url), post_tags(tags(id, name, is_admin_only))')
    .order('is_pinned', { ascending: false })
    .order('created_at', { ascending: false })
    .range(from, to);

  if (user) {
    query = query.or(`status.eq.approved,and(author_id.eq.${user.id},status.neq.rejected)`);
    query = query.or(`privacy_type.is.null,privacy_type.eq.public,privacy_type.eq.key_protected,and(author_id.eq.${user.id},privacy_type.neq.public)`);
  } else {
    query = query.eq('status', 'approved');
    query = query.or('privacy_type.eq.public,privacy_type.eq.key_protected');
  }
  if (boardId !== undefined) query = query.eq('board_id', boardId);

  // 版块列表不会影响帖子筛选；没有指定版块时两件事可以并行查。
  const [{ data, error }, boards] = await Promise.all([query, boardsPromise]);
  if (error) throw error;

  let posts: ForumPost[] = ((data ?? []) as unknown as PostRow[]).map(({ author, post_tags, ...post }) => ({
    ...post,
    author_username: author?.username || '未知用户',
    author_avatar: author?.avatar_url || null,
    tags: post_tags?.map((row) => row.tags).filter((tag): tag is Tag => Boolean(tag)) || [],
  }));
  if (activeTag) posts = posts.filter((post) => post.tags.some((tag) => tag.name === activeTag));

  return { posts, hasMore: (data ?? []).length === PAGE_SIZE, boards };
}

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const page = Number(url.searchParams.get('page') ?? '0');
    if (!Number.isInteger(page) || page < 0 || page > 500) {
      return NextResponse.json({ error: '无效的页码' }, { status: 400 });
    }
    const board = (url.searchParams.get('board') || '').trim();
    const tag = (url.searchParams.get('tag') || '').trim() || null;
    const viewer = url.searchParams.get('viewer');

    const reader = await getReader(request);
    if (viewer && reader.user?.id !== viewer) {
      return NextResponse.json({ error: '登录状态已失效，请刷新页面' }, { status: 401, headers: privateCacheHeaders });
    }

    if (reader.user) {
      const data = await loadForumPage(reader.supabase, reader.user, page, board, tag);
      return NextResponse.json(data, { headers: privateCacheHeaders });
    }

    const data = await cachedRead(`forum:page:${page}:${board}:${tag ?? ''}`, 15_000, () =>
      loadForumPage(createReadClient(), null, page, board, tag),
    );
    return NextResponse.json(data, { headers: publicCacheHeaders(20, 120) });
  } catch (error) {
    console.error('论坛列表加载失败:', error);
    return NextResponse.json({ error: '论坛数据暂时不可用' }, { status: 500 });
  }
}
