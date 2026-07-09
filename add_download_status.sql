-- ============================================================
-- 文件审核流程：downloads 表加 status 列
-- Supabase SQL Editor 执行:
--   https://supabase.com/dashboard/project/eogtrhxzulronvldofon/sql/new
-- ============================================================

-- 1. 加 status 列，默认 pending
ALTER TABLE downloads ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'pending';

-- 2. 已有文件设为 approved（不影响现有数据）
UPDATE downloads SET status = 'approved' WHERE status IS NULL OR status = 'pending';

-- 3. 加约束：仅允许 pending / approved / rejected
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'downloads_status_check'
  ) THEN
    ALTER TABLE downloads ADD CONSTRAINT downloads_status_check CHECK (status IN ('pending', 'approved', 'rejected'));
  END IF;
END $$;
