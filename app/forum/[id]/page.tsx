'use client';

import { useEffect, useRef, useState, useMemo } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { createClient } from '@/lib/supabase';
import { sendNotification } from '@/lib/notifications';
import { verifySecurityAction } from '@/lib/verifySecurity';
import { useAuth } from '@/lib/AuthContext';
import { extractMentions } from '@/lib/mentions';
import MentionTextarea from '@/components/MentionTextarea';
import UserAvatar from '@/components/UserAvatar';

type Tag = { id: number; name: string; is_admin_only: boolean };
type Post = {
  id: number; title: string; content: string; created_at: string; author_id: string;
  author_username?: string; score?: number; user_vote?: number | null;
  privacy_type?: string; visible_to?: string[]; access_key?: string; status?: string;
  board_id?: number | null; is_pinned?: boolean; tags?: Tag[];
};
type Comment = { id: number; content: string; created_at: string; author_id: string; author_username?: string; author_avatar_url?: string | null; score?: number; user_vote?: number | null; parent_id?: number | null; };

function MentionContent({ text, userMap }: { text: string; userMap: Map<string, string> }) {
  const router = useRouter();
  const segments = useMemo(() => {
    const parts: { type: 'text' | 'mention'; value: string; href?: string }[] = [];
    const regex = /@([\w一-鿿]{1,30})/g;
    let lastIdx = 0, match: RegExpExecArray | null;
    while ((match = regex.exec(text)) !== null) {
      if (match.index > lastIdx) parts.push({ type: 'text', value: text.slice(lastIdx, match.index) });
      const uid = userMap.get(match[1]);
      parts.push({ type: 'mention', value: `@${match[1]}`, href: uid ? `/profile/${uid}` : undefined });
      lastIdx = match.index + match[0].length;
    }
    if (lastIdx < text.length) parts.push({ type: 'text', value: text.slice(lastIdx) });
    return parts;
  }, [text, userMap]);

  return (
    <>
      {segments.map((p, i) =>
        p.type === 'mention' && p.href ? (
          <span key={i} onClick={(e) => { e.stopPropagation(); router.push(p.href!); }}
            className="font-medium cursor-pointer transition-colors duration-200 hover:opacity-70"
            style={{ color: 'var(--color-accent)' }}>{p.value}</span>
        ) : <span key={i}>{p.value}</span>
      )}
    </>
  );
}

