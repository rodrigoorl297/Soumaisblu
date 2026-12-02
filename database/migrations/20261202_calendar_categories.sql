-- Apply separately after 20261202_calendar.sql. Do not rerun the ALTER after success.
CREATE TABLE IF NOT EXISTS calendar_categories (
  id CHAR(32) NOT NULL PRIMARY KEY,
  owner_id VARCHAR(64) NOT NULL,
  name VARCHAR(120) NOT NULL,
  name_key CHAR(64) NOT NULL,
  color VARCHAR(12) NOT NULL DEFAULT 'blue',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_calendar_category_name (owner_id,name_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
ALTER TABLE calendar_events ADD COLUMN category_id VARCHAR(32) NULL;
CREATE INDEX idx_calendar_category ON calendar_events (owner_id,category_id,event_date);
