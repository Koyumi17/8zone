'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase';
import { useAuth } from '@/lib/AuthContext';
import { useSiteConfig } from '@/lib/useSiteConfig';
import { fetchForViewer } from '@/lib/read-api-client';
import { useToast } from '@/components/ToastProvider';

// --- Types ---
type Punishment = {
  id: number; username: string; student_id: string | null; reason: string;
  punishment_type: string; punishment_result: string; admin_admonition: string | null;
  issued_by: string; created_at: string; is_pinned?: boolean;
};
type BlacklistEntry = { id: number; ip: string; reason: string | null; created_at: string };

const TYPE_OPTIONS = [
  { value: 'permanent_ban', label: '死刑（永久封禁）' },
  { value: 'timed_ban', label: '有期徒刑（限时封禁）' },
  { value: 'mute', label: '禁言' },
];
const TYPE_LABELS: Record<string, string> = { permanent_ban: '死刑', timed_ban: '有期徒刑', mute: '禁言' };
const TYPE_COLORS: Record<string, string> = { permanent_ban: 'var(--color-error)', timed_ban: 'var(--color-warning)', mute: 'var(--color-accent-blue)' };

export default function PenaltiesPage() {
  const [tab, setTab] = useState<'dungeon' | 'blacklist'>('dungeon');
  const [punishments, setPunishments] = useState<Punishment[]>([]);
  const [blacklist, setBlacklist] = useState<BlacklistEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [allUsers, setAllUsers] = useState<{ id: string; username: string }[]>([]);

  // Dungeon form
  const [dForm, setDForm] = useState({ username: '', student_id: '', reason: '', punishment_type: 'permanent_ban', punishment_result: '', admin_admonition: '' });
  // Blacklist form
  const [blForm, setBLForm] = useState({ ip: '', reason: '', punishment_type: 'permanent_ban', punishment_result: '', admin_admonition: '' });

  const router = useRouter(); const supabase = createClient();
  const { user, profile, loading: authLoading } = useAuth(); const { webmasterUsername } = useSiteConfig();
  const isAdmin = profile?.role === 'admin';
  const isWebmaster = isAdmin && profile?.username === webmasterUsername;
  const { toast } = useToast();

  useEffect(() => {
    if (authLoading) return;
    if (!user) { router.push('/auth'); return; }
    if (!isAdmin) { router.push('/'); return; }
    fetchAll();
  }, [user, profile, authLoading]);

  const fetchAll = async () => {
    try {
      const res = await fetchForViewer('/api/admin/penalties');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setPunishments(data.punishments || []);
      setBlacklist(data.blacklist || []);
      setAllUsers(data.allUsers || []);
    } catch (error) {
      console.error('加载处罚数据失败:', error);
    } finally {
      setLoading(false);
    }
  };

  // --- Dungeon actions ---
  const addPunishment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dForm.username.trim() || !dForm.reason.trim() || !dForm.punishment_result.trim()) { toast('请填写用户名、原因和处罚结果', 'warning'); return; }
    setSubmitting(true);
    const { error } = await supabase.from('dungeon_punishments').insert({
      username: dForm.username.trim(), student_id: dForm.student_id.trim() || null,
      reason: dForm.reason.trim(), punishment_type: dForm.punishment_type,
      punishment_result: dForm.punishment_result.trim(),
      admin_admonition: dForm.admin_admonition.trim() || null,
      issued_by: profile?.username || '管理员',
    });
    if (error) { toast(error.message, 'error'); setSubmitting(false); return; }
    setDForm({ username: '', student_id: '', reason: '', punishment_type: 'permanent_ban', punishment_result: '', admin_admonition: '' });
    fetchAll(); setSubmitting(false);
    toast('处罚已公示', 'success');
  };

  const togglePin = async (id: number, current: boolean) => {
    await supabase.from('dungeon_punishments').update({ is_pinned: !current }).eq('id', id);
    setPunishments(prev => prev.map(p => p.id === id ? { ...p, is_pinned: !current } : p));
    toast(current ? '已取消置顶' : '已置顶', 'success');
  };

  const removePunishment = async (id: number) => {
    if (!window.confirm('确定撤销此处罚公示吗？')) return;
    await supabase.from('dungeon_punishments').delete().eq('id', id);
    setPunishments(prev => prev.filter(p => p.id !== id));
    toast('已撤销', 'success');
  };

  const getToken = async () => { const { data } = await supabase.auth.getSession(); return data.session?.access_token || ''; };

  // --- Blacklist actions ---
  const addBlacklist = async () => {
    if (!blForm.ip.trim()) return;
    setSubmitting(true);
    const token = await getToken();
    const res = await fetch('/api/admin/blacklist', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        ip: blForm.ip.trim(), reason: blForm.reason.trim() || null,
        punishment_type: blForm.punishment_type,
        punishment_result: blForm.punishment_result.trim() || (blForm.punishment_type === 'permanent_ban' ? '死刑' : ''),
        admin_admonition: blForm.admin_admonition.trim() || null,
        issued_by: profile?.username || 'Admin Kino',
      }),
    });
    const data = await res.json();
    if (!res.ok) { toast(data.error || '添加失败', 'error'); setSubmitting(false); return; }
    setBLForm({ ip: '', reason: '', punishment_type: 'permanent_ban', punishment_result: '', admin_admonition: '' });
    fetchAll(); setSubmitting(false);
    toast(data.matched_users > 0 ? `IP 已封禁，${data.matched_users} 名用户已同步至地牢` : 'IP 已加入黑名单', 'success');
  };

  const removeBlacklist = async (id: number) => {
    const token = await getToken();
    await fetch('/api/admin/blacklist', { method: 'DELETE', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ id }) });
    setBlacklist(prev => prev.filter(b => b.id !== id));
    toast('IP 已移除', 'success');
  };

  if (!user || !isAdmin) return null;
  if (loading) return <p className="text-center py-24 text-[20px]" style={{ color: 'var(--color-muted)' }}>加载中...</p>;

  return (
    <div className="page-shell">
      <button onClick={() => router.back()} className="font-[family-name:var(--font-heading)] text-[20px] inline-block mb-8 transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-muted)' }}>返回</button>
      <h1 className="font-[family-name:var(--font-heading)] text-[36px] font-normal tracking-[-0.02em] leading-[1.1] mb-10" style={{ color: 'var(--color-ink)' }}>处罚管理</h1>

      {/* Tabs */}
      <div className="flex gap-0 mb-8" style={{ borderBottom: '2px solid var(--color-hairline)' }}>
        <button
          onClick={() => setTab('dungeon')}
          className="px-6 py-2 text-[20px] font-medium transition-colors duration-200"
          style={{
            color: tab === 'dungeon' ? 'var(--color-accent)' : 'var(--color-muted)',
            borderBottom: tab === 'dungeon' ? '2px solid var(--color-accent)' : '2px solid transparent',
            marginBottom: '-2px',
          }}
        >
          地牢公示 ({punishments.length})
        </button>
        <button
          onClick={() => setTab('blacklist')}
          className="px-6 py-2 text-[20px] font-medium transition-colors duration-200"
          style={{
            color: tab === 'blacklist' ? 'var(--color-accent)' : 'var(--color-muted)',
            borderBottom: tab === 'blacklist' ? '2px solid var(--color-accent)' : '2px solid transparent',
            marginBottom: '-2px',
          }}
        >
          IP 黑名单 ({blacklist.length})
        </button>
      </div>

      {/* === Tab: 地牢管理 === */}
      {tab === 'dungeon' && (
        <>
          <form onSubmit={addPunishment} className="p-6 mb-10 space-y-4" style={{ background: 'var(--color-canvas)', border: '1px solid var(--color-hairline)' }}>
            <h2 className="font-[family-name:var(--font-heading)] text-[24px] font-normal mb-2" style={{ color: 'var(--color-ink)' }}>新增处罚公示</h2>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-[20px] font-medium mb-1" style={{ color: 'var(--color-ink)' }}>用户名 *</label>
                <select value={dForm.username} onChange={(e) => { const u = allUsers.find(u => u.username === e.target.value); setDForm({ ...dForm, username: e.target.value }); }} className="w-full px-3 py-2 text-[20px]" style={{ background: 'var(--color-surface)', border: '1px solid var(--color-hairline)', color: 'var(--color-ink)' }} required>
                  <option value="">选择用户</option>
                  {allUsers.map(u => <option key={u.id} value={u.username}>{u.username}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-[20px] font-medium mb-1" style={{ color: 'var(--color-ink)' }}>学号</label>
                <input type="text" value={dForm.student_id} onChange={(e) => setDForm({ ...dForm, student_id: e.target.value })} className="w-full px-3 py-2 text-[20px]" style={{ background: 'var(--color-surface)', border: '1px solid var(--color-hairline)', color: 'var(--color-ink)' }} placeholder="选填" />
              </div>
            </div>
            <div>
              <label className="block text-[20px] font-medium mb-1" style={{ color: 'var(--color-ink)' }}>受处罚原因 *</label>
              <input type="text" value={dForm.reason} onChange={(e) => setDForm({ ...dForm, reason: e.target.value })} className="w-full px-3 py-2 text-[20px]" style={{ background: 'var(--color-surface)', border: '1px solid var(--color-hairline)', color: 'var(--color-ink)' }} placeholder="如：大声说话" required />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-[20px] font-medium mb-1" style={{ color: 'var(--color-ink)' }}>处罚类型 *</label>
                <select value={dForm.punishment_type} onChange={(e) => setDForm({ ...dForm, punishment_type: e.target.value })} className="w-full px-3 py-2 text-[20px]" style={{ background: 'var(--color-surface)', border: '1px solid var(--color-hairline)', color: 'var(--color-ink)' }}>
                  {TYPE_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-[20px] font-medium mb-1" style={{ color: 'var(--color-ink)' }}>处罚结果 *</label>
                <input type="text" value={dForm.punishment_result} onChange={(e) => setDForm({ ...dForm, punishment_result: e.target.value })} className="w-full px-3 py-2 text-[20px]" style={{ background: 'var(--color-surface)', border: '1px solid var(--color-hairline)', color: 'var(--color-ink)' }} placeholder="如：死刑 / 封禁7天" required />
              </div>
            </div>
            <div>
              <label className="block text-[20px] font-medium mb-1" style={{ color: 'var(--color-ink)' }}>管理员告诫</label>
              <textarea value={dForm.admin_admonition} onChange={(e) => setDForm({ ...dForm, admin_admonition: e.target.value })} className="w-full px-3 py-2 text-[20px] resize-none" style={{ background: 'var(--color-surface)', border: '1px solid var(--color-hairline)', color: 'var(--color-ink)' }} rows={2} placeholder="给受处罚人员的告诫..." />
            </div>
            <button type="submit" disabled={submitting} className="px-6 py-2 text-[20px] font-medium text-white transition-colors duration-200 disabled:opacity-50" style={{ background: 'var(--color-error)' }}>{submitting ? '提交中...' : '公示处罚'}</button>
          </form>

          {punishments.length === 0 ? (
            <p className="text-center py-8 text-[20px]" style={{ color: 'var(--color-muted)' }}>暂无处罚公示</p>
          ) : (
            <div className="space-y-2">
              {punishments.map((p) => (
                <div key={p.id} className="flex items-center justify-between p-4" style={{ background: 'var(--color-canvas)', border: '1px solid var(--color-hairline)' }}>
                  <div>
                    <span className="font-[family-name:var(--font-heading)] text-[20px] font-medium" style={{ color: 'var(--color-ink)' }}>{p.username}</span>
                    {p.student_id && <span className="text-[20px] ml-2" style={{ color: 'var(--color-muted)' }}>({p.student_id})</span>}
                    <span className="text-[20px] ml-3" style={{ color: 'var(--color-muted)' }}>{p.reason}</span>
                    <span className="text-[20px] ml-3 font-medium" style={{ color: TYPE_COLORS[p.punishment_type] || 'var(--color-error)' }}>{p.punishment_result}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <button onClick={() => togglePin(p.id, p.is_pinned ?? false)} className="text-[20px] font-medium transition-colors duration-200 hover:opacity-70" style={{ color: p.is_pinned ? 'var(--color-accent)' : 'var(--color-muted)' }}>{p.is_pinned ? '📌 已置顶' : '置顶'}</button>
                    <button onClick={() => removePunishment(p.id)} className="text-[20px] font-medium transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-muted)' }}>撤销</button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {/* === Tab: IP 黑名单 === */}
      {tab === 'blacklist' && (
        <>
          <div className="p-6 mb-10 space-y-4" style={{ background: 'var(--color-canvas)', border: '1px solid var(--color-hairline)' }}>
            <h2 className="font-[family-name:var(--font-heading)] text-[24px] font-normal mb-2" style={{ color: 'var(--color-ink)' }}>新增 IP 封禁</h2>
            <div className="flex gap-2">
              <input type="text" value={blForm.ip} onChange={(e) => setBLForm({ ...blForm, ip: e.target.value })} className="flex-1 px-3 py-2 text-[20px]" style={{ background: 'var(--color-surface)', border: '1px solid var(--color-hairline)', color: 'var(--color-ink)' }} placeholder="IP 地址" />
              <input type="text" value={blForm.reason} onChange={(e) => setBLForm({ ...blForm, reason: e.target.value })} className="w-40 px-3 py-2 text-[20px]" style={{ background: 'var(--color-surface)', border: '1px solid var(--color-hairline)', color: 'var(--color-ink)' }} placeholder="原因" />
            </div>
            <div className="pt-2" style={{ borderTop: '1px solid var(--color-hairline)' }}>
              <p className="text-[20px] font-medium mb-2" style={{ color: 'var(--color-muted)' }}>同步至地牢（如该 IP 下有用户）</p>
              <div className="grid grid-cols-2 gap-3 mb-3">
                <div>
                  <label className="block text-[20px] mb-1" style={{ color: 'var(--color-body)' }}>处罚类型</label>
                  <select value={blForm.punishment_type} onChange={(e) => setBLForm({ ...blForm, punishment_type: e.target.value })} className="w-full px-3 py-2 text-[20px]" style={{ background: 'var(--color-surface)', border: '1px solid var(--color-hairline)', color: 'var(--color-ink)' }}>
                    {TYPE_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-[20px] mb-1" style={{ color: 'var(--color-body)' }}>处罚结果</label>
                  <input type="text" value={blForm.punishment_result} onChange={(e) => setBLForm({ ...blForm, punishment_result: e.target.value })} className="w-full px-3 py-2 text-[20px]" style={{ background: 'var(--color-surface)', border: '1px solid var(--color-hairline)', color: 'var(--color-ink)' }} placeholder="如：死刑 / 封禁7天" />
                </div>
              </div>
              <div className="mb-3">
                <label className="block text-[20px] mb-1" style={{ color: 'var(--color-body)' }}>管理员告诫</label>
                <input type="text" value={blForm.admin_admonition} onChange={(e) => setBLForm({ ...blForm, admin_admonition: e.target.value })} className="w-full px-3 py-2 text-[20px]" style={{ background: 'var(--color-surface)', border: '1px solid var(--color-hairline)', color: 'var(--color-ink)' }} placeholder="给受处罚人员的告诫..." />
              </div>
              <button onClick={addBlacklist} disabled={!blForm.ip.trim() || submitting} className="px-4 py-2 text-[20px] font-medium text-white transition-colors duration-200 disabled:opacity-50" style={{ background: 'var(--color-error)' }}>{submitting ? '封禁中...' : '封禁并同步地牢'}</button>
            </div>
          </div>

          {blacklist.length === 0 ? (
            <p className="text-center py-8 text-[20px]" style={{ color: 'var(--color-muted)' }}>暂无封禁 IP</p>
          ) : (
            <div className="space-y-1">
              {blacklist.map((b) => (
                <div key={b.id} className="flex items-center justify-between py-2 px-3" style={{ background: 'var(--color-surface)' }}>
                  <div>
                    <span className="font-mono text-[20px] font-medium" style={{ color: 'var(--color-error)' }}>{b.ip}</span>
                    {b.reason && <span className="text-[20px] ml-3" style={{ color: 'var(--color-muted)' }}>{b.reason}</span>}
                    <span className="text-[20px] ml-3" style={{ color: 'var(--color-muted)' }}>{new Date(b.created_at).toLocaleDateString('zh-CN')}</span>
                  </div>
                  <button onClick={() => removeBlacklist(b.id)} className="text-[20px] font-medium transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-muted)' }}>解除</button>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
