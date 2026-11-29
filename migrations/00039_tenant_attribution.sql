-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';
-- Phase 18 P13 — sign-up attribution (docs/PHASE-18.md §5).
--
-- How a self sign-up reached Messora: the first and the last marketing
-- touch the website (messora.tech, cookie msr_attr) or the sign-up page
-- saw — campaign parameters, ad click IDs (only with marketing consent),
-- landing path, referring host — and when the workspace was opened and its
-- owner's e-mail confirmed. One row per workspace, written by the sign-up
-- (platform role) and read only by the platform admin panel: a company
-- never sees its own row (no privilege for messora_app, so no policy).
CREATE TABLE tenant_attribution (
    tenant_id        uuid PRIMARY KEY REFERENCES tenants (id) ON DELETE CASCADE,
    ft_source        text CHECK (length(ft_source) <= 100),
    ft_medium        text CHECK (length(ft_medium) <= 100),
    ft_campaign      text CHECK (length(ft_campaign) <= 100),
    ft_term          text CHECK (length(ft_term) <= 100),
    ft_content       text CHECK (length(ft_content) <= 100),
    ft_gclid         text CHECK (length(ft_gclid) <= 200),
    ft_gbraid        text CHECK (length(ft_gbraid) <= 200),
    ft_wbraid        text CHECK (length(ft_wbraid) <= 200),
    ft_fbclid        text CHECK (length(ft_fbclid) <= 200),
    ft_landing_page  text CHECK (length(ft_landing_page) <= 200),
    ft_referrer      text CHECK (length(ft_referrer) <= 100),
    ft_at            timestamptz,
    lt_source        text CHECK (length(lt_source) <= 100),
    lt_medium        text CHECK (length(lt_medium) <= 100),
    lt_campaign      text CHECK (length(lt_campaign) <= 100),
    lt_term          text CHECK (length(lt_term) <= 100),
    lt_content       text CHECK (length(lt_content) <= 100),
    lt_gclid         text CHECK (length(lt_gclid) <= 200),
    lt_gbraid        text CHECK (length(lt_gbraid) <= 200),
    lt_wbraid        text CHECK (length(lt_wbraid) <= 200),
    lt_fbclid        text CHECK (length(lt_fbclid) <= 200),
    lt_landing_page  text CHECK (length(lt_landing_page) <= 200),
    lt_referrer      text CHECK (length(lt_referrer) <= 100),
    lt_at            timestamptz,
    signup_at        timestamptz NOT NULL DEFAULT now(),
    verified_at      timestamptz
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX tenant_attribution_signup_idx ON tenant_attribution (signup_at DESC);

REVOKE ALL ON tenant_attribution FROM messora_app;
GRANT SELECT, INSERT, UPDATE ON tenant_attribution TO messora_platform;

-- +goose Down
-- Down migrations intentionally drop what Up created.
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS tenant_attribution;
