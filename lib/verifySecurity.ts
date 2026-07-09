import { createClient } from '@/lib/supabase';

/**
 * 服务端安全验证 — 通过 API route 完成密码哈希比对
 * 密钥哈希不再暴露给客户端
 */
export async function verifySecurityAction(userId: string): Promise<boolean> {
  const supabase = createClient();

  // 先检查是否设置了二级密码
  const { data, error } = await supabase
    .from('profiles')
    .select('security_password_hash')
    .eq('id', userId)
    .single();

  if (error || !data) {
    alert('无法获取安全信息');
    return false;
  }

  if (!data.security_password_hash) {
    // 未设置二级密码 — 简单确认
    return window.confirm('确定要执行此操作吗？');
  }

  const input = window.prompt('此项操作需要验证二级安全密码，请输入：');
  if (input === null) return false;

  // 通过服务端 API 验证密码
  try {
    const { data: { session } } = await supabase.auth.getSession();
    const token = session?.access_token;
    if (!token) {
      alert('登录已过期，请重新登录');
      return false;
    }

    const res = await fetch('/api/security/verify', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ password: input }),
    });
    const result = await res.json();

    if (!result.verified) {
      alert(result.error || '密码错误，操作取消');
      return false;
    }
    return true;
  } catch {
    alert('验证失败，请稍后重试');
    return false;
  }
}
