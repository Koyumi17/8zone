'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { createClient } from '@/lib/supabase';
import { useAuth } from '@/lib/AuthContext';
import { useSiteConfig } from '@/lib/useSiteConfig';
import { useToast } from '@/components/ToastProvider';

const ROLES = ['user', 'moderator', 'admin'] as const;
const ROLE_LABELS: Record<string, string> = { user: '用户', moderator: '审核员', admin: '管理员' };
const ROLE_COLORS: Record<string, string> = { user: 'var(--color-body)', moderator: 'var(--color-accent)', admin: 'var(--color-admin)' };

type UserProfile = { id: string; username: string; role: string; created_at: string; key_prefix: string | null };

export default function RolesPage() {
  const [users, setUsers] = useState<UserProfile[]>([]); const [loading, setLoading] = useState(true);
  const router = useRouter(); const supabase = createClient();
  const { user, profile } = useAuth(); const { webmasterUsername } = useSiteConfig();
  const isWebmaster = profile?.role === 'admin' && profile?.username === webmasterUsername;
  const { toast } = useToast();

  useEffect(() => {
    if (!user) { router.push('/auth'); return; }
    fetchUsers();
  }, [user, profile]);

  const fetchUsers = async () => {
    const { data: { session } } = await supabase.auth.getSession();
    const token = session?.access_token;
    if (!token) { setLoading(false); return; }
    const res = await fetch('/api/admin/members', { headers: { Authorization: `Bearer ${token}` } });
    if (res.ok) {
      const data = await res.json();
      setUsers(data.users || []);
    }
    setLoading(false);
  };

  const changeRole = async (userId: string, newRole: string) => {
    // 不能改自己的角色
    if (userId === user!.id) { toast('不能修改自己的角色', 'warning'); return; }
    // 不能改站长的角色
    const target = users.find(u => u.id === userId);
    if (target?.username === webmasterUsername) { toast('不能修改站长的角色', 'warning'); return; }

    const { data: { session } } = await supabase.auth.getSession();
    const token = session?.access_token;
    if (!token) { toast('登录已过期', 'error'); return; }

    const res = await fetch('/api/admin/roles', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ userId, role: newRole }),
    });
    const data = await res.json();
    if (!res.ok) { toast(data.error || '操作失败', 'error'); return; }

    setUsers(prev => prev.map(u => u.id === userId ? { ...u, role: newRole } : u));
    toast(`角色已更新为 ${ROLE_LABELS[newRole]}`, 'success');
  };

  if (!user) return null;
  if (loading) return <p className="text-center py-24 text-[20px]" style={{ color: 'var(--color-muted)' }}>加载中...</p>;

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-16 sm:py-24">
      <button onClick={() => router.back()} className="font-[family-name:var(--font-heading)] text-[20px] inline-block mb-8 transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-muted)' }}>返回</button>
      <h1 className="font-[family-name:var(--font-heading)] text-[28px] sm:text-[36px] font-normal tracking-[-0.02em] leading-[1.1] mb-10" style={{ color: 'var(--color-ink)' }}>成员信息</h1>

      <div className="space-y-2">
        {users.map(u => (
          <div key={u.id} className="flex flex-col sm:flex-row sm:items-center sm:justify-between p-3 sm:p-4" style={{ background: 'var(--color-canvas)', border: '1px solid var(--color-hairline)' }}>
            <div className="mb-2 sm:mb-0 min-w-0">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <Link href={`/profile/${u.id}`} className="font-[family-name:var(--font-heading)] text-[16px] sm:text-[20px] font-medium transition-colors duration-200 hover:opacity-70" style={{ color: u.username === webmasterUsername ? 'var(--color-webmaster)' : 'var(--color-ink)' }}>
                  {u.key_prefix && <span style={{ color: 'var(--color-muted)' }}>{u.key_prefix} </span>}
                  {u.username}
                  {u.username === webmasterUsername && <span className="ml-2 text-[16px] sm:text-[20px]" style={{ color: 'var(--color-muted)' }}>站长</span>}
                </Link>
                <span className="text-[16px] sm:text-[20px]" style={{ color: 'var(--color-muted)' }}>{new Date(u.created_at).toLocaleDateString('zh-CN')}</span>
              </div>
            </div>
            {isWebmaster && u.username !== webmasterUsername && u.id !== user!.id ? (
              <div className="flex items-center gap-2 flex-shrink-0 mt-2 sm:mt-0">
                <select
                  value={u.role}
                  onChange={(e) => changeRole(u.id, e.target.value)}
                  className="px-2 sm:px-3 py-1.5 text-[16px] sm:text-[20px] cursor-pointer"
                  style={{ background: 'var(--color-surface)', border: '1px solid var(--color-hairline)', color: ROLE_COLORS[u.role] || 'var(--color-body)' }}
                >
                  {ROLES.map(r => <option key={r} value={r} style={{ color: ROLE_COLORS[r] }}>{ROLE_LABELS[r]}</option>)}
                </select>
                <button
                  onClick={async () => {
                    if (!window.confirm(`确定删除用户「${u.username}」吗？所有数据将被永久删除。`)) return;
                    const { data: { session } } = await supabase.auth.getSession();
                    await fetch('/api/admin/delete-user', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token}` }, body: JSON.stringify({ userId: u.id }) });
                    setUsers(prev => prev.filter(x => x.id !== u.id));
                    toast('用户已删除', 'success');
                  }}
                  className="text-[16px] sm:text-[20px] font-medium transition-colors duration-200 hover:opacity-70"
                  style={{ color: 'var(--color-error)' }}
                >
                  删除
                </button>
              </div>
            ) : (
              <span className="text-[16px] sm:text-[20px] font-medium flex-shrink-0 mt-2 sm:mt-0" style={{ color: ROLE_COLORS[u.role] || 'var(--color-body)' }}>{ROLE_LABELS[u.role]}</span>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
