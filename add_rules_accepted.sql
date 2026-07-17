-- ============================================================
-- 规则同意追踪 (Rules Accepted)
-- 新用户注册后必须阅读新手教程并同意规则方可进入站点
-- Supabase SQL Editor:
--   https://supabase.com/dashboard/project/eogtrhxzulronvldofon/sql/new
-- ============================================================

-- 1. 给 profiles 添加 rules_accepted 列
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS rules_accepted BOOLEAN DEFAULT false;

-- 2. 已有用户视为已同意（grandfather clause）
UPDATE profiles SET rules_accepted = true WHERE rules_accepted IS false AND created_at IS NOT NULL;

COMMENT ON COLUMN profiles.rules_accepted IS '用户是否已阅读并同意站点规则。新用户为false，必须通过/auth勾选同意后方可进入';
