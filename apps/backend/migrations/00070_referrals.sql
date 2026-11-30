-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- The referral programme (docs/BILLING.md "Referral programme").
--
-- Every workspace has one invitation code. A company that signs up with
-- it is a referral of the inviting company (the referrer): it may get an
-- advantage at once (extra trial days, a discount on its first purchase),
-- while the referrer is rewarded only after the invited company's first
-- payment and a hold period (refund risk), through the rewards service.
-- Rewards are tiers: the n-th paying referral earns the tier of n.
-- Everything is written by the referral service's platform transactions;
-- a company reads its own code, referrals and rewards.

CREATE TABLE referral_codes (
    tenant_id       uuid PRIMARY KEY DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    code            text NOT NULL UNIQUE CHECK (code ~ '^[A-Z0-9]{6,16}$'),
    -- A platform admin may switch a company's code off (abuse).
    active          boolean NOT NULL DEFAULT true,
    disabled_reason text NOT NULL DEFAULT '' CHECK (length(disabled_reason) <= 500),
    created_at      timestamptz NOT NULL DEFAULT now(),
    updated_at      timestamptz NOT NULL DEFAULT now()
);

-- tenant_id is the referrer (its panel lists them); referee_tenant_id the
-- invited company, invited once.
CREATE TABLE referrals (
    id                 uuid PRIMARY KEY DEFAULT uuidv7(),
    tenant_id          uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    referee_tenant_id  uuid NOT NULL UNIQUE REFERENCES tenants (id) ON DELETE CASCADE,
    code               text NOT NULL,
    -- signed_up → on_hold (first payment) → qualified (hold over, counts
    -- towards the tiers), or review (an admin decides), rejected (a rule
    -- or an admin), cancelled (refunded or closed during the hold),
    -- revoked (an admin, after it qualified).
    status             text NOT NULL CHECK (status IN ('signed_up', 'on_hold', 'review', 'qualified', 'rejected', 'cancelled', 'revoked')),
    -- The anti-abuse rules that matched (same_email, same_domain, same_ip,
    -- same_card, repeat_ip, velocity, monthly_cap).
    flags              text[] NOT NULL DEFAULT '{}',
    reason             text NOT NULL DEFAULT '' CHECK (length(reason) <= 500),
    signup_ip          inet,
    email_domain       text NOT NULL DEFAULT '' CHECK (length(email_domain) <= 255),
    -- The advantage the invited company got at sign-up.
    referee_trial_days bigint NOT NULL DEFAULT 0 CHECK (referee_trial_days >= 0),
    first_paid_at      timestamptz,
    first_proforma_id  uuid,
    hold_until         timestamptz,
    qualified_at       timestamptz,
    decided_at         timestamptz,
    decided_by         uuid REFERENCES users (id) ON DELETE SET NULL,
    created_at         timestamptz NOT NULL DEFAULT now(),
    updated_at         timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT referrals_not_self CHECK (referee_tenant_id <> tenant_id),
    CONSTRAINT referrals_tenant_id_key UNIQUE (tenant_id, id)
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX referrals_tenant_idx ON referrals (tenant_id, created_at DESC);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX referrals_hold_idx ON referrals (hold_until) WHERE status = 'on_hold';
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX referrals_status_idx ON referrals (status, created_at DESC);

-- A tier reward of a referrer: granted once per tier (the number of
-- paying referrals that reached it). spec is the reward as the programme
-- defined it then; granted what the rewards service gave (rewards.Granted).
-- A reward the company cannot get now (e.g. a period extension while a
-- renewal is overdue) stays pending and is tried again.
CREATE TABLE referral_rewards (
    id            uuid PRIMARY KEY DEFAULT uuidv7(),
    tenant_id     uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    tier          bigint NOT NULL CHECK (tier BETWEEN 1 AND 1000),
    referral_id   uuid,
    kind          text NOT NULL CHECK (kind IN ('ai_credits', 'message_balance', 'trial_days', 'feature', 'period_extension')),
    spec          jsonb NOT NULL CHECK (jsonb_typeof(spec) = 'object'),
    status        text NOT NULL CHECK (status IN ('pending', 'granted', 'revoked')),
    granted       jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(granted) = 'object'),
    attempts      bigint NOT NULL DEFAULT 0 CHECK (attempts >= 0),
    last_error    text NOT NULL DEFAULT '' CHECK (length(last_error) <= 500),
    granted_at    timestamptz,
    revoked_at    timestamptz,
    revoke_reason text NOT NULL DEFAULT '' CHECK (length(revoke_reason) <= 500),
    created_at    timestamptz NOT NULL DEFAULT now(),
    updated_at    timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT referral_rewards_one_per_tier UNIQUE (tenant_id, tier),
    CONSTRAINT referral_rewards_referral_fkey FOREIGN KEY (tenant_id, referral_id) REFERENCES referrals (tenant_id, id) ON DELETE CASCADE
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX referral_rewards_pending_idx ON referral_rewards (created_at) WHERE status = 'pending';
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX referral_rewards_referral_idx ON referral_rewards (tenant_id, referral_id);

-- ── Row-level security ─────────────────────────────────────────────────────
ALTER TABLE referral_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE referral_codes FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON referral_codes USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());
ALTER TABLE referrals ENABLE ROW LEVEL SECURITY;
ALTER TABLE referrals FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON referrals USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());
ALTER TABLE referral_rewards ENABLE ROW LEVEL SECURITY;
ALTER TABLE referral_rewards FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON referral_rewards USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

-- ── Privileges ─────────────────────────────────────────────────────────────
-- Written only by the referral service's platform transactions (the sign-up
-- and the billing hooks reach across two companies); a company reads its
-- own rows. The platform panel reads every company's.
REVOKE INSERT, UPDATE, DELETE ON referral_codes, referrals, referral_rewards FROM messora_app;
GRANT SELECT, INSERT, UPDATE ON referral_codes, referrals, referral_rewards TO messora_platform;
CREATE POLICY platform_access ON referral_codes TO messora_platform USING (true) WITH CHECK (true);
CREATE POLICY platform_access ON referrals TO messora_platform USING (true) WITH CHECK (true);
CREATE POLICY platform_access ON referral_rewards TO messora_platform USING (true) WITH CHECK (true);

-- +goose Down
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS referral_rewards;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS referrals;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS referral_codes;
