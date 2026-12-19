'use client';

import { useEffect, useRef, useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase';
import { useAuth } from '@/lib/AuthContext';
import { useSiteConfig } from '@/lib/useSiteConfig';
import { sendNotification } from '@/lib/notifications';
import { useDraft, type DraftData } from '@/lib/useDraft';
import MentionTextarea from '@/components/MentionTextarea';
import { resolveMentionIds } from '@/lib/mentions';
import { fetchForViewer } from '@/lib/read-api-client';

const PRIVACY_OPTIONS = [
  { value: 'public', label: '公开' },
  { value: 'key_protected', label: '密钥解锁' },
  { value: 'self_only', label: '仅自己可见' },
  { value: 'restricted', label: '指定可见范围' },
];

type Tag = { id: number; name: string; is_admin_only: boolean };

export default function NewPostPage() {
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [privacyType, setPrivacyType] = useState('public');
  const [accessKey, setAccessKey] = useState('');
  const [visibleTo, setVisibleTo] = useState<string[]>([]);
  const [reviewerId, setReviewerId] = useState('');
  const [reviewers, setReviewers] = useState<{ id: string; username: string }[]>([]);
  const [allUsers, setAllUsers] = useState<{ id: string; username: string }[]>([]);
  const [tags, setTags] = useState<Tag[]>([]);
  const [selectedTags, setSelectedTags] = useState<number[]>([]);
  const [boards, setBoards] = useState<{ id: number; name: string; slug: string }[]>([]);
  const [selectedBoardId, setSelectedBoardId] = useState<number | null>(null);
  const [tagRequestName, setTagRequestName] = useState('');
  const [tagRequestMsg, setTagRequestMsg] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [isTouch] = useState(() => typeof window !== 'undefined' && ('ontouchstart' in window || navigator.maxTouchPoints > 0));
  const submittingRef = useRef(false);
  const router = useRouter();
  const supabase = createClient();
  const { user, profile } = useAuth();
  const { webmasterUsername } = useSiteConfig();
  const isWebmaster = profile?.role === 'admin' && profile?.username === webmasterUsername;
  const isAdmin = profile?.role === 'admin';

  // --- Draft auto-save ---
  const draftValues: DraftData = useMemo(() => ({
    title, content, privacyType, accessKey, visibleTo,
    selectedTags, selectedBoardId, reviewerId,
  }), [title, content, privacyType, accessKey, visibleTo, selectedTags, selectedBoardId, reviewerId]);

  const { clearDraft, restoredDraft } = useDraft('forum_draft_new', draftValues);

  useEffect(() => {
    if (!restoredDraft) return;
    const confirmed = window.confirm(
      `检测到未发布的草稿，是否恢复？\n\n标题：${restoredDraft.title || '（无标题）'}\n\n点击"确定"恢复草稿，"取消"丢弃。`
    );
    if (confirmed) {
      setTitle(restoredDraft.title);
      setContent(restoredDraft.content);
      setPrivacyType(restoredDraft.privacyType);
      setAccessKey(restoredDraft.accessKey);
      setVisibleTo(restoredDraft.visibleTo);
      setSelectedTags(restoredDraft.selectedTags);
      setSelectedBoardId(restoredDraft.selectedBoardId);
      setReviewerId(restoredDraft.reviewerId);
    } else {
      clearDraft();
    }
  }, [restoredDraft]); // eslint-disable-line react-hooks/exhaustive-deps
  // --- End draft ---

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    const fetchData = async () => {
      try {
        const res = await fetchForViewer('/api/forum/options');
        if (!res.ok) throw new Error(`发帖选项接口返回 ${res.status}`);
        const data = (await res.json()) as {
          reviewers?: { id: string; username: string }[];
          users?: { id: string; username: string }[];
          tags?: Tag[];
          boards?: { id: number; name: string; slug: string }[];
        };
        if (cancelled) return;
        const allRev = data.reviewers || [];
        const isWM = profile?.role === 'admin' && profile?.username === webmasterUsername;
        setReviewers(isWM ? allRev : allRev.filter(r => r.id !== user.id));
        setAllUsers(data.users || []);
        setTags(data.tags || []);
        setBoards(data.boards || []);
      } catch (error) {
        console.error('发帖选项加载失败:', error);
      }
    };
    fetchData();
    return () => { cancelled = true; };
  }, [user, !!profile, webmasterUsername]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingRef.current) return;
    submittingRef.current = true;
    setLoading(true); setError('');
    if (!user) { router.push('/auth'); submittingRef.current = false; return; }

    const trimmedTitle = title.trim();
    const trimmedContent = content.trim();
    if (!trimmedTitle || !trimmedContent) { setError('标题和内容不能为空'); setLoading(false); submittingRef.current = false; return; }
    if (trimmedTitle.length > 100) { setError('标题不能超过100个字符'); setLoading(false); submittingRef.current = false; return; }
    if (trimmedContent.length > 10000) { setError('内容不能超过10000个字符'); setLoading(false); submittingRef.current = false; return; }

    let finalReviewer: string | null = reviewerId || null;
    const finalKey = privacyType === 'key_protected' ? accessKey.trim() : null;
    if (privacyType === 'key_protected' && !finalKey) { setError('密钥保护模式下必须设置密钥'); setLoading(false); submittingRef.current = false; return; }
    const finalVisible = privacyType === 'restricted' ? visibleTo : null;

    const { data: p } = await supabase.from('profiles').select('id').eq('id', user.id).single();
    if (!p) { setError('用户资料不存在'); setLoading(false); submittingRef.current = false; return; }

    const { error: insertError, data: postData } = await supabase.from('forum_posts').insert({
      author_id: p.id, title: trimmedTitle, content: trimmedContent,
      status: 'pending', privacy_type: privacyType,
      access_key: finalKey, visible_to: finalVisible, reviewer_id: finalReviewer,
      board_id: selectedBoardId,
    }).select('id').single();

    if (insertError) { setError(insertError.message); setLoading(false); submittingRef.current = false; return; }

    if (selectedTags.length > 0 && postData) {
      await supabase.from('post_tags').insert(
        selectedTags.map(tagId => ({ post_id: postData.id, tag_id: tagId }))
      );
    }

    if (finalReviewer) {
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token || '';
      await sendNotification({
        recipient_id: finalReviewer, type: 'review_request',
        title: '有新帖子需要审核', content: `《${trimmedTitle}》等待你的审核`, link: `/admin/review`,
      }, token);
    }
    // @mention notifications
    const mentionIds = resolveMentionIds(trimmedContent, allUsers, user.id);
    if (mentionIds.length > 0) {
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token || '';
      for (const mid of mentionIds) {
        await sendNotification({
          recipient_id: mid, type: 'mention',
          title: '有人提到了你', content: `${profile?.username || '用户'} 在帖子《${trimmedTitle}》中提到了你`, link: `/forum/${postData!.id}`,
          sender_name: profile?.username || undefined,
        }, token);
      }
    }
    clearDraft();
    router.replace('/forum');
  };

  const requestTag = async () => {
    const name = tagRequestName.trim();
    if (!name) return;
    if (!window.confirm(`确定请求添加标签 #${name} 吗？`)) return;
    const { error: reqError } = await supabase.from('tag_requests').insert({ name, requested_by: user!.id });
    if (reqError) { setTagRequestMsg(reqError.message.includes('duplicate') ? '该标签已存在或已请求' : reqError.message); return; }
    setTagRequestName('');
    setTagRequestMsg('标签请求已提交，等待管理员审核');
  };

  const toggleTag = (tagId: number) => {
    setSelectedTags(prev => prev.includes(tagId) ? prev.filter(id => id !== tagId) : [...prev, tagId]);
  };

  const toggleUser = (userId: string) => {
    setVisibleTo(prev => prev.includes(userId) ? prev.filter(id => id !== userId) : [...prev, userId]);
  };

  // Filter reviewers: if visibleTo contains only admins/mods, limit to those
  const visibleReviewers = visibleTo.length > 0 && visibleTo.every(id => reviewers.some(r => r.id === id))
    ? reviewers.filter(r => visibleTo.includes(r.id))
    : reviewers;

  useEffect(() => {
    if (visibleReviewers.length === 1) {
      setReviewerId(visibleReviewers[0].id);
    } else if (visibleTo.length > 0 && visibleReviewers.length > 0) {
      // Keep current selection if still valid, otherwise clear
      if (!visibleReviewers.some(r => r.id === reviewerId)) setReviewerId('');
    } else {
      setReviewerId('');
    }
  }, [visibleTo, visibleReviewers]);

  return (
    <div className="page-shell page-shell--narrow">
      <button onClick={() => router.back()} className="font-[family-name:var(--font-heading)] text-[16px] sm:text-[20px] inline-block mb-6 sm:mb-8 transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-muted)' }}>返回</button>
      <h1 className="font-[family-name:var(--font-heading)] text-[28px] sm:text-[36px] md:text-[48px] font-normal tracking-[-0.02em] leading-[1.1] mb-8 sm:mb-10" style={{ color: 'var(--color-ink)' }}>发布新帖</h1>

      <form onSubmit={handleSubmit} className="space-y-5 sm:space-y-6">
        <div>
          <label className="block text-[16px] sm:text-[20px] font-medium mb-1.5" style={{ color: 'var(--color-ink)' }}>标题</label>
          <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} className="w-full px-3 sm:px-4 py-2.5 sm:py-3 text-[16px] sm:text-[20px] transition-all duration-200" style={{ background: 'var(--color-canvas)', border: '1px solid var(--color-hairline)', color: 'var(--color-ink)' }} placeholder="标题" maxLength={100} required />
        </div>
        <div>
          <label className="block text-[16px] sm:text-[20px] font-medium mb-1.5" style={{ color: 'var(--color-ink)' }}>内容</label>
          <MentionTextarea value={content} onChange={setContent} onKeyDown={(e) => { if (e.key === 'Enter') { if (e.altKey || e.shiftKey) { e.preventDefault(); const t = e.currentTarget as HTMLTextAreaElement; const s = t.selectionStart; setContent((v: string) => v.slice(0, s) + '\n' + v.slice(t.selectionEnd)); setTimeout(() => { t.selectionStart = t.selectionEnd = s + 1; }, 0); } else if (!isTouch) { e.preventDefault(); handleSubmit(e as unknown as React.FormEvent); } } }} className="w-full px-3 sm:px-4 py-2.5 sm:py-3 text-[16px] sm:text-[20px] resize-none transition-all duration-200" style={{ background: 'var(--color-canvas)', border: '1px solid var(--color-hairline)', color: 'var(--color-ink)' }} placeholder={isTouch ? "内容（不超过10000字 · @用户名 提及）" : "内容（不超过10000字 · Enter 发送 · @提及 · Shift+Enter 换行）"} rows={10} maxLength={10000} required />
        </div>

        {/* 标签 */}
        <div className="p-3 sm:p-4" style={{ background: 'var(--color-surface)', border: '1px solid var(--color-hairline)' }}>
          <label className="block text-[16px] sm:text-[20px] font-medium mb-2" style={{ color: 'var(--color-ink)' }}>标签（已选 {selectedTags.length}）</label>
          <div className="flex flex-wrap gap-1 sm:gap-1.5 mb-3">
            {tags.map(tag => {
              const disabled = tag.is_admin_only && !isAdmin;
              return (
                <button type="button" key={tag.id}
                  onClick={() => !disabled && toggleTag(tag.id)}
                  disabled={disabled}
                  className="px-2 sm:px-2.5 py-1 text-[16px] sm:text-[20px] transition-colors duration-200"
                  style={{
                    background: selectedTags.includes(tag.id) ? 'var(--color-accent)' : 'var(--color-canvas)',
                    color: selectedTags.includes(tag.id) ? 'white' : tag.is_admin_only ? 'var(--color-error)' : 'var(--color-body)',
                    border: `1px solid ${tag.is_admin_only ? 'var(--color-error)' : 'var(--color-hairline)'}`,
                    opacity: disabled ? 0.4 : 1,
                    cursor: disabled ? 'not-allowed' : 'pointer',
                  }}
                >
                  #{tag.name}
                </button>
              );
            })}
          </div>
          <div className="flex gap-2 pt-2" style={{ borderTop: '1px solid var(--color-hairline)' }}>
            <input type="text" value={tagRequestName} onChange={(e) => setTagRequestName(e.target.value)}
              className="flex-1 px-2 sm:px-3 py-1.5 text-[16px] sm:text-[20px]" style={{ background: 'var(--color-canvas)', border: '1px solid var(--color-hairline)', color: 'var(--color-ink)' }}
              placeholder="请求新标签..." />
            <button type="button" onClick={requestTag} disabled={!tagRequestName.trim()}
              className="px-2 sm:px-3 py-1.5 text-[16px] sm:text-[20px] font-medium text-white transition-colors duration-200 disabled:opacity-50"
              style={{ background: 'var(--color-muted)' }}>请求</button>
          </div>
          {tagRequestMsg && <p className="text-[14px] sm:text-[20px] mt-1" style={{ color: tagRequestMsg.includes('提交') ? 'var(--color-accent)' : 'var(--color-error)' }}>{tagRequestMsg}</p>}
        </div>

        {/* 板块选择 */}
        <div className="p-3 sm:p-4" style={{ background: 'var(--color-surface)', border: '1px solid var(--color-hairline)' }}>
          <label className="block text-[16px] sm:text-[20px] font-medium mb-2" style={{ color: 'var(--color-ink)' }}>所属板块</label>
          <select
            value={selectedBoardId ?? ''}
            onChange={(e) => setSelectedBoardId(e.target.value ? Number(e.target.value) : null)}
            className="w-full px-3 sm:px-4 py-2 text-[16px] sm:text-[20px]"
            style={{ background: 'var(--color-canvas)', border: '1px solid var(--color-hairline)', color: 'var(--color-ink)' }}
          >
            <option value="">不归类（仅显示在"全部"）</option>
            {boards.map(board => (
              <option key={board.id} value={board.id}>{board.name}</option>
            ))}
          </select>
          <p className="text-[14px] sm:text-[20px] mt-1" style={{ color: 'var(--color-muted)' }}>选择板块后，帖子将在对应板块中显示；如不选择，仅显示在"全部"视图中</p>
        </div>

        {/* 私密设置 */}
        <div className="p-3 sm:p-4" style={{ background: 'var(--color-surface)', border: '1px solid var(--color-hairline)' }}>
          <label className="block text-[16px] sm:text-[20px] font-medium mb-2" style={{ color: 'var(--color-ink)' }}>私密设置</label>
          <select value={privacyType} onChange={(e) => setPrivacyType(e.target.value)} className="w-full px-3 sm:px-4 py-2 text-[16px] sm:text-[20px] mb-3" style={{ background: 'var(--color-canvas)', border: '1px solid var(--color-hairline)', color: 'var(--color-ink)' }}>
            {PRIVACY_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
          {privacyType === 'key_protected' && (
            <div className="mt-2">
              <label className="block text-[14px] sm:text-[20px] mb-1" style={{ color: 'var(--color-body)' }}>访问密钥</label>
              <input type="text" value={accessKey} onChange={(e) => setAccessKey(e.target.value)} className="w-full px-3 py-2 text-[16px] sm:text-[20px]" style={{ background: 'var(--color-canvas)', border: '1px solid var(--color-hairline)', color: 'var(--color-ink)' }} placeholder="设置密钥，读者需输入才能查看" />
            </div>
          )}
          {privacyType === 'restricted' && (
            <div className="mt-2">
              <label className="block text-[14px] sm:text-[20px] mb-2" style={{ color: 'var(--color-body)' }}>选择可见成员（已选 {visibleTo.length} 人）</label>
              <div className="max-h-48 overflow-y-auto space-y-1 p-2" style={{ background: 'var(--color-canvas)', border: '1px solid var(--color-hairline)' }}>
                {allUsers.filter(u => u.id !== user?.id).map(u => (
                  <label key={u.id} className="flex items-center gap-2 py-1 px-2 cursor-pointer text-[16px] sm:text-[20px]" style={{ color: 'var(--color-ink)' }}>
                    <input type="checkbox" checked={visibleTo.includes(u.id)} onChange={() => toggleUser(u.id)} className="w-4 h-4" />{u.username}
                  </label>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* 审核员 */}
        <div className="p-3 sm:p-4" style={{ background: 'var(--color-surface)', border: '1px solid var(--color-hairline)' }}>
          <label className="block text-[16px] sm:text-[20px] font-medium mb-2" style={{ color: 'var(--color-ink)' }}>审核员</label>
          {visibleReviewers.length === 1 ? (
            <>
              <p className="text-[16px] sm:text-[20px] font-medium" style={{ color: 'var(--color-accent)' }}>
                {visibleReviewers[0].username}
              </p>
              <p className="text-[14px] sm:text-[20px]" style={{ color: 'var(--color-muted)' }}>指定可见范围仅一人时，自动由其审核</p>
            </>
          ) : (
            <select value={reviewerId} onChange={(e) => setReviewerId(e.target.value)} className="w-full px-3 sm:px-4 py-2 text-[16px] sm:text-[20px]" style={{ background: 'var(--color-canvas)', border: '1px solid var(--color-hairline)', color: 'var(--color-ink)' }}>
              <option value="">不指定（所有审核员可见）</option>
              {visibleReviewers.map(r => <option key={r.id} value={r.id}>{r.username}</option>)}
            </select>
          )}
        </div>

        {error && <p className="text-[14px] sm:text-[20px] text-red-500">{error}</p>}
        <div className="flex gap-3 pt-2">
          <button type="submit" disabled={loading} className="inline-flex items-center justify-center h-8 sm:h-10 px-4 sm:px-5 text-[16px] sm:text-[20px] font-medium text-white transition-colors duration-200 disabled:opacity-50" style={{ background: 'var(--color-accent)' }}>{loading ? '发布中...' : '发布'}</button>
          <button type="button" onClick={() => router.back()} className="inline-flex items-center justify-center h-8 sm:h-10 px-4 sm:px-5 text-[16px] sm:text-[20px] font-medium transition-colors duration-200" style={{ color: 'var(--color-ink)', border: '1px solid var(--color-hairline)' }}>取消</button>
        </div>
      </form>
    </div>
  );
}
