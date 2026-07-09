-- ============================================================
-- 安全优化：高效查找 auth.users 邮箱对应的 UUID
-- 替代 login API 中的 listUsers() 全量拉取
-- Supabase SQL Editor 执行:
--   https://supabase.com/dashboard/project/eogtrhxzulronvldofon/sql/new
-- ============================================================

CREATE OR REPLACE FUNCTION find_auth_user_by_email(target_email TEXT)
RETURNS TABLE (id UUID)
LANGUAGE sql SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT au.id
  FROM auth.users AS au
  WHERE au.email = lower(target_email)
  LIMIT 1;
$$;
