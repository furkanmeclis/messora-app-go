-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- Google index status of the website's pages (docs/GOOGLE.md): the stored
-- results of Search Console's URL Inspection API, which allows about 2,000
-- requests a day, so a page view never calls it. Platform tables: about the
-- public website, never about a company; only the platform role reads and
-- writes them. Both are new and empty, so plain indexes are safe.

-- One row per Search Console property: the refresh the admin asked for, the
-- running one and today's use of the quota.
CREATE TABLE google_index_state (
    site         text PRIMARY KEY CHECK (length(site) BETWEEN 1 AND 300),
    -- Set by the admin panel, cleared when the refresh ends.
    requested_at timestamptz,
    -- Set while a worker refreshes (a stale one is taken over).
    started_at   timestamptz,
    finished_at  timestamptz,
    next_run_at  timestamptz NOT NULL DEFAULT 'epoch',
    last_error   text NOT NULL DEFAULT '' CHECK (length(last_error) <= 1000),
    -- Google counts the quota per day in Pacific time.
    quota_day    date NOT NULL DEFAULT current_date,
    quota_used   bigint NOT NULL DEFAULT 0 CHECK (quota_used >= 0)
);

-- One row per page of the sitemaps.
CREATE TABLE google_url_inspections (
    site             text NOT NULL REFERENCES google_index_state (site) ON DELETE CASCADE,
    url              text NOT NULL CHECK (length(url) BETWEEN 1 AND 2000),
    -- The last time a sitemap listed the page.
    seen_at          timestamptz NOT NULL DEFAULT now(),
    -- The last attempt (also a failed one) and the last result.
    tried_at         timestamptz,
    inspected_at     timestamptz,
    error            text NOT NULL DEFAULT '' CHECK (length(error) <= 1000),
    verdict          text NOT NULL DEFAULT '' CHECK (length(verdict) <= 100),
    coverage         text NOT NULL DEFAULT '' CHECK (length(coverage) <= 300),
    robots           text NOT NULL DEFAULT '' CHECK (length(robots) <= 100),
    indexing         text NOT NULL DEFAULT '' CHECK (length(indexing) <= 100),
    fetch_state      text NOT NULL DEFAULT '' CHECK (length(fetch_state) <= 100),
    google_canonical text NOT NULL DEFAULT '' CHECK (length(google_canonical) <= 2000),
    user_canonical   text NOT NULL DEFAULT '' CHECK (length(user_canonical) <= 2000),
    link             text NOT NULL DEFAULT '' CHECK (length(link) <= 3000),
    last_crawled_at  timestamptz,
    PRIMARY KEY (site, url)
);

REVOKE ALL ON google_index_state, google_url_inspections FROM messora_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON google_index_state, google_url_inspections TO messora_platform;

-- +goose Down
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS google_url_inspections;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS google_index_state;
