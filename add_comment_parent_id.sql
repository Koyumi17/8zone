-- 在 Supabase SQL Editor 执行以下语句：
ALTER TABLE post_comments ADD COLUMN IF NOT EXISTS parent_id INTEGER REFERENCES post_comments(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS idx_post_comments_parent_id ON post_comments(parent_id);
