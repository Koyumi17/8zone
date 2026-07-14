-- ============================================================
-- 下载文件标签模块
-- Supabase SQL Editor:
--   https://supabase.com/dashboard/project/eogtrhxzulronvldofon/sql/new
-- ============================================================

-- download_tags 多对多关联表
CREATE TABLE IF NOT EXISTS download_tags (
  download_id INTEGER NOT NULL REFERENCES downloads(id) ON DELETE CASCADE,
  tag_id INTEGER NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
  PRIMARY KEY (download_id, tag_id)
);

ALTER TABLE download_tags ENABLE ROW LEVEL SECURITY;

-- 任何人可查看
DROP POLICY IF EXISTS "Anyone can view download_tags" ON download_tags;
CREATE POLICY "Anyone can view download_tags" ON download_tags
  FOR SELECT USING (true);

-- 文件上传者可管理自己的标签
DROP POLICY IF EXISTS "Uploaders can insert download_tags" ON download_tags;
CREATE POLICY "Uploaders can insert download_tags" ON download_tags
  FOR INSERT WITH CHECK (
    EXISTS (
      SELECT 1 FROM downloads WHERE id = download_id AND uploaded_by = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Uploaders can delete their download_tags" ON download_tags;
CREATE POLICY "Uploaders can delete their download_tags" ON download_tags
  FOR DELETE USING (
    EXISTS (
      SELECT 1 FROM downloads WHERE id = download_id AND uploaded_by = auth.uid()
    )
  );

-- 管理员/版主可管理所有
DROP POLICY IF EXISTS "Admins can manage download_tags" ON download_tags;
CREATE POLICY "Admins can manage download_tags" ON download_tags
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM profiles WHERE id = auth.uid() AND role IN ('admin', 'moderator')
    )
  );
