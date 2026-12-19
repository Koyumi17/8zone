-- ============================================================
-- 持久化限流 — rate_limits 表 + rate_limit_check RPC
-- 替代各 API route 里「内存 Map 限流」（serverless 多实例下会被绕过）
-- Supabase SQL Editor:
--   https://supabase.com/dashboard/project/eogtrhxzulronvldofon/sql/new
-- ============================================================

-- 1. 限流计数表
CREATE TABLE IF NOT EXISTS rate_limits (
  bucket TEXT NOT NULL,
  identifier TEXT NOT NULL,
  count INTEGER NOT NULL DEFAULT 0,
  reset_at TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (bucket, identifier)
);

-- 2. 仅服务端（service_role）可访问，禁止客户端读写
ALTER TABLE rate_limits ENABLE ROW LEVEL SECURITY;
-- 不创建任何策略：客户端（anon/authenticated）默认拒绝，仅 service_role 绕过 RLS 可访问

-- 3. 原子限流判断：单条 upsert，避免并发下计数丢失
CREATE OR REPLACE FUNCTION rate_limit_check(
  p_bucket TEXT,
  p_identifier TEXT,
  p_limit INTEGER,
  p_window_seconds INTEGER
) RETURNS BOOLEAN
LANGUAGE plpgsql
AS $$
DECLARE
  v_count INTEGER;
BEGIN
  INSERT INTO rate_limits (bucket, identifier, count, reset_at)
  VALUES (p_bucket, p_identifier, 1, now() + make_interval(secs => p_window_seconds))
  ON CONFLICT (bucket, identifier) DO UPDATE
    SET
      count = CASE
        WHEN rate_limits.reset_at <= now() THEN 1
        ELSE rate_limits.count + 1
      END,
      reset_at = CASE
        WHEN rate_limits.reset_at <= now()
        THEN now() + make_interval(secs => p_window_seconds)
        ELSE rate_limits.reset_at
      END
  RETURNING count INTO v_count;

  RETURN v_count <= p_limit;
END;
$$;
