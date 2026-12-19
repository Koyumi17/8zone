'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase';
import { useAuth } from '@/lib/AuthContext';
import { fetchForViewer } from '@/lib/read-api-client';
import { useToast } from '@/components/ToastProvider';

type Punishment = {
  id: number;
  username: string;
  student_id: string | null;
  reason: string;
  punishment_type: string;
  punishment_duration: string | null;
  punishment_result: string;
  admin_admonition: string | null;
  issued_by: string;
  created_at: string;
};

const TYPE_OPTIONS = [
  { value: 'permanent_ban', label: '死刑（永久封禁）' },
  { value: 'timed_ban', label: '有期徒刑（限时封禁）' },
  { value: 'mute', label: '禁言' },
];

export default function AdminDungeonPage() {
  const [punishments, setPunishments] = useState<Punishment[]>([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({
    username: '',
    student_id: '',
    reason: '',
    punishment_type: 'permanent_ban',
    punishment_result: '',
    admin_admonition: '',
  });
  const [submitting, setSubmitting] = useState(false);

  const router = useRouter();
  const supabase = createClient();
  const { user, profile, loading: authLoading } = useAuth();
  const isAdmin = profile?.role === 'admin';
  const { toast } = useToast();

  useEffect(() => {
    if (authLoading) return;
    if (!user) { router.push('/auth'); return; }
    if (!isAdmin) { router.push('/'); return; }
    fetchPunishments();
  }, [user, profile, authLoading]);

  const fetchPunishments = async () => {
    try {
      const res = await fetchForViewer('/api/admin/dungeon');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setPunishments(data.punishments || []);
    } catch (error) {
      console.error('加载处罚公示失败:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.username.trim() || !form.reason.trim() || !form.punishment_result.trim()) {
      toast('请填写用户名、原因和处罚结果', 'warning');
      return;
    }
    setSubmitting(true);
    const { error } = await supabase.from('dungeon_punishments').insert({
      username: form.username.trim(),
      student_id: form.student_id.trim() || null,
      reason: form.reason.trim(),
      punishment_type: form.punishment_type,
      punishment_result: form.punishment_result.trim(),
      admin_admonition: form.admin_admonition.trim() || null,
      issued_by: profile?.username || '管理员',
    });
    if (error) { toast(error.message, 'error'); setSubmitting(false); return; }
    setForm({ username: '', student_id: '', reason: '', punishment_type: 'permanent_ban', punishment_result: '', admin_admonition: '' });
    fetchPunishments();
    setSubmitting(false);
    toast('处罚已公示', 'success');
  };

  const handleDelete = async (id: number) => {
    if (!window.confirm('确定撤销此处罚公示吗？')) return;
    await supabase.from('dungeon_punishments').delete().eq('id', id);
    setPunishments(prev => prev.filter(p => p.id !== id));
    toast('处罚公示已撤销', 'success');
  };

  if (!user || !isAdmin) return null;
  if (loading) return <p className="text-center py-24 text-[20px]" style={{ color: 'var(--color-muted)' }}>加载中...</p>;

  return (
    <div className="page-shell">
      <button onClick={() => router.back()} className="font-[family-name:var(--font-heading)] text-[20px] inline-block mb-8 transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-muted)' }}>返回</button>
      <h1 className="font-[family-name:var(--font-heading)] text-[36px] font-normal tracking-[-0.02em] leading-[1.1] mb-10" style={{ color: 'var(--color-ink)' }}>地牢管理</h1>

      {/* Add form */}
      <form onSubmit={handleSubmit} className="p-6 mb-10 space-y-4" style={{ background: 'var(--color-canvas)', border: '1px solid var(--color-hairline)' }}>
        <h2 className="font-[family-name:var(--font-heading)] text-[24px] font-normal mb-2" style={{ color: 'var(--color-ink)' }}>新增处罚公示</h2>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-[20px] font-medium mb-1" style={{ color: 'var(--color-ink)' }}>用户名 *</label>
            <input type="text" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} className="w-full px-3 py-2 text-[20px]" style={{ background: 'var(--color-surface)', border: '1px solid var(--color-hairline)', color: 'var(--color-ink)' }} placeholder="用户名" required />
          </div>
          <div>
            <label className="block text-[20px] font-medium mb-1" style={{ color: 'var(--color-ink)' }}>学号</label>
            <input type="text" value={form.student_id} onChange={(e) => setForm({ ...form, student_id: e.target.value })} className="w-full px-3 py-2 text-[20px]" style={{ background: 'var(--color-surface)', border: '1px solid var(--color-hairline)', color: 'var(--color-ink)' }} placeholder="选填" />
          </div>
        </div>

        <div>
          <label className="block text-[20px] font-medium mb-1" style={{ color: 'var(--color-ink)' }}>受处罚原因 *</label>
          <input type="text" value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} className="w-full px-3 py-2 text-[20px]" style={{ background: 'var(--color-surface)', border: '1px solid var(--color-hairline)', color: 'var(--color-ink)' }} placeholder="如：大声说话" required />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-[20px] font-medium mb-1" style={{ color: 'var(--color-ink)' }}>处罚类型 *</label>
            <select value={form.punishment_type} onChange={(e) => setForm({ ...form, punishment_type: e.target.value })} className="w-full px-3 py-2 text-[20px]" style={{ background: 'var(--color-surface)', border: '1px solid var(--color-hairline)', color: 'var(--color-ink)' }}>
              {TYPE_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-[20px] font-medium mb-1" style={{ color: 'var(--color-ink)' }}>处罚结果 *</label>
            <input type="text" value={form.punishment_result} onChange={(e) => setForm({ ...form, punishment_result: e.target.value })} className="w-full px-3 py-2 text-[20px]" style={{ background: 'var(--color-surface)', border: '1px solid var(--color-hairline)', color: 'var(--color-ink)' }} placeholder="如：死刑 / 封禁7天" required />
          </div>
        </div>

        <div>
          <label className="block text-[20px] font-medium mb-1" style={{ color: 'var(--color-ink)' }}>管理员告诫</label>
          <textarea value={form.admin_admonition} onChange={(e) => setForm({ ...form, admin_admonition: e.target.value })} className="w-full px-3 py-2 text-[20px] resize-none" style={{ background: 'var(--color-surface)', border: '1px solid var(--color-hairline)', color: 'var(--color-ink)' }} rows={3} placeholder="给受处罚人员的告诫..." />
        </div>

        <button type="submit" disabled={submitting} className="px-6 py-2 text-[20px] font-medium text-white transition-colors duration-200 disabled:opacity-50" style={{ background: 'var(--color-error)' }}>
          {submitting ? '提交中...' : '公示处罚'}
        </button>
      </form>

      {/* Existing punishments */}
      <h2 className="font-[family-name:var(--font-heading)] text-[24px] font-normal mb-4" style={{ color: 'var(--color-ink)' }}>当前公示 ({punishments.length})</h2>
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
                <span className="text-[20px] ml-3 font-medium" style={{ color: 'var(--color-error)' }}>{p.punishment_result}</span>
              </div>
              <button onClick={() => handleDelete(p.id)} className="text-[20px] font-medium transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-muted)' }}>撤销</button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