export default function PostDetailPage() {
  const params = useParams(); const router = useRouter();
  const [post, setPost] = useState<Post | null>(null); const [comments, setComments] = useState<Comment[]>([]);
  const [newComment, setNewComment] = useState(''); const [loading, setLoading] = useState(true); const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const [replyTo, setReplyTo] = useState<number | null>(null); const [replyContent, setReplyContent] = useState('');
  const [expandedParents, setExpandedParents] = useState<Set<number>>(new Set());
  const [expandedComments, setExpandedComments] = useState<Set<number>>(new Set());
  const [keyInput, setKeyInput] = useState(''); const [keyVerified, setKeyVerified] = useState(false);
  const [accessDenied, setAccessDenied] = useState('');
  const [reportTarget, setReportTarget] = useState<{ type: string; id: string | number } | null>(null);
  const [reportReason, setReportReason] = useState('');
  const [contentExpanded, setContentExpanded] = useState(false);
  const [contentOverflows, setContentOverflows] = useState(false);
  const contentRef = useRef<HTMLDivElement>(null);
  const [commentOverflows, setCommentOverflows] = useState<Set<number>>(new Set());
  const commentRefs = useRef<Map<number, HTMLParagraphElement>>(new Map());
  const [boards, setBoards] = useState<{ id: number; name: string; slug: string }[]>([]);
  const [isTouch] = useState(() => typeof window !== 'undefined' && ('ontouchstart' in window || navigator.maxTouchPoints > 0));

  const handleReport = async () => {
    if (!reportTarget || !reportReason.trim() || !user) return;
    if (!window.confirm('确定举报吗？')) return;
    await supabase.from('reports').insert({ target_type: reportTarget.type, target_id: String(reportTarget.id), reporter_id: user.id, reason: reportReason.trim() });
    setReportTarget(null); setReportReason('');
    alert('举报已提交，管理员将审核处理');
  };
  const toggleReplies = (parentId: number) => setExpandedParents(prev => { const n = new Set(prev); n.has(parentId) ? n.delete(parentId) : n.add(parentId); return n; });
  const toggleComment = (commentId: number) => setExpandedComments(prev => { const n = new Set(prev); n.has(commentId) ? n.delete(commentId) : n.add(commentId); return n; });
  const { user, profile: currentProfile } = useAuth(); const isAdmin = currentProfile?.role === 'admin';
  const currentUserId = user?.id; const currentUsername = currentProfile?.username || null; const currentAvatar = currentProfile?.avatar_url || null;
  const supabase = createClient(); const postId = params.id;

  useEffect(() => {
    const fetchBoards = async () => {
      const { data } = await supabase.from('forum_boards').select('id, name, slug').order('display_order');
      if (data) setBoards(data);
    };
    fetchBoards();
  }, [supabase]);

  useEffect(() => {
    const fetchData = async () => {
      let query = supabase.from('forum_posts').select('id, title, content, created_at, author_id, status, privacy_type, access_key, visible_to, board_id, is_pinned').eq('id', postId);
      if (!user?.id) {
        query = query.eq('status', 'approved');
      } else {
        query = query.or(`status.eq.approved,and(author_id.eq.${user.id},status.neq.rejected)`);
      }
      const { data: postData, error: postError } = await query.single();
      if (postError || !postData) { router.push('/forum'); return; }

      const isAuthor = user?.id === postData.author_id;
      if (!isAuthor && !isAdmin) {
        if (postData.privacy_type === 'self_only') {
          setAccessDenied('此帖子仅作者自己可见');
          setLoading(false); return;
        }
        if (postData.privacy_type === 'restricted' && postData.visible_to) {
          if (!user?.id || !postData.visible_to.includes(user.id)) {
            setAccessDenied('你不在该帖子的可见范围内');
            setLoading(false); return;
          }
        }
      }

      const { data: profileData } = await supabase.from('profiles').select('username').eq('id', postData.author_id).single();
      const [scoreData, userVoteData, tagsData] = await Promise.all([
        supabase.from('post_votes').select('vote_value').eq('post_id', postId),
        user ? supabase.from('post_votes').select('vote_value').eq('post_id', postId).eq('user_id', user.id).maybeSingle() : Promise.resolve({ data: null }),
        supabase.from('post_tags').select('tag_id, tags(id, name, is_admin_only)').eq('post_id', postId),
      ]);
      const score = scoreData.data?.reduce((acc: number, v: { vote_value: number }) => acc + v.vote_value, 0) || 0;
      const postTags: Tag[] = (tagsData.data || []).map((r: any) => r.tags).filter(Boolean);
      setPost({ ...postData, author_username: profileData?.username || '未知用户', score, user_vote: userVoteData.data?.vote_value || null, tags: postTags });

      if (postData.privacy_type === 'key_protected' && postData.access_key && postData.access_key.trim()) {
        setKeyVerified(false);
      } else {
        setKeyVerified(true);
      }

      fetchComments(user?.id); setLoading(false);
    };
    const fetchComments = async (userId?: string) => {
      const { data: commentsData } = await supabase.from('post_comments').select('id, content, created_at, author_id, parent_id').eq('post_id', postId).order('created_at', { ascending: true });
      if (!commentsData || commentsData.length === 0) { setComments([]); return; }
      const authorIds = [...new Set(commentsData.map(c => c.author_id))];
      const { data: profilesData } = await supabase.from('profiles').select('id, username, avatar_url').in('id', authorIds);
      const usernameMap = new Map<string, string>(); const avMap = new Map<string, string | null>(); profilesData?.forEach((p: { id: string; username: string; avatar_url?: string | null }) => { usernameMap.set(p.id, p.username); avMap.set(p.id, p.avatar_url || null); });
      const commentIds = commentsData.map(c => c.id);
      const [votesData, userVotesData] = await Promise.all([
        supabase.from('comment_votes').select('comment_id, vote_value').in('comment_id', commentIds),
        userId ? supabase.from('comment_votes').select('comment_id, vote_value').in('comment_id', commentIds).eq('user_id', userId) : Promise.resolve({ data: [] }),
      ]);
      const scoreMap = new Map<number, number>(); votesData.data?.forEach((v: { comment_id: number; vote_value: number }) => scoreMap.set(v.comment_id, (scoreMap.get(v.comment_id) || 0) + v.vote_value));
      const userVoteMap = new Map<number, number>(); userVotesData.data?.forEach((v: { comment_id: number; vote_value: number }) => userVoteMap.set(v.comment_id, v.vote_value));
      setComments(commentsData.map(c => ({ ...c, author_username: usernameMap.get(c.author_id) || '未知用户', author_avatar_url: avMap.get(c.author_id) || null, score: scoreMap.get(c.id) || 0, user_vote: userVoteMap.get(c.id) || null })));
    };
    if (postId) fetchData();
  }, [postId, supabase, router, user]);

  const verifyKey = () => {
    if (keyInput.trim() === post?.access_key) {
      setKeyVerified(true);
      setAccessDenied('');
    } else {
      setAccessDenied('密钥错误，请重试');
    }
  };

  // Overflow detection for post content
  useEffect(() => {
    if (!post || contentExpanded) { setContentOverflows(false); return; }
    const el = contentRef.current;
    if (!el) return;
    const check = () => setContentOverflows(el.scrollHeight > el.clientHeight);
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, [post, contentExpanded]);

  // Overflow detection for comments (deferred to avoid sync layout thrashing)
  useEffect(() => {
    let cancelled = false;
    const raf = requestAnimationFrame(() => {
      if (cancelled) return;
      const ids = new Set<number>();
      commentRefs.current.forEach((el, id) => {
        if (!expandedComments.has(id) && el.scrollHeight > el.clientHeight + 2) ids.add(id);
      });
      if (!cancelled) setCommentOverflows(ids);
    });
    return () => { cancelled = true; cancelAnimationFrame(raf); };
  }, [comments, expandedComments]);

  // Build username→id map for MentionRenderer (MUST be before conditional returns)
  const userMap = useMemo(() => {
    const map = new Map<string, string>();
    if (post?.author_username && post?.author_id) map.set(post.author_username, post.author_id);
    comments.forEach(c => { if (c.author_username && c.author_id) map.set(c.author_username, c.author_id); });
    return map;
  }, [post, comments]);

  // Build id→avatar_url map for UserAvatar
  const avatarMap = useMemo(() => {
    const map = new Map<string, string | null>();
    if (post?.author_id) map.set(post.author_id, null);
    comments.forEach(c => { if (c.author_id) map.set(c.author_id, (c as any).author_avatar_url || null); });
    return map;
  }, [post, comments]);

  if (loading) return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-16 sm:py-24"><div className="animate-pulse space-y-4"><div className="h-4 w-16" style={{ background: 'var(--color-hairline)' }} /><div className="p-4 sm:p-8 space-y-4" style={{ background: 'var(--color-surface)' }}><div className="h-8 w-2/3" style={{ background: 'var(--color-hairline)' }} /><div className="h-4 w-48" style={{ background: 'var(--color-canvas)' }} /><div className="space-y-2 pt-4" style={{ borderTop: '1px solid var(--color-hairline)' }}><div className="h-4 w-full" style={{ background: 'var(--color-canvas)' }} /><div className="h-4 w-3/4" style={{ background: 'var(--color-canvas)' }} /></div></div></div></div>
  );

  if (accessDenied && !keyVerified && post?.privacy_type !== 'key_protected') {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-16 sm:py-24 text-center">
        <Link href="/forum" className="font-[family-name:var(--font-heading)] text-[16px] sm:text-[20px] inline-block mb-8 transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-muted)' }}>返回论坛</Link>
        <div className="py-16 sm:py-24">
          <span className="text-4xl sm:text-5xl mb-4 block">🔒</span>
          <p className="text-[20px] sm:text-[24px] font-medium" style={{ color: 'var(--color-ink)' }}>{accessDenied}</p>
        </div>
      </div>
    );
  }

  if (post && post.privacy_type === 'key_protected' && !keyVerified) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-16 sm:py-24">
        <Link href="/forum" className="font-[family-name:var(--font-heading)] text-[16px] sm:text-[20px] inline-block mb-8 transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-muted)' }}>返回论坛</Link>
        <article className="p-4 sm:p-8 mb-6 sm:mb-8" style={{ background: 'var(--color-canvas)', border: '1px solid var(--color-hairline)' }}>
          <h1 className="font-[family-name:var(--font-heading)] text-[24px] sm:text-[28px] md:text-[36px] font-normal tracking-[-0.02em] leading-[1.15] mb-6" style={{ color: 'var(--color-ink)' }}>{post.title}</h1>
          <div className="flex flex-wrap items-center gap-2 sm:gap-3 text-[14px] sm:text-[20px] mb-6 pb-6" style={{ color: 'var(--color-muted)', borderBottom: '1px solid var(--color-hairline)' }}>
            <button onClick={() => router.push(`/profile/${post.author_id}`)} className="font-medium transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-body)' }}>{post.author_username}</button>
            <span>·</span><span>{new Date(post.created_at).toLocaleString('zh-CN')}</span>
            <span className="px-1.5 py-0.5 text-[14px] sm:text-[16px] font-medium" style={{ color: 'var(--color-muted)', background: 'var(--color-surface)' }}>密钥</span>
          </div>
          <p className="text-[16px] sm:text-[20px] mb-4" style={{ color: '#D97757' }}>输入密钥方可阅读</p>
          <div className="flex gap-2">
            <input type="text" value={keyInput} onChange={(e) => setKeyInput(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') verifyKey(); }} className="flex-1 px-3 sm:px-4 py-2 text-[16px] sm:text-[20px]" style={{ background: 'var(--color-surface)', border: '1px solid var(--color-hairline)', color: 'var(--color-ink)' }} placeholder="输入密钥" />
            <button onClick={verifyKey} className="px-4 sm:px-6 py-2 text-[16px] sm:text-[20px] font-medium text-white transition-colors duration-200" style={{ background: 'var(--color-accent)' }}>解锁</button>
          </div>
          {accessDenied && <p className="text-[16px] sm:text-[20px] mt-3 text-red-500">{accessDenied}</p>}
        </article>
      </div>
    );
  }

  if (!post) return null;

  const getAccessToken = async () => { const { data } = await supabase.auth.getSession(); return data.session?.access_token || ''; };

  // Send mention notifications by querying profiles on-demand
  const sendMentionNotifications = async (text: string, link: string) => {
    const mentions = extractMentions(text);
    if (mentions.length === 0) return;
    const { data: mp } = await supabase.from('profiles').select('id').in('username', mentions);
    if (!mp || mp.length === 0) return;
    const token = await getAccessToken();
    if (!token) return;
    for (const p of mp) {
      if (p.id !== user?.id) {
        await sendNotification({
          recipient_id: p.id, type: 'mention',
          title: '有人提到了你', content: `${currentUsername || '用户'} 提到了你`,
          link, sender_name: currentUsername || undefined,
        }, token);
      }
    }
  };
  const handlePostVote = async (value: 1 | -1) => { if (!currentUserId || !post) { router.push('/auth'); return; } const cv = post.user_vote; let nv: number | null = value; if (cv === value) nv = null; const os = post.score || 0; const ov = post.user_vote; setPost({ ...post, score: os + ((nv || 0) - (ov || 0)), user_vote: nv }); if (nv === null) { await supabase.from('post_votes').delete().eq('post_id', post.id).eq('user_id', currentUserId); } else { await supabase.from('post_votes').upsert({ post_id: post.id, user_id: currentUserId, vote_value: nv }, { onConflict: 'post_id, user_id' }); if (post.author_id !== currentUserId) { const token = await getAccessToken(); if (token) await sendNotification({ recipient_id: post.author_id, sender_name: currentUsername || '未知用户', sender_avatar: currentAvatar, type: nv === 1 ? 'post_like' : 'post_dislike', title: `有人${nv === 1 ? '点赞' : '差评'}了你的帖子`, content: `你的帖子《${post.title}》收到了一个${nv === 1 ? '点赞' : '差评'}`, link: `/forum/${post.id}` }, token); } } };
  const handleCommentVote = async (commentId: number, value: 1 | -1) => { if (!currentUserId) { router.push('/auth'); return; } const idx = comments.findIndex(c => c.id === commentId); if (idx === -1) return; const c = comments[idx]; let nv: number | null = value; if (c.user_vote === value) nv = null; const up = [...comments]; up[idx] = { ...c, score: (c.score || 0) + ((nv || 0) - (c.user_vote || 0)), user_vote: nv }; setComments(up); if (nv === null) { await supabase.from('comment_votes').delete().eq('comment_id', commentId).eq('user_id', currentUserId); } else { await supabase.from('comment_votes').upsert({ comment_id: commentId, user_id: currentUserId, vote_value: nv }, { onConflict: 'comment_id, user_id' }); if (c.author_id !== currentUserId) { const token = await getAccessToken(); if (token) await sendNotification({ recipient_id: c.author_id, sender_name: currentUsername || '未知用户', sender_avatar: currentAvatar, type: nv === 1 ? 'comment_like' : 'comment_dislike', title: `有人${nv === 1 ? '点赞' : '差评'}了你的评论`, content: '你的评论收到了评价', link: `/forum/${postId}#comment-${commentId}` }, token); } } };

  const handleSubmitComment = async (e?: React.FormEvent) => { if (e) e.preventDefault(); if (submittingRef.current) return; const trimmed = newComment.trim(); if (!trimmed) return; if (trimmed.length > 2000) return; if (!user) { router.push('/auth'); return; } submittingRef.current = true; setSubmitting(true); await supabase.from('post_comments').insert({ post_id: postId, author_id: user.id, content: trimmed }); setNewComment(''); const { data: fc } = await supabase.from('post_comments').select('id, content, created_at, author_id, parent_id').eq('post_id', postId).order('created_at', { ascending: true }); if (fc) { const aids = [...new Set(fc.map(c => c.author_id))]; const { data: pds } = await supabase.from('profiles').select('id, username, avatar_url').in('id', aids); const um = new Map<string, string>(); const am = new Map<string, string | null>(); pds?.forEach((p: { id: string; username: string; avatar_url?: string | null }) => { um.set(p.id, p.username); am.set(p.id, p.avatar_url || null); }); setComments(fc.map(c => ({ ...c, author_username: um.get(c.author_id) || '未知用户', author_avatar_url: am.get(c.author_id) || null, score: 0, user_vote: null }))); } if (post && post.author_id !== user.id) { const token = await getAccessToken(); if (token) await sendNotification({ recipient_id: post.author_id, sender_name: currentUsername || '未知用户', sender_avatar: currentAvatar, type: 'comment', title: '有人评论了你的帖子', content: `${currentUsername || '用户'} 评论了《${post.title}》：${trimmed.length > 50 ? trimmed.slice(0, 50) + '...' : trimmed}`, link: `/forum/${postId}` }, token); } await sendMentionNotifications(trimmed, `/forum/${postId}`); setSubmitting(false); submittingRef.current = false; };

  const handleSubmitReply = async (parentId: number) => { if (submittingRef.current) return; const trimmed = replyContent.trim(); if (!trimmed || trimmed.length > 2000) return; if (!user) { router.push('/auth'); return; } submittingRef.current = true; await supabase.from('post_comments').insert({ post_id: postId, author_id: user.id, content: trimmed, parent_id: parentId }); setReplyTo(null); setReplyContent(''); const { data: fc } = await supabase.from('post_comments').select('id, content, created_at, author_id, parent_id').eq('post_id', postId).order('created_at', { ascending: true }); if (fc) { const aids = [...new Set(fc.map(c => c.author_id))]; const { data: pds } = await supabase.from('profiles').select('id, username, avatar_url').in('id', aids); const um = new Map<string, string>(); const am = new Map<string, string | null>(); pds?.forEach((p: { id: string; username: string; avatar_url?: string | null }) => { um.set(p.id, p.username); am.set(p.id, p.avatar_url || null); }); setComments(fc.map(c => ({ ...c, author_username: um.get(c.author_id) || '未知用户', author_avatar_url: am.get(c.author_id) || null, score: 0, user_vote: null }))); } const parentComment = comments.find(c => c.id === parentId); if (parentComment && parentComment.author_id !== user.id) { const token = await getAccessToken(); if (token) await sendNotification({ recipient_id: parentComment.author_id, sender_name: currentUsername || '未知用户', sender_avatar: currentAvatar, type: 'reply', title: '有人回复了你的评论', content: `${currentUsername || '用户'} 回复了你的评论：${trimmed.length > 50 ? trimmed.slice(0, 50) + '...' : trimmed}`, link: `/forum/${postId}#comment-${parentId}` }, token); } await sendMentionNotifications(trimmed, `/forum/${postId}#comment-${parentId}`); submittingRef.current = false; };

  const handleDeletePost = async () => { if (!user) return; if (!await verifySecurityAction(user.id)) return; await supabase.from('forum_posts').delete().eq('id', postId); if (post && post.author_id !== user.id) { const token = await getAccessToken(); if (token) await sendNotification({ recipient_id: post.author_id, sender_name: currentUsername || '管理员', sender_avatar: currentAvatar, type: 'post_deleted', title: '你的帖子已被删除', content: `你的帖子《${post.title}》已被管理员删除`, link: undefined }, token); } router.push('/forum'); };
  const handleTogglePin = async () => { if (!post) return; const newPinned = !post.is_pinned; await supabase.from('forum_posts').update({ is_pinned: newPinned }).eq('id', postId); setPost(prev => prev ? { ...prev, is_pinned: newPinned } : null); };
  const handleDeleteComment = async (commentId: number) => { if (!user) return; if (!await verifySecurityAction(user.id)) return; const targetComment = comments.find(c => c.id === commentId); await supabase.from('post_comments').delete().eq('id', commentId); setComments(comments.filter(c => c.id !== commentId)); if (targetComment && targetComment.author_id !== user.id) { const token = await getAccessToken(); if (token) await sendNotification({ recipient_id: targetComment.author_id, sender_name: currentUsername || '管理员', sender_avatar: currentAvatar, type: 'comment_deleted', title: '你的评论已被删除', content: `你的评论已被管理员删除`, link: `/forum/${postId}` }, token); } };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-16 sm:py-24">
      <Link href="/forum" className="font-[family-name:var(--font-heading)] text-[16px] sm:text-[20px] inline-block mb-6 sm:mb-8 transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-muted)' }}>返回论坛</Link>

      <article className="p-4 sm:p-8 mb-6 sm:mb-8" style={{ background: 'var(--color-canvas)', border: '1px solid var(--color-hairline)' }}>
        <div className="flex items-center gap-3 mb-4 sm:mb-6">
          <h1 className="font-[family-name:var(--font-heading)] text-[24px] sm:text-[28px] md:text-[36px] font-normal tracking-[-0.02em] leading-[1.15]" style={{ color: 'var(--color-ink)' }}>{post.title}</h1>
          {post.privacy_type === 'key_protected' && <span className="text-[14px] sm:text-[16px] px-1.5 py-0.5 font-medium" style={{ color: 'var(--color-muted)', background: 'var(--color-surface)' }}>密钥</span>}
          {post.privacy_type === 'self_only' && <span className="text-[14px] sm:text-[16px] px-1.5 py-0.5 font-medium" style={{ color: 'var(--color-muted)', background: 'var(--color-surface)' }}>私有</span>}
          {post.privacy_type === 'restricted' && <span className="text-[14px] sm:text-[16px] px-1.5 py-0.5 font-medium" style={{ color: 'var(--color-muted)', background: 'var(--color-surface)' }}>受限</span>}
        </div>
        <div className="flex flex-wrap items-center gap-2 sm:gap-3 text-[14px] sm:text-[20px] mb-6 sm:mb-8 pb-6 sm:pb-8" style={{ color: 'var(--color-muted)', borderBottom: '1px solid var(--color-hairline)' }}>
          <button onClick={() => router.push(`/profile/${post.author_id}`)} className="font-medium transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-body)' }}>{post.author_username}</button>
          <span>·</span><span>{new Date(post.created_at).toLocaleString('zh-CN')}</span>
          {post.status === 'pending' && <><span>·</span><span className="px-2 py-0.5 text-[14px] sm:text-[20px] font-medium" style={{ background: 'var(--color-surface)' }}>审核中</span></>}
          {post.board_id && boards.find(b => b.id === post.board_id) && (
            <><span>·</span><button onClick={() => { const b = boards.find(b2 => b2.id === post.board_id); if (b) router.push(`/forum?board=${b.slug}`); }} className="px-1.5 py-0.5 text-[14px] sm:text-[16px] cursor-pointer transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-accent)', background: 'var(--color-surface)' }}>{boards.find(b => b.id === post.board_id)?.name}</button></>
          )}
          {post.tags && post.tags.length > 0 && post.tags.map(t => (
            <span key={t.id} className="px-1.5 py-0.5 text-[14px] sm:text-[16px]" style={{ color: t.is_admin_only ? 'var(--color-error)' : 'var(--color-muted)', background: 'var(--color-surface)' }}>#{t.name}</span>
          ))}
          {isAdmin && <><span>·</span><button onClick={handleTogglePin} className="font-medium transition-colors duration-200" style={{ color: post.is_pinned ? 'var(--color-accent)' : 'var(--color-muted)' }}>{post.is_pinned ? '取消置顶' : '置顶'}</button></>}
          {(currentUserId === post.author_id || isAdmin) && <><span>·</span><button onClick={handleDeletePost} className="text-red-500 hover:text-red-600 font-medium transition-colors duration-200">删除</button></>}
          {currentUserId && currentUserId !== post.author_id && <><span>·</span><button onClick={() => setReportTarget({ type: 'post', id: post.id })} className="font-medium transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-muted)' }}>举报</button></>}
        </div>
        {reportTarget && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: 'rgba(0,0,0,0.5)' }} onClick={() => setReportTarget(null)}>
            <div className="p-4 sm:p-6 rounded-xl shadow-2xl w-full max-w-sm animate-modal" style={{ background: 'var(--color-canvas)' }} onClick={e => e.stopPropagation()}>
              <h3 className="font-[family-name:var(--font-heading)] text-[20px] sm:text-[24px] font-normal mb-4" style={{ color: 'var(--color-ink)' }}>举报</h3>
              <textarea value={reportReason} onChange={e => setReportReason(e.target.value)} className="w-full px-3 py-2 text-[16px] sm:text-[20px] resize-none mb-3" style={{ background: 'var(--color-surface)', border: '1px solid var(--color-hairline)', color: 'var(--color-ink)' }} placeholder="举报原因..." rows={3} />
              <div className="flex gap-2">
                <button onClick={handleReport} disabled={!reportReason.trim()} className="px-3 sm:px-4 py-1.5 text-[14px] sm:text-[20px] font-medium text-white transition-colors duration-200 disabled:opacity-50" style={{ background: 'var(--color-error)' }}>提交举报</button>
                <button onClick={() => { setReportTarget(null); setReportReason(''); }} className="px-3 sm:px-4 py-1.5 text-[14px] sm:text-[20px] transition-colors duration-200" style={{ color: 'var(--color-muted)' }}>取消</button>
              </div>
            </div>
          </div>
        )}
        <div className="relative">
          <div ref={contentRef} className={`font-[family-name:var(--font-body)] text-[16px] sm:text-[20px] leading-relaxed whitespace-pre-wrap break-words mb-1 ${contentExpanded ? '' : 'line-clamp-5'}`} style={{ color: 'var(--color-ink)' }}><MentionContent text={post.content} userMap={userMap} /></div>
          {contentOverflows && (
            <button onClick={() => setContentExpanded(!contentExpanded)} className="text-[14px] sm:text-[20px] font-medium transition-colors duration-200 hover:opacity-70 mt-2 mb-6 sm:mb-8" style={{ color: 'var(--color-accent)' }}>
              {contentExpanded ? '收起' : '展开全文'}
            </button>
          )}
          {!contentOverflows && <div className="mb-6 sm:mb-8" />}
        </div>
        <div className="flex items-center gap-2 sm:gap-3 pt-4 sm:pt-6" style={{ borderTop: '1px solid var(--color-hairline)' }}>
          <button onClick={() => handlePostVote(1)} className="px-3 sm:px-4 py-1.5 sm:py-2 text-[14px] sm:text-[20px] font-medium transition-colors duration-200" style={post.user_vote === 1 ? { background: 'var(--color-accent)', color: 'white' } : { background: 'var(--color-surface)', color: 'var(--color-body)' }}>好评</button>
          <button onClick={() => handlePostVote(-1)} className="px-3 sm:px-4 py-1.5 sm:py-2 text-[14px] sm:text-[20px] font-medium transition-colors duration-200" style={post.user_vote === -1 ? { background: 'var(--color-error)', color: 'white' } : { background: 'var(--color-surface)', color: 'var(--color-body)' }}>差评</button>
          <span className="ml-auto text-[14px] sm:text-[20px]" style={{ color: 'var(--color-muted)' }}>得分 <span className="font-medium" style={{ color: 'var(--color-ink)' }}>{post.score ?? 0}</span></span>
        </div>
      </article>

      <section className="p-4 sm:p-8" style={{ background: 'var(--color-canvas)', border: '1px solid var(--color-hairline)' }}>
        <h2 className="font-[family-name:var(--font-heading)] text-[18px] sm:text-[20px] font-medium mb-4 sm:mb-6" style={{ color: 'var(--color-ink)' }}>评论 ({comments.length})</h2>
        {currentUserId ? (
          <form onSubmit={handleSubmitComment} className="mb-6 sm:mb-8">
            <MentionTextarea value={newComment} onChange={setNewComment} onKeyDown={(e) => { if (e.key === 'Enter') { if (e.altKey) { e.preventDefault(); const t = e.currentTarget as HTMLTextAreaElement; const s = t.selectionStart; setNewComment((v: string) => v.slice(0, s) + '\n' + v.slice(t.selectionEnd)); setTimeout(() => { t.selectionStart = t.selectionEnd = s + 1; }, 0); } else if (!isTouch) { e.preventDefault(); handleSubmitComment(); } } }} className="w-full px-3 sm:px-4 py-2.5 sm:py-3 text-[16px] sm:text-[20px] resize-none transition-all duration-200 mb-1" style={{ background: 'var(--color-surface)', border: '1px solid var(--color-hairline)', color: 'var(--color-ink)' }} placeholder={isTouch ? "写下你的评论...（@用户名 提及）" : "写下你的评论...（Enter 发送 · @提及 · Alt+Enter 换行）"} rows={3} maxLength={2000} required />
            <div className="flex justify-between items-center mb-2">
              <span className="text-[14px] sm:text-[20px]" style={{ color: newComment.length > 1800 ? 'var(--color-error)' : 'var(--color-muted)' }}>{newComment.length}/2000</span>
              <button type="submit" disabled={submitting || newComment.length > 2000} className="inline-flex items-center justify-center h-8 sm:h-10 px-4 sm:px-5 text-[14px] sm:text-[20px] font-medium text-white transition-colors duration-200 disabled:opacity-50" style={{ background: 'var(--color-accent)' }}>{submitting ? '发表中...' : '发表评论'}</button>
            </div>
          </form>
        ) : (
          <div className="mb-6 sm:mb-8 text-center text-[16px] sm:text-[20px] py-4 sm:py-6" style={{ background: 'var(--color-surface)', color: 'var(--color-muted)' }}><Link href="/auth" className="font-medium transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-accent)' }}>登录</Link> 后即可发表评论</div>
        )}
        {comments.length === 0 ? <p className="text-center text-[16px] sm:text-[20px] py-6 sm:py-8" style={{ color: 'var(--color-muted)' }}>暂无评论</p> : (() => {
          const topLevel = comments.filter(c => !c.parent_id);
          const getReplies = (parentId: number) => comments.filter(c => c.parent_id === parentId).sort((a, b) => (b.score || 0) - (a.score || 0) || new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
          const renderComment = (comment: Comment, depth: number): React.ReactNode => {
            const childReplies = getReplies(comment.id);
            const hasKids = childReplies.length > 0;
            const showKids = depth === 0 ? !expandedParents.has(comment.id) : expandedParents.has(comment.id);
            return (
              <div key={comment.id} className={depth === 0 ? 'pb-4 sm:pb-5' : 'ml-4 sm:ml-6 pl-3 sm:pl-4 py-2 mb-2'} style={depth === 0 ? { borderBottom: '1px solid var(--color-hairline)' } : { borderLeft: '2px solid var(--color-hairline)' }}>
                <div className="flex items-center justify-between mb-2"><div className="flex items-center gap-2"><span className="inline-flex items-center gap-1"><UserAvatar userId={comment.author_id} username={comment.author_username || '?'} avatarUrl={avatarMap.get(comment.author_id) ?? null} size={depth > 0 ? 16 : 20} /><span className={depth > 0 ? 'text-[14px] sm:text-[16px]' : 'text-[14px] sm:text-[20px]'} style={{ color: 'var(--color-ink)', fontWeight: 500 }}>{comment.author_username}</span></span><span className="text-[12px] sm:text-[20px]" style={{ color: 'var(--color-muted)' }}>{new Date(comment.created_at).toLocaleString('zh-CN')}</span></div><div className="flex items-center gap-2">{(isAdmin || currentUserId === comment.author_id) && <button onClick={() => handleDeleteComment(comment.id)} className="text-[14px] sm:text-[20px] text-red-500 hover:text-red-600 transition-colors duration-200">删除</button>}{currentUserId && currentUserId !== comment.author_id && <button onClick={() => setReportTarget({ type: 'comment', id: comment.id })} className="text-[14px] sm:text-[20px] transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-muted)' }}>举报</button>}</div></div>
                {commentOverflows.has(comment.id) && !expandedComments.has(comment.id) ? (
                  <>
                    <p ref={(el) => { if (el) commentRefs.current.set(comment.id, el); else commentRefs.current.delete(comment.id); }} className="font-[family-name:var(--font-body)] text-[16px] sm:text-[20px] leading-relaxed whitespace-pre-wrap break-words mb-1 line-clamp-3" style={{ color: 'var(--color-body)' }}><MentionContent text={comment.content} userMap={userMap} /></p>
                    <button onClick={() => toggleComment(comment.id)} className="text-[14px] sm:text-[20px] mb-2 transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-accent)' }}>展开全文</button>
                  </>
                ) : (
                  <>
                    <p ref={(el) => { if (el) commentRefs.current.set(comment.id, el); else commentRefs.current.delete(comment.id); }} className="font-[family-name:var(--font-body)] text-[16px] sm:text-[20px] leading-relaxed whitespace-pre-wrap break-words mb-1" style={{ color: 'var(--color-body)' }}><MentionContent text={comment.content} userMap={userMap} /></p>
                    {commentOverflows.has(comment.id) && <button onClick={() => toggleComment(comment.id)} className="text-[14px] sm:text-[20px] mb-2 transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-accent)' }}>收起</button>}
                  </>
                )}
                <div className="flex items-center gap-1 sm:gap-2 mb-2">
                  <button onClick={() => handleCommentVote(comment.id, 1)} className="text-[14px] sm:text-[20px] px-1.5 sm:px-2 py-0.5 transition-colors duration-200" style={{ color: comment.user_vote === 1 ? 'var(--color-accent)' : 'var(--color-muted)' }}>{comment.score && comment.score > 0 ? `好评 ${comment.score}` : '好评'}</button>
                  <button onClick={() => handleCommentVote(comment.id, -1)} className="text-[14px] sm:text-[20px] px-1.5 sm:px-2 py-0.5 transition-colors duration-200" style={{ color: comment.user_vote === -1 ? 'var(--color-error)' : 'var(--color-muted)' }}>{comment.score && comment.score < 0 ? `差评 ${Math.abs(comment.score)}` : '差评'}</button>
                  {currentUserId && <button onClick={() => { setReplyTo(replyTo === comment.id ? null : comment.id); setReplyContent(''); }} className="text-[14px] sm:text-[20px] px-1.5 sm:px-2 transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-muted)' }}>{replyTo === comment.id ? '取消回复' : '回复'}</button>}
                </div>
                {hasKids && !showKids && (
                  <button onClick={() => toggleReplies(comment.id)} className="text-[14px] sm:text-[20px] font-medium transition-colors duration-200 hover:opacity-70 mb-2" style={{ color: 'var(--color-accent)' }}>展开 {childReplies.length} 条回复</button>
                )}
                {hasKids && showKids && childReplies.map(r => renderComment(r, depth + 1))}
                {hasKids && showKids && (
                  <button onClick={() => toggleReplies(comment.id)} className="text-[14px] sm:text-[20px] font-medium transition-colors duration-200 hover:opacity-70 mt-1" style={{ color: 'var(--color-accent)' }}>收起回复</button>
                )}
                {replyTo === comment.id && (
                  <div className="mt-2">
                    <MentionTextarea value={replyContent} onChange={setReplyContent} onKeyDown={(e) => { if (e.key === 'Enter') { if (e.altKey) { e.preventDefault(); const t = e.currentTarget as HTMLTextAreaElement; const s = t.selectionStart; setReplyContent((v: string) => v.slice(0, s) + '\n' + v.slice(t.selectionEnd)); setTimeout(() => { t.selectionStart = t.selectionEnd = s + 1; }, 0); } else if (!isTouch) { e.preventDefault(); handleSubmitReply(comment.id); } } }} className="w-full px-2 sm:px-3 py-1.5 sm:py-2 text-[14px] sm:text-[20px] resize-none transition-all duration-200 mb-1" style={{ background: 'var(--color-surface)', border: '1px solid var(--color-hairline)', color: 'var(--color-ink)' }} placeholder={isTouch ? "写下你的回复...（@用户名 提及）" : "写下你的回复...（Enter 发送 · @提及 · Alt+Enter 换行）"} rows={2} maxLength={2000} />
                    <div className="flex items-center gap-2">
                      <span className="text-[14px] sm:text-[20px]" style={{ color: replyContent.length > 1800 ? 'var(--color-error)' : 'var(--color-muted)' }}>{replyContent.length}/2000</span>
                      <button onClick={() => handleSubmitReply(comment.id)} disabled={!replyContent.trim()} className="px-3 py-1 text-[14px] sm:text-[20px] font-medium text-white transition-colors duration-200 disabled:opacity-50" style={{ background: 'var(--color-accent)' }}>回复</button>
                    </div>
                  </div>
                )}
              </div>
            );
          };
          return (
          <div className="space-y-4 sm:space-y-5">
            {topLevel.map((c) => renderComment(c, 0))}
          </div>
          );
        })()}
      </section>
    </div>
  );
}
