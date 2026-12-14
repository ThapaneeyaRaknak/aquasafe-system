-- AquaSafe step 1: security upgrade (รันซ้ำได้ ไม่ทำให้ข้อมูลเดิมเสีย)
-- แนะนำให้สำรองฐานข้อมูลก่อนรัน
BEGIN;

-- ระดับสิทธิ์: hq = ศูนย์ใหญ่, area_lead = หัวหน้าพื้นที่, field = ภาคสนามที่อนุมัติแล้ว, pending = รออนุมัติ
-- บัญชีเดิมทั้งหมดได้ 'field' จึงยังใช้งานต่อได้ทันที
ALTER TABLE field_credentials
  ADD COLUMN IF NOT EXISTS access_level    TEXT NOT NULL DEFAULT 'field',
  ADD COLUMN IF NOT EXISTS failed_attempts INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS locked_until    TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS disabled_at     TIMESTAMPTZ;

ALTER TABLE field_credentials DROP CONSTRAINT IF EXISTS field_credentials_access_level_check;
ALTER TABLE field_credentials
  ADD CONSTRAINT field_credentials_access_level_check
  CHECK (access_level IN ('hq', 'area_lead', 'field', 'pending'));

-- รหัสติดตามเคสของประชาชน (เก็บเฉพาะค่าแฮช)
ALTER TABLE sos_cases ADD COLUMN IF NOT EXISTS track_token_hash TEXT;

CREATE TABLE IF NOT EXISTS audit_logs (
  audit_id     BIGSERIAL PRIMARY KEY,
  at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  actor_phone  TEXT,
  actor_level  TEXT,
  action       TEXT NOT NULL,
  target       TEXT,
  ip           TEXT,
  detail       JSONB
);
CREATE INDEX IF NOT EXISTS idx_audit_logs_at    ON audit_logs (at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_actor ON audit_logs (actor_phone, at DESC);

COMMIT;
