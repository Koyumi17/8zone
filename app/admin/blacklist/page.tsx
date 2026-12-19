'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase';
import { useAuth } from '@/lib/AuthContext';
import { useSiteConfig } from '@/lib/useSiteConfig';
import { fetchForViewer } from '@/lib/read-api-client';
import { useToast } from '@/components/ToastProvider';

const TYPE_OPTIONS = [
  { value: 'permanent_ban', label: '死刑（永久封禁）' },
  { value: 'timed_ban', label: '有期徒刑（限时封禁）' },
  { value: 'mute', label: '禁言' },
];

export default function BlacklistPage() {
  const [list, setList] = useState<{ id: number; ip: string; reason: string; created_at: string }[]>([]);
  const [newIp, setNewIp] = useState('');
  const [newReason, setNewReason] = useState('');
  const [punishmentType, setPunishmentType] = useState('permanent_ban');
  const [punishmentResult, setPunishmentResult] = useState('');
  const [adminAdmonition, setAdminAdmonition] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const router = useRouter();
  const supabase = createClient();
  const { user, profile, loading: authLoading } = useAuth();
  const { webmasterUsername } = useSiteConfig();
  const isWebmaster = profile?.role === 'admin' && profile?.username === webmasterUsername;
  const { toast } = useToast();

  useEffect(() => {
    if (authLoading) return;
    if (!user) { router.push('/auth'); return; }
    if (!webmasterUsername) return;
    if (!isWebmaster) { router.push('/'); return; }
    fetchList();
  }, [user, profile, authLoading, webmasterUsername]);

  const fetchList = async () => {
    try {
      const res = await fetchForViewer('/api/admin/blacklist');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setList(data.blacklist || []);
    } catch (error) {
      console.error('加载黑名单失败:', error);
    }
  };

  const getToken = async () => { const { data } = await supabase.auth.getSession(); return data.session?.access_token || ''; };

  const addIp = async () => {
    if (!newIp.trim()) return;
    setSubmitting(true);
    const token = await getToken();
    const res = await fetch('/api/admin/blacklist', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        ip: newIp.trim(),
        reason: newReason.trim() || null,
        punishment_type: punishmentType,
        punishment_result: punishmentResult.trim() || punishmentType === 'permanent_ban' ? '死刑' : punishmentResult.trim(),
        admin_admonition: adminAdmonition.trim() || null,
        issued_by: profile?.username || 'Admin Kino',
      }),
    });
    const data = await res.json();
    if (!res.ok) { toast(data.error || '添加失败', 'error'); setSubmitting(false); return; }
    setNewIp(''); setNewReason(''); setPunishmentResult(''); setAdminAdmonition('');
    fetchList();
    setSubmitting(false);
    if (data.matched_users > 0) {
      toast(`IP 已封禁，${data.matched_users} 名用户已同步至地牢`, 'success');
    } else {
      toast('IP 已加入黑名单（未匹配到在线用户）', 'success');
    }
  };

  const removeIp = async (id: number) => {
    const token = await getToken();
    await fetch('/api/admin/blacklist', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ id }),
    });
    fetchList();
    toast('IP 已移除', 'success');
  };

  if (!user || !isWebmaster) return null;

  return (
    <div className="page-shell">
      <button onClick={() => router.back()} className="font-[family-name:var(--font-heading)] text-[20px] inline-block mb-8 transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-muted)' }}>返回</button>
      <h1 className="font-[family-name:var(--font-heading)] text-[36px] font-normal tracking-[-0.02em] leading-[1.1] mb-10" style={{ color: 'var(--color-ink)' }}>IP 黑名单</h1>

      <div className="p-6 mb-8 space-y-4" style={{ background: 'var(--color-canvas)', border: '1px solid var(--color-hairline)' }}>
        <div className="flex gap-2">
          <input type="text" value={newIp} onChange={(e) => setNewIp(e.target.value)} className="flex-1 px-3 py-2 text-[20px]" style={{ background: 'var(--color-surface)', border: '1px solid var(--color-hairline)', color: 'var(--color-ink)' }} placeholder="IP 地址（如 192.168.1.1）" />
          <input type="text" value={newReason} onChange={(e) => setNewReason(e.target.value)} className="w-40 px-3 py-2 text-[20px]" style={{ background: 'var(--color-surface)', border: '1px solid var(--color-hairline)', color: 'var(--color-ink)' }} placeholder="原因" />
        </div>

        {/* 地牢同步字段 */}
        <div className="pt-2" style={{ borderTop: '1px solid var(--color-hairline)' }}>
          <p className="text-[20px] font-medium mb-2" style={{ color: 'var(--color-muted)' }}>同步至地牢公示（如该 IP 下有用户）</p>
          <div className="grid grid-cols-2 gap-3 mb-3">
            <div>
              <label className="block text-[20px] mb-1" style={{ color: 'var(--color-body)' }}>处罚类型</label>
              <select value={punishmentType} onChange={(e) => { setPunishmentType(e.target.value); if (e.target.value === 'permanent_ban' && !punishmentResult) setPunishmentResult('死刑'); }} className="w-full px-3 py-2 text-[20px]" style={{ background: 'var(--color-surface)', border: '1px solid var(--color-hairline)', color: 'var(--color-ink)' }}>
                {TYPE_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-[20px] mb-1" style={{ color: 'var(--color-body)' }}>处罚结果</label>
              <input type="text" value={punishmentResult} onChange={(e) => setPunishmentResult(e.target.value)} className="w-full px-3 py-2 text-[20px]" style={{ background: 'var(--color-surface)', border: '1px solid var(--color-hairline)', color: 'var(--color-ink)' }} placeholder="如：死刑 / 封禁7天" />
            </div>
          </div>
          <div className="mb-3">
            <label className="block text-[20px] mb-1" style={{ color: 'var(--color-body)' }}>管理员告诫</label>
            <input type="text" value={adminAdmonition} onChange={(e) => setAdminAdmonition(e.target.value)} className="w-full px-3 py-2 text-[20px]" style={{ background: 'var(--color-surface)', border: '1px solid var(--color-hairline)', color: 'var(--color-ink)' }} placeholder="给受处罚人员的告诫..." />
          </div>
          <button onClick={addIp} disabled={!newIp.trim() || submitting} className="px-4 py-2 text-[20px] font-medium text-white transition-colors duration-200 disabled:opacity-50" style={{ background: 'var(--color-error)' }}>
            {submitting ? '封禁中...' : '封禁并同步地牢'}
          </button>
        </div>
      </div>

      {list.length === 0 ? (
        <p className="text-[20px]" style={{ color: 'var(--color-muted)' }}>暂无封禁 IP</p>
      ) : (
        <div className="space-y-1">
          {list.map((b) => (
            <div key={b.id} className="flex items-center justify-between py-2 px-3" style={{ background: 'var(--color-surface)' }}>
              <div>
                <span className="font-mono text-[20px] font-medium" style={{ color: 'var(--color-error)' }}>{b.ip}</span>
                {b.reason && <span className="text-[20px] ml-3" style={{ color: 'var(--color-muted)' }}>{b.reason}</span>}
                <span className="text-[20px] ml-3" style={{ color: 'var(--color-muted)' }}>{new Date(b.created_at).toLocaleDateString('zh-CN')}</span>
              </div>
              <button onClick={() => removeIp(b.id)} className="text-[20px] font-medium transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-muted)' }}>解除</button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
