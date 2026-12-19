-- ============================================================
-- 二级密码：每用户独立盐值
-- Supabase SQL Editor:
--   https://supabase.com/dashboard/project/eogtrhxzulronvldofon/sql/new
-- ============================================================

-- 1. 给 profiles 添加每用户盐值列
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS security_password_salt TEXT;

COMMENT ON COLUMN profiles.security_password_salt IS
  '二级密码的每用户随机盐（16字节hex）。旧用户为 NULL，验证时回退全局 SECURITY_SALT 并自动升级为每用户盐';
