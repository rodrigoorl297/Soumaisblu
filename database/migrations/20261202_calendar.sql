-- Apply separately, with an authorized database administrator. No runtime DDL.
CREATE TABLE IF NOT EXISTS calendar_events (
  id CHAR(32) NOT NULL,
  owner_id VARCHAR(64) NOT NULL,
  title VARCHAR(240) NOT NULL,
  notes TEXT NOT NULL,
  event_date DATE NOT NULL,
  event_time CHAR(5) NULL,
  color VARCHAR(12) NOT NULL DEFAULT 'blue',
  version INT UNSIGNED NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  deleted_at DATETIME NULL,
  PRIMARY KEY (id),
  KEY idx_calendar_owner_date (owner_id,event_date,deleted_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
