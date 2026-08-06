'use client';

import { useEffect, useRef, useState, useMemo } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase';
import { useAuth } from '@/lib/AuthContext';
import { useSiteConfig } from '@/lib/useSiteConfig';
import { sendNotification } from '@/lib/notifications';
import { useDraft, type DraftData } from '@/lib/useDraft';
import MentionTextarea from '@/components/MentionTextarea';
import { resolveMentionIds } from '@/lib/mentions';

const PRIVACY_OPTIONS = [
  { value: 'public', label: '公开' }, { value: 'key_protected', label: '密钥解锁' },
  { value: 'self_only', label: '仅自己可见' }, { value: 'restricted', label: '指定可见范围' },
];

type Tag = { id: number; name: string; is_admin_only: boolean };

export default function EditPostPage() {
  const params = useParams(); const router = useRouter(); const supabase = createClient();
  const { user, profile } = useAuth();
  const { webmasterUsername } = useSiteConfig();
  const isWebmaster = profile?.role === 'admin' && profile?.username === webmasterUsername;
  const isAdmin = profile?.role === 'admin';

  const [title, setTitle] = useState(''); const [content, setContent] = useState('');
  const [privacyType, setPrivacyType] = useState('public');
  const [accessKey, setAccessKey] = useState(''); const [visibleTo, setVisibleTo] = useState<string[]>([]);
  const [reviewerId, setReviewerId] = useState('');
  const [reviewers, setReviewers] = useState<{ id: string; username: string; student_id: string | null }[]>([]);
  const [allUsers, setAllUsers] = useState<{ id: string; username: string; student_id: string | null }[]>([]);
  const [tags, setTags] = useState<Tag[]>([]); const [selectedTags, setSelectedTags] = useState<number[]>([]);
  const [boards, setBoards] = useState<{ id: number; name: string; slug: string }[]>([]);
  const [selectedBoardId, setSelectedBoardId] = useState<number | null>(null);
  const [tagRequestName, setTagRequestName] = useState(''); const [tagRequestMsg, setTagRequestMsg] = useState('');
  const [loading, setLoading] = useState(true); const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState('');
  const [isTouch] = useState(() => typeof window !== 'undefined' && ('ontouchstart' in window || navigator.maxTouchPoints > 0));
  const savingRef = useRef(false);
  const postId = params.id as string;

  // --- Draft auto-save ---
  const draftValues: DraftData = useMemo(() => ({
    title, content, privacyType, accessKey, visibleTo,
    selectedTags, selectedBoardId, reviewerId,
  }), [title, content, privacyType, accessKey, visibleTo, selectedTags, selectedBoardId, reviewerId]);

  const { clearDraft, restoredDraft } = useDraft(`forum_draft_edit_${postId}`, draftValues);

  useEffect(() => {
    if (!restoredDraft || loading) return;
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
  }, [restoredDraft, loading]); // eslint-disable-line react-hooks/exhaustive-deps
  // --- End draft ---

  useEffect(() => {
    const fetchAll = async () => {
      const [postRes, profilesRes, revsRes, tagsRes, boardsRes] = await Promise.all([
        supabase.from('forum_posts').select('*').eq('id', postId).single(),
        supabase.from('profiles').select('id, username, student_id').order('username'),
        supabase.from('profiles').select('id, username, student_id').in('role', ['admin', 'moderator']),
        supabase.from('tags').select('*').order('name'),
        supabase.from('forum_boards').select('id, name, slug').order('display_order'),
      ]);
      const { data, error } = postRes;
      if (error || !data) { alert('帖子不存在'); router.push('/profile/works'); return; }
      if (data.author_id !== user?.id) { alert('无权编辑此帖子'); router.push('/profile/works'); return; }
      setTitle(data.title); setContent(data.content);
      setPrivacyType(data.privacy_type || 'public'); setAccessKey(data.access_key || '');
      setVisibleTo(data.visible_to || []); setReviewerId(data.reviewer_id || '');
      setSelectedBoardId(data.board_id || null);
      setAllUsers(profilesRes.data || []);
      const revs = revsRes.data || [];
      const isWM = profile?.role === 'admin' && profile?.username === webmasterUsername;
      setReviewers(isWM ? revs : revs.filter(r => r.id !== user?.id));
      setTags(tagsRes.data || []);
      setBoards(boardsRes.data || []);

      const { data: pt } = await supabase.from('post_tags').select('tag_id').eq('post_id', postId);
      setSelectedTags((pt || []).map(r => r.tag_id));
      setLoading(false);
    };
    fetchAll();
  }, [postId, supabase, router, user, profile, webmasterUsername]);

  const handleSave = async () => {
    if (savingRef.current) return;
    savingRef.current = true;
    if (!title.trim() || !content.trim()) { alert('标题和内容不能为空'); savingRef.current = false; return; }
    setSaving(true);
    const finalKey = privacyType === 'key_protected' ? accessKey.trim() : null;
    const finalVisible = privacyType === 'restricted' ? visibleTo : null;
    const { error } = await supabase.from('forum_posts').update({
      title, content, privacy_type: privacyType,
      access_key: finalKey, visible_to: finalVisible,
      reviewer_id: reviewerId || null, status: 'pending',
      board_id: selectedBoardId,
    }).eq('id', postId);
    if (error) { setSaveMessage('保存失败：' + error.message); setSaving(false); savingRef.current = false; return; }

    await supabase.from('post_tags').delete().eq('post_id', postId);
    if (selectedTags.length > 0) {
      await supabase.from('post_tags').insert(selectedTags.map(tagId => ({ post_id: postId, tag_id: tagId })));
    }
    // @mention notifications
    const mentionIds = resolveMentionIds(content.trim(), allUsers, user!.id);
    if (mentionIds.length > 0) {
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token || '';
      for (const mid of mentionIds) {
        await sendNotification({
          recipient_id: mid, type: 'mention',
          title: '有人提到了你', content: `${profile?.username || '用户'} 在帖子《${title.trim()}》中提到了你`, link: `/forum/${postId}`,
          sender_name: profile?.username || undefined,
        }, token);
      }
    }
    setSaveMessage('保存成功，已重新提交审核');
    clearDraft();
    setTimeout(() => router.replace('/profile/works'), 800);
  };

  const toggleTag = (tagId: number) => {
    setSelectedTags(prev => prev.includes(tagId) ? prev.filter(id => id !== tagId) : [...prev, tagId]);
  };

  const requestTag = async () => {
    const name = tagRequestName.trim();
    if (!name || !user) return;
    if (!window.confirm(`确定请求添加标签 #${name} 吗？`)) return;
    const { error: reqError } = await supabase.from('tag_requests').insert({ name, requested_by: user.id });
    if (reqError) { setTagRequestMsg('该标签已存在或已请求'); return; }
    setTagRequestName(''); setTagRequestMsg('标签请求已提交');
  };

  const toggleUser = (userId: string) => {
    setVisibleTo(prev => prev.includes(userId) ? prev.filter(id => id !== userId) : [...prev, userId]);
  };

  if (loading) return <p className="text-center py-8 text-[16px]" style={{ color: 'var(--color-muted)' }}>加载中...</p>;

  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 py-16 sm:py-24">
      <button onClick={() => router.back()} className="font-[family-name:var(--font-heading)] text-[16px] sm:text-[20px] inline-block mb-6 sm:mb-8 transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-muted)' }}>返回</button>
      <h1 className="font-[family-name:var(--font-heading)] text-[28px] sm:text-[36px] md:text-[48px] font-normal tracking-[-0.02em] leading-[1.1] mb-8 sm:mb-10" style={{ color: 'var(--color-ink)' }}>编辑帖子</h1>

      <div className="space-y-5 sm:space-y-6">
        <div><label className="block text-[16px] sm:text-[20px] font-medium mb-1.5" style={{ color: 'var(--color-ink)' }}>标题</label>
          <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} className="w-full px-3 sm:px-4 py-2.5 sm:py-3 text-[16px] sm:text-[20px] transition-all duration-200" style={{ background: 'var(--color-canvas)', border: '1px solid var(--color-hairline)', color: 'var(--color-ink)' }} placeholder="标题" />
        </div>
        <div><label className="block text-[16px] sm:text-[20px] font-medium mb-1.5" style={{ color: 'var(--color-ink)' }}>内容</label>
          <MentionTextarea value={content} onChange={setContent} onKeyDown={(e) => { if (e.key === 'Enter') { if (e.altKey) { e.preventDefault(); const t = e.currentTarget as HTMLTextAreaElement; const s = t.selectionStart; setContent((v: string) => v.slice(0, s) + '\n' + v.slice(t.selectionEnd)); setTimeout(() => { t.selectionStart = t.selectionEnd = s + 1; }, 0); } else if (!isTouch) { e.preventDefault(); handleSave(); } } }} className="w-full px-3 sm:px-4 py-2.5 sm:py-3 text-[16px] sm:text-[20px] resize-none transition-all duration-200" style={{ background: 'var(--color-canvas)', border: '1px solid var(--color-hairline)', color: 'var(--color-ink)' }} placeholder={isTouch ? "内容（不超过10000字 · @用户名 提及）" : "内容（不超过10000字 · Enter 保存 · @提及 · Alt+Enter 换行）"} rows={10} maxLength={10000} />
        </div>

        {/* 标签 */}
        <div className="p-3 sm:p-4" style={{ background: 'var(--color-surface)', border: '1px solid var(--color-hairline)' }}>
          <label className="block text-[16px] sm:text-[20px] font-medium mb-2" style={{ color: 'var(--color-ink)' }}>标签（已选 {selectedTags.length}）</label>
          <div className="flex flex-wrap gap-1 sm:gap-1.5 mb-3">
            {tags.map(tag => {
              const disabled = tag.is_admin_only && !isAdmin;
              return (
                <button type="button" key={tag.id} onClick={() => !disabled && toggleTag(tag.id)} disabled={disabled}
                  className="px-2 sm:px-2.5 py-1 text-[16px] sm:text-[20px] transition-colors duration-200"
                  style={{
                    background: selectedTags.includes(tag.id) ? 'var(--color-accent)' : 'var(--color-canvas)',
                    color: selectedTags.includes(tag.id) ? 'white' : tag.is_admin_only ? 'var(--color-error)' : 'var(--color-body)',
                    border: `1px solid ${tag.is_admin_only ? 'var(--color-error)' : 'var(--color-hairline)'}`,
                    opacity: disabled ? 0.4 : 1, cursor: disabled ? 'not-allowed' : 'pointer',
                  }}
                >#{tag.name}</button>
              );
            })}
          </div>
          <div className="flex gap-2 pt-2" style={{ borderTop: '1px solid var(--color-hairline)' }}>
            <input type="text" value={tagRequestName} onChange={(e) => setTagRequestName(e.target.value)} className="flex-1 px-2 sm:px-3 py-1.5 text-[16px] sm:text-[20px]" style={{ background: 'var(--color-canvas)', border: '1px solid var(--color-hairline)', color: 'var(--color-ink)' }} placeholder="请求新标签..." />
            <button type="button" onClick={requestTag} disabled={!tagRequestName.trim()} className="px-2 sm:px-3 py-1.5 text-[16px] sm:text-[20px] font-medium text-white transition-colors duration-200 disabled:opacity-50" style={{ background: 'var(--color-muted)' }}>请求</button>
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
            <div className="mt-2"><label className="block text-[14px] sm:text-[20px] mb-1" style={{ color: 'var(--color-body)' }}>访问密钥</label>
              <input type="text" value={accessKey} onChange={(e) => setAccessKey(e.target.value)} className="w-full px-3 py-2 text-[16px] sm:text-[20px]" style={{ background: 'var(--color-canvas)', border: '1px solid var(--color-hairline)', color: 'var(--color-ink)' }} placeholder="设置密钥" />
            </div>
          )}
          {privacyType === 'restricted' && (
            <div className="mt-2"><label className="block text-[14px] sm:text-[20px] mb-2" style={{ color: 'var(--color-body)' }}>选择可见成员（已选 {visibleTo.length} 人）</label>
              <div className="max-h-48 overflow-y-auto space-y-1 p-2" style={{ background: 'var(--color-canvas)', border: '1px solid var(--color-hairline)' }}>
                {allUsers.filter(u => u.id !== user?.id).map(u => (
                  <label key={u.id} className="flex items-center gap-2 py-1 px-2 cursor-pointer text-[16px] sm:text-[20px]" style={{ color: 'var(--color-ink)' }}>
                    <input type="checkbox" checked={visibleTo.includes(u.id)} onChange={() => toggleUser(u.id)} className="w-4 h-4" />{u.username}{u.student_id && <span style={{ color: 'var(--color-muted)' }}>({u.student_id})</span>}
                  </label>
                ))}
              </div>
            </div>
          )}
        </div>

        {saveMessage && <p className="text-[14px] sm:text-[20px]" style={{ color: saveMessage.includes('失败') ? 'var(--color-error)' : 'var(--color-accent)' }}>{saveMessage}</p>}
        <div className="flex gap-3 pt-2">
          <button onClick={handleSave} disabled={saving} className="inline-flex items-center justify-center h-8 sm:h-10 px-4 sm:px-5 text-[16px] sm:text-[20px] font-medium text-white transition-colors duration-200 disabled:opacity-50" style={{ background: 'var(--color-accent)' }}>{saving ? '保存中...' : '保存修改'}</button>
          <button onClick={() => router.back()} className="inline-flex items-center justify-center h-8 sm:h-10 px-4 sm:px-5 text-[16px] sm:text-[20px] font-medium transition-colors duration-200" style={{ color: 'var(--color-ink)', border: '1px solid var(--color-hairline)' }}>取消</button>
        </div>
      </div>
    </div>
  );
}
