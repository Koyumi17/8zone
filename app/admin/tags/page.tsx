'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase';
import { useAuth } from '@/lib/AuthContext';
import { useToast } from '@/components/ToastProvider';

type Tag = { id: number; name: string; is_admin_only: boolean; created_at: string };
type TagRequest = { id: number; name: string; requested_by: string; requester_username?: string; status: string; created_at: string };

export default function AdminTagsPage() {
  const [tags, setTags] = useState<Tag[]>([]);
  const [requests, setRequests] = useState<TagRequest[]>([]);
  const [tab, setTab] = useState<'tags' | 'requests'>('tags');
  const [newTagName, setNewTagName] = useState('');
  const [newTagAdmin, setNewTagAdmin] = useState(false);
  const [loading, setLoading] = useState(true);
  const router = useRouter(); const supabase = createClient();
  const { user, profile } = useAuth(); const isAdmin = profile?.role === 'admin';
  const { toast } = useToast();

  useEffect(() => {
    if (!user) { router.push('/auth'); return; }
    if (!isAdmin) { router.push('/'); return; }
    fetchAll();
  }, [user, profile]);

  const fetchAll = async () => {
    const [tagsRes, reqsRes] = await Promise.all([
      supabase.from('tags').select('*').order('name'),
      supabase.from('tag_requests').select('*').order('created_at', { ascending: false }),
    ]);
    setTags(tagsRes.data || []);
    const reqs = reqsRes.data || [];
    if (reqs.length > 0) {
      const userIds = [...new Set(reqs.map(r => r.requested_by))];
      const { data: profiles } = await supabase.from('profiles').select('id, username').in('id', userIds);
      const um = new Map(); profiles?.forEach((p: any) => um.set(p.id, p.username));
      setRequests(reqs.map(r => ({ ...r, requester_username: um.get(r.requested_by) || '未知' })));
    } else setRequests([]);
    setLoading(false);
  };

  const addTag = async () => {
    const name = newTagName.trim();
    if (!name) return;
    const { error } = await supabase.from('tags').insert({ name, is_admin_only: newTagAdmin });
    if (error) { toast(error.message.includes('duplicate') ? '标签已存在' : error.message, 'error'); return; }
    setNewTagName(''); setNewTagAdmin(false);
    fetchAll(); toast('标签已添加', 'success');
  };

  const deleteTag = async (id: number) => {
    if (!window.confirm('确定删除此标签？所有帖子上的该标签也会被移除。')) return;
    await supabase.from('tags').delete().eq('id', id);
    setTags(prev => prev.filter(t => t.id !== id));
    toast('标签已删除', 'success');
  };

  const handleRequest = async (reqId: number, status: 'approved' | 'rejected') => {
    if (!window.confirm(`确定${status === 'approved' ? '通过' : '拒绝'}此标签请求吗？`)) return;
    const req = requests.find(r => r.id === reqId);
    if (!req) return;
    await supabase.from('tag_requests').update({ status }).eq('id', reqId);
    if (status === 'approved') {
      await supabase.from('tags').insert({ name: req.name, is_admin_only: false });
    }
    setRequests(prev => prev.map(r => r.id === reqId ? { ...r, status } : r));
    fetchAll();
    toast(status === 'approved' ? '标签请求已通过' : '标签请求已拒绝', 'success');
  };

  if (!user || !isAdmin) return null;
  if (loading) return <p className="text-center py-24 text-[20px]" style={{ color: 'var(--color-muted)' }}>加载中...</p>;

  return (
    <div className="max-w-3xl mx-auto px-6 py-24">
      <button onClick={() => router.back()} className="font-[family-name:var(--font-heading)] text-[20px] inline-block mb-8 transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-muted)' }}>返回</button>
      <h1 className="font-[family-name:var(--font-heading)] text-[36px] font-normal tracking-[-0.02em] leading-[1.1] mb-10" style={{ color: 'var(--color-ink)' }}>标签管理</h1>

      {/* Tabs */}
      <div className="flex gap-0 mb-8" style={{ borderBottom: '2px solid var(--color-hairline)' }}>
        <button onClick={() => setTab('tags')} className="px-6 py-2 text-[20px] font-medium transition-colors duration-200"
          style={{ color: tab === 'tags' ? 'var(--color-accent)' : 'var(--color-muted)', borderBottom: tab === 'tags' ? '2px solid var(--color-accent)' : '2px solid transparent', marginBottom: '-2px' }}
        >标签库 ({tags.length})</button>
        <button onClick={() => setTab('requests')} className="px-6 py-2 text-[20px] font-medium transition-colors duration-200"
          style={{ color: tab === 'requests' ? 'var(--color-accent)' : 'var(--color-muted)', borderBottom: tab === 'requests' ? '2px solid var(--color-accent)' : '2px solid transparent', marginBottom: '-2px' }}
        >标签请求 ({requests.filter(r => r.status === 'pending').length})</button>
      </div>

      {tab === 'tags' && (
        <>
          <div className="flex gap-2 mb-6 p-4" style={{ background: 'var(--color-canvas)', border: '1px solid var(--color-hairline)' }}>
            <input type="text" value={newTagName} onChange={(e) => setNewTagName(e.target.value)}
              className="flex-1 px-3 py-2 text-[20px]" style={{ background: 'var(--color-surface)', border: '1px solid var(--color-hairline)', color: 'var(--color-ink)' }}
              placeholder="新标签名" onKeyDown={(e) => { if (e.key === 'Enter') addTag(); }} />
            <label className="flex items-center gap-1 px-3 text-[20px] cursor-pointer" style={{ color: 'var(--color-body)' }}>
              <input type="checkbox" checked={newTagAdmin} onChange={(e) => setNewTagAdmin(e.target.checked)} />管理专用
            </label>
            <button onClick={addTag} disabled={!newTagName.trim()} className="px-4 py-2 text-[20px] font-medium text-white transition-colors duration-200 disabled:opacity-50" style={{ background: 'var(--color-accent)' }}>添加</button>
          </div>

          <div className="space-y-1">
            {tags.map(tag => (
              <div key={tag.id} className="flex items-center justify-between py-2 px-3" style={{ background: 'var(--color-surface)' }}>
                <span className="text-[20px]" style={{ color: tag.is_admin_only ? 'var(--color-error)' : 'var(--color-body)' }}>
                  #{tag.name}
                  {tag.is_admin_only && <span className="ml-2 text-[20px]" style={{ color: 'var(--color-muted)' }}>管理专用</span>}
                </span>
                <button onClick={() => deleteTag(tag.id)} className="text-[20px] font-medium transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-muted)' }}>删除</button>
              </div>
            ))}
          </div>
        </>
      )}

      {tab === 'requests' && (
        <>
          {requests.filter(r => r.status === 'pending').length === 0 ? (
            <p className="text-center py-8 text-[20px]" style={{ color: 'var(--color-muted)' }}>暂无待处理请求</p>
          ) : (
            <div className="space-y-2">
              {requests.filter(r => r.status === 'pending').map(req => (
                <div key={req.id} className="flex items-center justify-between p-3" style={{ background: 'var(--color-canvas)', border: '1px solid var(--color-hairline)' }}>
                  <div>
                    <span className="text-[20px] font-medium" style={{ color: 'var(--color-ink)' }}>#{req.name}</span>
                    <span className="text-[20px] ml-3" style={{ color: 'var(--color-muted)' }}>请求人: {req.requester_username}</span>
                    <span className="text-[20px] ml-2" style={{ color: 'var(--color-muted)' }}>{new Date(req.created_at).toLocaleDateString('zh-CN')}</span>
                  </div>
                  <div className="flex gap-2">
                    <button onClick={() => handleRequest(req.id, 'approved')} className="px-3 py-1 text-[20px] font-medium text-white transition-colors duration-200" style={{ background: 'var(--color-accent)' }}>通过</button>
                    <button onClick={() => handleRequest(req.id, 'rejected')} className="px-3 py-1 text-[20px] font-medium text-white transition-colors duration-200" style={{ background: 'var(--color-error)' }}>拒绝</button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {requests.filter(r => r.status !== 'pending').length > 0 && (
            <div className="mt-8">
              <h3 className="font-[family-name:var(--font-heading)] text-[20px] font-medium mb-2" style={{ color: 'var(--color-muted)' }}>已处理</h3>
              {requests.filter(r => r.status !== 'pending').map(req => (
                <div key={req.id} className="flex items-center justify-between py-1 px-3 text-[20px]" style={{ color: 'var(--color-muted)' }}>
                  <span>#{req.name} — {req.requester_username}</span>
                  <span style={{ color: req.status === 'approved' ? 'var(--color-accent)' : 'var(--color-error)' }}>{req.status === 'approved' ? '已通过' : '已拒绝'}</span>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
