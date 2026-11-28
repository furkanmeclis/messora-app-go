-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';
-- Phase 18 P2 — the platform admin panel tracks every company's Embedded
-- Signup onboarding (docs/PHASE-18.md §P2). The platform role reads them
-- across companies; retrying or abandoning one runs as the company itself
-- (the application role under its row-level security), so the platform
-- role gets no write access.
GRANT SELECT ON meta_onboardings TO messora_platform;
CREATE POLICY platform_access ON meta_onboardings FOR SELECT TO messora_platform USING (true);

-- +goose Down
DROP POLICY IF EXISTS platform_access ON meta_onboardings;
REVOKE SELECT ON meta_onboardings FROM messora_platform;
