'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Image from 'next/image';
import { createClient } from '@/lib/supabase';
import { useAuth } from '@/lib/AuthContext';
import { useSiteConfig } from '@/lib/useSiteConfig';

type Profile = { id: string; username: string; role: string; created_at: string; avatar_url: string | null; bio: string | null; };

export default function UserProfilePage() {
  const params = useParams(); const router = useRouter();
  const [profile, setProfile] = useState<Profile | null>(null); const [loading, setLoading] = useState(true);
  const supabase = createClient(); const userId = params.id as string;
  const { user } = useAuth();
  const { webmasterUsername, webmasterUuid } = useSiteConfig();
  const [showReport, setShowReport] = useState(false); const [reportReason, setReportReason] = useState('');
  const [reportMsg, setReportMsg] = useState('');

  const submitReport = async () => {
    if (!reportReason.trim() || !user) return;
    if (!window.confirm('确定举报此用户吗？')) return;
    await supabase.from('reports').insert({ target_type: 'user', target_id: userId, reporter_id: user.id, reason: reportReason.trim() });
    setShowReport(false); setReportReason('');
    setReportMsg('举报已提交，管理员将审核处理');
  };

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    const fp = async () => {
      try {
        const res = await fetch(`/api/users/${encodeURIComponent(userId)}`);
        if (!res.ok) throw new Error(`用户资料接口返回 ${res.status}`);
        const data = (await res.json()) as { profile?: Profile };
        if (!data.profile) throw new Error('用户资料为空');
        if (!cancelled) setProfile(data.profile);
      } catch (error) {
        console.error('用户资料加载失败:', error);
        if (!cancelled) router.push('/');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    fp();
    return () => { cancelled = true; };
  }, [userId, router]);

  const getRoleStyle = (role: string, username: string) => { const isWebmaster = username === webmasterUsername || userId === webmasterUuid; if (isWebmaster) return { color: 'var(--color-webmaster)', label: '站长' }; if (role === 'admin') return { color: 'var(--color-admin)', label: '管理员' }; return { color: 'var(--color-body)', label: '用户' }; };

  if (loading) return <p className="text-center py-8" style={{ color: 'var(--color-muted)' }}>加载中...</p>;
  if (!profile) return null;

  const roleInfo = getRoleStyle(profile.role, profile.username);

  return (
    <div className="page-shell page-shell--narrow relative">
      {/* 返回按钮 */}
      <button onClick={() => router.back()} className="font-[family-name:var(--font-heading)] text-[20px] inline-block mb-6 transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-muted)' }}>返回</button>

      {/* 举报按钮 */}
      {user && user.id !== userId && (
        <div className="absolute top-4 right-4">
          <button onClick={() => setShowReport(!showReport)} className="text-[20px] font-medium transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-muted)' }}>举报</button>
          {showReport && (
            <div className="absolute right-0 mt-2 w-64 p-4 shadow-lg border z-50 animate-dropdown" style={{ background: 'var(--color-canvas)', borderColor: 'var(--color-hairline)' }}>
              <textarea value={reportReason} onChange={(e) => setReportReason(e.target.value)}
                className="w-full px-3 py-2 text-[20px] resize-none mb-2" style={{ background: 'var(--color-surface)', border: '1px solid var(--color-hairline)', color: 'var(--color-ink)' }}
                placeholder="举报原因..." rows={3} />
              <div className="flex gap-2">
                <button onClick={submitReport} disabled={!reportReason.trim()} className="px-3 py-1 text-[20px] font-medium text-white transition-colors duration-200 disabled:opacity-50" style={{ background: 'var(--color-error)' }}>提交</button>
                <button onClick={() => { setShowReport(false); setReportReason(''); }} className="px-3 py-1 text-[20px] transition-colors duration-200" style={{ color: 'var(--color-muted)' }}>取消</button>
              </div>
            </div>
          )}
          {reportMsg && <p className="text-[20px] mt-1 text-right" style={{ color: 'var(--color-accent)' }}>{reportMsg}</p>}
        </div>
      )}

      <div className="flex flex-col items-center mb-8">
        <div className="w-32 h-32 rounded-full overflow-hidden" style={{ background: 'var(--color-hairline)' }}>
          {profile.avatar_url ? <Image src={profile.avatar_url} alt="头像" width={128} height={128} className="object-cover w-full h-full" /> : <div className="w-full h-full flex items-center justify-center text-4xl font-bold" style={{ color: 'var(--color-muted)' }}>{profile.username.charAt(0).toUpperCase()}</div>}
        </div>
      </div>
      <div className="space-y-6">
        <div className="pb-3" style={{ borderBottom: '1px solid var(--color-hairline)' }}><div className="text-sm mb-1" style={{ color: 'var(--color-muted)' }}>用户名</div><div className="text-xl font-medium" style={{ color: 'var(--color-ink)' }}>{profile.username}</div></div>
        <div className="pb-3" style={{ borderBottom: '1px solid var(--color-hairline)' }}><div className="text-sm mb-1" style={{ color: 'var(--color-muted)' }}>权限</div><div className="text-xl font-medium" style={{ color: roleInfo.color }}>{roleInfo.label}</div></div>
        <div className="pb-3" style={{ borderBottom: '1px solid var(--color-hairline)' }}><div className="text-sm mb-1" style={{ color: 'var(--color-muted)' }}>简介</div><div className="text-xl font-medium" style={{ color: 'var(--color-ink)' }}>{profile.bio || '还没有填写简介'}</div></div>
        <div className="pb-3" style={{ borderBottom: '1px solid var(--color-hairline)' }}><div className="text-sm mb-1" style={{ color: 'var(--color-muted)' }}>注册时间</div><div className="text-xl font-medium" style={{ color: 'var(--color-ink)' }}>{new Date(profile.created_at).toLocaleDateString('zh-CN', { year: 'numeric', month: 'long', day: 'numeric' })}</div></div>
      </div>
    </div>
  );
}
