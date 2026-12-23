-- ============================================================
-- CityPulse  --  migration_001.sql
-- Purpose : Sync the PostgreSQL schema with the backend
--           (backend/main.py, API v3.3 / schema v3.3).
--
-- Safety  : Idempotent. Makes NO destructive change.
--           No DROP TABLE / DROP COLUMN / DELETE / TRUNCATE /
--           database reset. All existing rows are preserved.
--
-- Ensures the presence of:
--   1. users.is_active
--   2. reports.user_id            (backfills legacy reported_by)
--   3. report_images.image_type
--   4. report_status_history      (table)
--   5. notifications              (table)
--   6. notification_preferences   (table)
--   + supporting FK constraints and indexes
--
-- Assumes base tables already exist:
--   users, categories, reports, report_images, comments
--
-- Apply (recommended):
--   psql -U postgres -d citypulse -v ON_ERROR_STOP=1 -f migration_001.sql
-- ============================================================

BEGIN;

-- ------------------------------------------------------------------
-- 1) users.is_active
-- ------------------------------------------------------------------
ALTER TABLE users
    ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE;

-- ------------------------------------------------------------------
-- 2) reports.user_id  (preserve legacy reported_by data if present)
-- ------------------------------------------------------------------
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name   = 'reports'
          AND column_name  = 'user_id'
    ) THEN
        ALTER TABLE reports ADD COLUMN user_id INTEGER;
    END IF;

    -- If an older DB still uses "reported_by", copy its values across.
    -- Only NULL user_id rows are filled -> never overwrites real data.
    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name   = 'reports'
          AND column_name  = 'reported_by'
    ) THEN
        EXECUTE 'UPDATE reports SET user_id = reported_by
                 WHERE user_id IS NULL AND reported_by IS NOT NULL';
    END IF;
END $$;

-- Foreign key for reports.user_id (skipped when a FK on user_id exists)
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint con
        JOIN pg_class     rel ON rel.oid = con.conrelid
        JOIN pg_namespace ns  ON ns.oid  = rel.relnamespace
        WHERE ns.nspname = 'public'
          AND rel.relname = 'reports'
          AND con.contype = 'f'
          AND pg_get_constraintdef(con.oid) LIKE 'FOREIGN KEY (user_id)%'
    ) THEN
        ALTER TABLE reports
            ADD CONSTRAINT reports_user_id_fkey
            FOREIGN KEY (user_id) REFERENCES users(id);
    END IF;
END $$;

-- ------------------------------------------------------------------
-- 3) report_images.image_type
-- ------------------------------------------------------------------
ALTER TABLE report_images
    ADD COLUMN IF NOT EXISTS image_type VARCHAR(30) DEFAULT 'issue';

-- ------------------------------------------------------------------
-- 4) report_status_history
-- ------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS report_status_history (
    id SERIAL PRIMARY KEY,
    report_id INTEGER NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
    previous_status VARCHAR(50),
    new_status VARCHAR(50) NOT NULL,
    changed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    remarks TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- ------------------------------------------------------------------
-- 5) notifications
-- ------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS notifications (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    report_id INTEGER REFERENCES reports(id) ON DELETE CASCADE,
    title VARCHAR(150) NOT NULL,
    message TEXT NOT NULL,
    is_read BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ------------------------------------------------------------------
-- 6) notification_preferences
--    PK on user_id also satisfies the backend's
--    "ON CONFLICT (user_id)" upsert.
-- ------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS notification_preferences (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    in_app_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    status_updates_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    report_updates_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- ------------------------------------------------------------------
-- Indexes (idempotent)
-- ------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_notifications_user_id
    ON notifications(user_id);
CREATE INDEX IF NOT EXISTS idx_notifications_unread
    ON notifications(user_id, is_read);
CREATE INDEX IF NOT EXISTS idx_report_status_history_report_id
    ON report_status_history(report_id);
CREATE INDEX IF NOT EXISTS idx_report_images_report_id
    ON report_images(report_id);

COMMIT;
