-- 地牢公示 — 封禁/受处罚人员展示
CREATE TABLE IF NOT EXISTS dungeon_punishments (
  id SERIAL PRIMARY KEY,
  username TEXT NOT NULL,
  student_id TEXT,
  reason TEXT NOT NULL,
  punishment_type TEXT NOT NULL CHECK (punishment_type IN ('permanent_ban', 'timed_ban', 'mute')),
  punishment_duration TEXT,
  punishment_result TEXT NOT NULL,
  admin_admonition TEXT,
  issued_by TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE dungeon_punishments ENABLE ROW LEVEL SECURITY;

-- 所有人可查看
DROP POLICY IF EXISTS "Anyone can view dungeon punishments" ON dungeon_punishments;
CREATE POLICY "Anyone can view dungeon punishments" ON dungeon_punishments
  FOR SELECT USING (true);

-- 仅管理员可增删改
DROP POLICY IF EXISTS "Admins can manage dungeon punishments" ON dungeon_punishments;
CREATE POLICY "Admins can manage dungeon punishments" ON dungeon_punishments
  FOR ALL USING (
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin')
  );
