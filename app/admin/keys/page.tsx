'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase';
import { ROLES } from '@/lib/constants';
import { useToast } from '@/components/ToastProvider';
import { useAuth } from '@/lib/AuthContext';
import { useConfirmModal } from '@/components/ConfirmModal';
import { useSiteConfig } from '@/lib/useSiteConfig';

type KeyRecord = {
  id: number;
  key_value: string;
  is_active: boolean;
  used_by: string | null;
  birthday: string | null;
  claimed_at: string | null;
  created_at: string;
  username?: string | null;
  last_ip?: string | null;
};

export default function AdminKeysPage() {
  const [keys, setKeys] = useState<KeyRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [generateCount, setGenerateCount] = useState(1);
  const [generating, setGenerating] = useState(false);
  const [generatedKeys, setGeneratedKeys] = useState<string[]>([]);
  const router = useRouter();
  const supabase = createClient();
  const { user, profile } = useAuth();
  const { toast } = useToast();
  const { confirm } = useConfirmModal();
  const { webmasterUsername } = useSiteConfig();
  const isWebmaster = profile?.role === ROLES.ADMIN && profile?.username === webmasterUsername;

  useEffect(() => {
    if (!user) { router.push('/auth'); return; }
    if (profile && !isWebmaster) { router.push('/'); return; }
    fetchKeys();
  }, [user, profile]);

  const fetchKeys = async () => {
    setLoading(true);
    const token = await supabase.auth.getSession().then(({ data }) => data.session?.access_token || '');
    const res = await fetch('/api/admin/keys', { headers: { Authorization: `Bearer ${token}` } });
    const json = await res.json();

    if (!res.ok) {
      console.error('获取密钥列表失败:', json.error);
      toast('获取密钥列表失败', 'error');
    } else {
      const mapped: KeyRecord[] = (json.keys || []).map((k: Record<string, unknown>) => ({
        id: k.id as number,
        key_value: k.key_value as string,
        is_active: k.is_active as boolean,
        used_by: k.used_by as string | null,
        birthday: k.birthday as string | null,
        claimed_at: k.claimed_at as string | null,
        created_at: k.created_at as string,
        username: (k.profiles as { username?: string; last_ip?: string } | null)?.username ?? null,
        last_ip: (k.profiles as { username?: string; last_ip?: string } | null)?.last_ip ?? null,
      }));
      setKeys(mapped);
    }
    setLoading(false);
  };

  const getNextKeyNumber = (): string => {
    const nums = keys
      .map(k => parseInt(k.key_value.split('-')[0], 10))
      .filter(n => !isNaN(n))
      .sort((a, b) => a - b);
    // 找第一个空缺编号
    let next = 1;
    for (const n of nums) {
      if (n === next) next++;
      else if (n > next) break;
    }
    return String(next).padStart(3, '0');
  };

  const getToken = async () => { const { data } = await supabase.auth.getSession(); return data.session?.access_token || ''; };

  const handleGenerate = async () => {
    if (generateCount < 1 || generateCount > 50) {
      toast('数量需要在 1-50 之间', 'warning');
      return;
    }

    setGenerating(true);
    const token = await getToken();
    const res = await fetch('/api/admin/keys', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ count: generateCount }),
    });
    const data = await res.json();

    if (!res.ok) {
      toast(`生成失败: ${data.error}`, 'error');
    } else {
      setGeneratedKeys(data.keys);
      toast(`已生成 ${data.count} 个密钥`, 'success');
      fetchKeys();
    }
    setGenerating(false);
  };

  const handleToggleActive = async (keyRecord: KeyRecord) => {
    const newStatus = !keyRecord.is_active;
    const token = await getToken();
    const res = await fetch('/api/admin/keys', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ id: keyRecord.id, is_active: newStatus }),
    });
    const data = await res.json();

    if (!res.ok) {
      toast(`操作失败: ${data.error}`, 'error');
    } else {
      setKeys((prev) =>
        prev.map((k) => (k.id === keyRecord.id ? { ...k, is_active: newStatus } : k))
      );
    }
  };

  const handleSetBirthday = async (keyRecord: KeyRecord) => {
    const birthday = prompt(`请输入密钥 ${keyRecord.key_value} 对应的生日（如 20110101）：`);
    if (!birthday) return;
    if (!/^\d{8}$/.test(birthday)) {
      toast('生日格式不正确，应为8位数字', 'warning');
      return;
    }
    const token = await getToken();
    const res = await fetch('/api/admin/keys', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ id: keyRecord.id, birthday }),
    });
    const data = await res.json();

    if (!res.ok) {
      toast(`设置失败: ${data.error}`, 'error');
    } else {
      setKeys((prev) =>
        prev.map((k) => (k.id === keyRecord.id ? { ...k, birthday } : k))
      );
      toast('生日已设置', 'success');
    }
  };

  const handleDelete = async (keyRecord: KeyRecord) => {
    const ok = await confirm(`确定删除密钥 ${keyRecord.key_value} 吗？`, '删除密钥');
    if (!ok) return;

    const token = await getToken();
    const res = await fetch('/api/admin/keys', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ id: keyRecord.id }),
    });
    const data = await res.json();

    if (!res.ok) {
      toast(`删除失败: ${data.error}`, 'error');
    } else {
      setKeys((prev) => prev.filter((k) => k.id !== keyRecord.id));
      toast('密钥已删除', 'success');
    }
  };

  const handleUnbind = async (keyRecord: KeyRecord) => {
    if (!keyRecord.used_by) return;
    const ok = await confirm(`确定解绑 ${keyRecord.username || '用户'} 的密钥 ${keyRecord.key_value} 吗？`, '解绑密钥');
    if (!ok) return;

    const token = await getToken();
    const res = await fetch('/api/auth/unbind-key', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ key: keyRecord.key_value }),
    });
    const data = await res.json();

    if (!res.ok) {
      toast(`解绑失败: ${data.error}`, 'error');
    } else {
      setKeys((prev) => prev.map((k) => k.id === keyRecord.id ? { ...k, used_by: null, username: null, last_ip: null, claimed_at: null } : k));
      toast('密钥已解绑', 'success');
    }
  };

  const handleCopyAll = () => {
    const text = generatedKeys.join('\n');
    navigator.clipboard.writeText(text).then(() => {
      toast('已复制到剪贴板', 'success');
    });
  };

  if (!user || !isWebmaster) return null;

  const badgeClass = (color: string, bg: string) => ({ background: bg, color });

  return (
    <div className="page-shell">
      <button onClick={() => router.back()} className="font-[family-name:var(--font-heading)] text-[20px] inline-block mb-8 transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-muted)' }}>
        返回
      </button>
      <h1 className="font-[family-name:var(--font-heading)] text-[28px] sm:text-[36px] md:text-[48px] font-normal tracking-[-0.02em] leading-[1.1] mb-10" style={{ color: 'var(--color-ink)' }}>
        密钥管理
      </h1>

      {/* 生成密钥 */}
      <div className="rounded-xl p-6 mb-8" style={{ background: 'var(--color-canvas)', border: '1px solid var(--color-hairline)' }}>
        <h2 className="font-[family-name:var(--font-heading)] text-[24px] font-normal tracking-[-0.01em] mb-4" style={{ color: 'var(--color-ink)' }}>生成新密钥</h2>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 mb-4">
          <label className="font-[family-name:var(--font-body)] text-[20px] font-medium" style={{ color: 'var(--color-body)' }}>数量:</label>
          <input
            type="number"
            min={1}
            max={50}
            value={generateCount}
            onChange={(e) => setGenerateCount(parseInt(e.target.value) || 1)}
            className="w-24 px-3 py-2 text-[20px] text-center transition-all duration-200"
            style={{ background: 'var(--color-surface)', border: '1px solid var(--color-hairline)', color: 'var(--color-ink)' }}
          />
          <span className="text-[20px]" style={{ color: 'var(--color-muted)' }}>
            下一个编号: <span className="font-mono font-medium" style={{ color: 'var(--color-ink)' }}>{getNextKeyNumber()}</span>
          </span>
        </div>
        <button
          onClick={handleGenerate}
          disabled={generating}
          className="inline-flex items-center justify-center h-10 px-6 rounded-lg text-[20px] font-medium text-white transition-colors duration-200 disabled:opacity-50"
          style={{ background: 'var(--color-accent)' }}
        >
          {generating ? '生成中...' : '生成'}
        </button>

        {generatedKeys.length > 0 && (
          <div className="mt-4 p-4 rounded-lg" style={{ background: 'var(--color-surface)', border: '1px solid var(--color-hairline)' }}>
            <div className="flex items-center justify-between mb-2">
              <h3 className="font-[family-name:var(--font-heading)] text-[20px] font-medium" style={{ color: 'var(--color-ink)' }}>
                已生成 {generatedKeys.length} 个密钥:
              </h3>
              <button onClick={handleCopyAll} className="text-[20px] font-medium transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-accent)' }}>
                一键复制
              </button>
            </div>
            <div className="space-y-1 font-mono text-[20px]">
              {generatedKeys.map((k) => (
                <div key={k} className="px-2 py-1 rounded" style={{ background: 'var(--color-canvas)', color: 'var(--color-accent)' }}>
                  {k}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* 密钥列表 */}
      <div className="rounded-xl p-6" style={{ background: 'var(--color-canvas)', border: '1px solid var(--color-hairline)' }}>
        <h2 className="font-[family-name:var(--font-heading)] text-[24px] font-normal tracking-[-0.01em] mb-4" style={{ color: 'var(--color-ink)' }}>已有密钥 ({keys.length})</h2>

        {loading ? (
          <p className="text-center py-8 text-[20px]" style={{ color: 'var(--color-muted)' }}>加载中...</p>
        ) : keys.length === 0 ? (
          <p className="text-center py-8 text-[20px]" style={{ color: 'var(--color-muted)' }}>暂无密钥，请先生成</p>
        ) : (
          <>
          {/* 桌面端：表格 */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr style={{ borderBottom: '1px solid var(--color-hairline)' }}>
                  <th className="pb-3 pr-2 font-[family-name:var(--font-body)] text-[20px] font-medium" style={{ color: 'var(--color-muted)' }}>密钥</th>
                  <th className="pb-3 pr-2 font-[family-name:var(--font-body)] text-[20px] font-medium" style={{ color: 'var(--color-muted)' }}>状态</th>
                  <th className="pb-3 pr-2 font-[family-name:var(--font-body)] text-[20px] font-medium" style={{ color: 'var(--color-muted)' }}>使用者</th>
                  <th className="pb-3 pr-2 font-[family-name:var(--font-body)] text-[20px] font-medium" style={{ color: 'var(--color-muted)' }}>IP</th>
                  <th className="pb-3 pr-2 font-[family-name:var(--font-body)] text-[20px] font-medium" style={{ color: 'var(--color-muted)' }}>生日</th>
                  <th className="pb-3 pr-2 font-[family-name:var(--font-body)] text-[20px] font-medium" style={{ color: 'var(--color-muted)' }}>创建</th>
                  <th className="pb-3 font-[family-name:var(--font-body)] text-[20px] font-medium" style={{ color: 'var(--color-muted)' }}>操作</th>
                </tr>
              </thead>
              <tbody>
                {keys.map((k) => (
                  <tr key={k.id} style={{ borderBottom: '1px solid var(--color-hairline)' }}>
                    <td className="py-2 pr-2 font-mono text-[20px] font-medium" style={{ color: 'var(--color-ink)' }}>{k.key_value}</td>
                    <td className="py-2 pr-2">
                      {k.used_by ? (
                        <span className="inline-block px-2 py-0.5 rounded-full text-[20px] font-medium" style={{ background: 'var(--color-success-bg)', color: 'var(--color-success-text)' }}>已绑定</span>
                      ) : k.is_active ? (
                        <span className="inline-block px-2 py-0.5 rounded-full text-[20px] font-medium" style={{ background: 'var(--color-surface)', color: 'var(--color-admin)' }}>未使用</span>
                      ) : (
                        <span className="inline-block px-2 py-0.5 rounded-full text-[20px] font-medium" style={{ background: 'var(--color-error-bg)', color: 'var(--color-error-text)' }}>已禁用</span>
                      )}
                    </td>
                    <td className="py-2 pr-2 text-[20px]" style={{ color: 'var(--color-body)' }}>{k.username || '-'}</td>
                    <td className="py-2 pr-2 font-mono text-[20px]" style={{ color: 'var(--color-muted)' }}>{k.last_ip || '-'}</td>
                    <td className="py-2 pr-2 font-mono text-[20px]" style={{ color: 'var(--color-muted)' }}>{k.birthday || '-'}</td>
                    <td className="py-2 pr-2 text-[20px]" style={{ color: 'var(--color-muted)' }}>{new Date(k.created_at).toLocaleDateString('zh-CN')}</td>
                    <td className="py-2">
                      <div className="flex gap-1">
                        {k.used_by ? (
                          <button onClick={() => handleUnbind(k)} className="inline-flex items-center justify-center h-8 px-3 rounded-lg text-[20px] font-medium transition-colors duration-200" style={{ background: 'var(--color-warning-bg)', color: 'var(--color-warning-text)' }}>解绑</button>
                        ) : (
                          <>
                            <button onClick={() => handleSetBirthday(k)} className="inline-flex items-center justify-center h-8 px-3 rounded-lg text-[20px] font-medium transition-colors duration-200" style={{ background: 'var(--color-accent-purple-bg)', color: 'var(--color-accent-purple-text)' }}>生日</button>
                            <button onClick={() => handleToggleActive(k)} className="inline-flex items-center justify-center h-8 px-3 rounded-lg text-[20px] font-medium transition-colors duration-200" style={k.is_active ? { background: 'var(--color-warning-bg)', color: 'var(--color-warning-text)' } : { background: 'var(--color-success-bg)', color: 'var(--color-success-text)' }}>
                              {k.is_active ? '禁用' : '启用'}
                            </button>
                          </>
                        )}
                        <button onClick={() => handleDelete(k)} className="inline-flex items-center justify-center h-8 px-3 rounded-lg text-[20px] font-medium transition-colors duration-200" style={{ background: 'var(--color-error-bg)', color: 'var(--color-error-text)' }}>删除</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* 移动端：卡片 */}
          <div className="md:hidden space-y-2">
            {keys.map((k) => (
              <div key={k.id} className="rounded-lg p-3" style={{ background: 'var(--color-surface)', border: '1px solid var(--color-hairline)' }}>
                <div className="flex items-center justify-between mb-2">
                  <span className="font-mono text-[20px] font-medium" style={{ color: 'var(--color-ink)' }}>{k.key_value}</span>
                  {k.used_by ? (
                    <span className="inline-block px-2 py-0.5 rounded-full text-[20px] font-medium" style={{ background: 'var(--color-success-bg)', color: 'var(--color-success-text)' }}>已绑定</span>
                  ) : k.is_active ? (
                    <span className="inline-block px-2 py-0.5 rounded-full text-[20px] font-medium" style={{ background: 'var(--color-surface)', color: 'var(--color-admin)' }}>未使用</span>
                  ) : (
                    <span className="inline-block px-2 py-0.5 rounded-full text-[20px] font-medium" style={{ background: 'var(--color-error-bg)', color: 'var(--color-error-text)' }}>已禁用</span>
                  )}
                </div>
                <div className="text-[20px] space-y-0.5" style={{ color: 'var(--color-muted)' }}>
                  {k.username && <div>使用者: <span style={{ color: 'var(--color-body)' }}>{k.username}</span></div>}
                  {k.last_ip && <div>IP: <span style={{ color: 'var(--color-body)' }}>{k.last_ip}</span></div>}
                  {k.birthday && <div>生日: <span style={{ color: 'var(--color-body)' }}>{k.birthday}</span></div>}
                  <div>创建: {new Date(k.created_at).toLocaleDateString('zh-CN')}</div>
                </div>
                <div className="flex flex-wrap gap-1 mt-2">
                  {k.used_by ? (
                    <button onClick={() => handleUnbind(k)} className="inline-flex items-center justify-center h-8 px-2.5 rounded text-[16px] sm:text-[20px] font-medium transition-colors duration-200" style={{ background: 'var(--color-warning-bg)', color: 'var(--color-warning-text)' }}>解绑</button>
                  ) : (
                    <>
                      <button onClick={() => handleSetBirthday(k)} className="inline-flex items-center justify-center h-8 px-2.5 rounded text-[16px] sm:text-[20px] font-medium transition-colors duration-200" style={{ background: 'var(--color-accent-purple-bg)', color: 'var(--color-accent-purple-text)' }}>设生日</button>
                      <button onClick={() => handleToggleActive(k)} className="inline-flex items-center justify-center h-8 px-2.5 rounded text-[16px] sm:text-[20px] font-medium transition-colors duration-200" style={k.is_active ? { background: 'var(--color-warning-bg)', color: 'var(--color-warning-text)' } : { background: 'var(--color-success-bg)', color: 'var(--color-success-text)' }}>
                        {k.is_active ? '禁用' : '启用'}
                      </button>
                    </>
                  )}
                  <button onClick={() => handleDelete(k)} className="inline-flex items-center justify-center h-8 px-2.5 rounded text-[16px] sm:text-[20px] font-medium transition-colors duration-200" style={{ background: 'var(--color-error-bg)', color: 'var(--color-error-text)' }}>删除</button>
                </div>
              </div>
            ))}
          </div>
          </>
        )}
      </div>

    </div>
  );
}
