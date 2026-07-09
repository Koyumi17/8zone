-- IP 黑名单
CREATE TABLE IF NOT EXISTS ip_blacklist (
  id SERIAL PRIMARY KEY,
  ip TEXT NOT NULL UNIQUE,
  reason TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE ip_blacklist ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins can manage ip blacklist" ON ip_blacklist;
CREATE POLICY "Admins can manage ip blacklist" ON ip_blacklist
  FOR ALL USING (
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin')
  );
