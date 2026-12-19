import { getSupabaseAdmin } from './supabase-admin';

const supabaseAdmin = getSupabaseAdmin();

/**
 * 持久化限流 — 基于 rate_limits 表 + rate_limit_check RPC（原子 upsert）。
 * 相比内存 Map，在 serverless 多实例下也能正确计数。
 *
 * 迁移未执行（表/函数不存在）或查询失败时降级为放行，避免阻断正常使用；
 * 此时应尽快在 Supabase 执行 add_rate_limits.sql。
 */
export async function checkRateLimit(
  bucket: string,
  identifier: string,
  limit: number,
  windowSeconds: number,
): Promise<boolean> {
  try {
    const { data, error } = await supabaseAdmin.rpc('rate_limit_check', {
      p_bucket: bucket,
      p_identifier: identifier,
      p_limit: limit,
      p_window_seconds: windowSeconds,
    });
    if (error) {
      console.error('rate_limit_check 失败:', error.message);
      return true;
    }
    return data === true;
  } catch {
    return true;
  }
}
