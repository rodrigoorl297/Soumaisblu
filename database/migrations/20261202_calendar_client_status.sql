-- Apply once, separately authorized, after the existing Calendar migrations.
-- Existing annotations remain without a client status until the owner chooses one.
ALTER TABLE calendar_events ADD COLUMN client_status VARCHAR(40) NULL;
CREATE INDEX idx_calendar_client_status ON calendar_events (owner_id,client_status,event_date);
