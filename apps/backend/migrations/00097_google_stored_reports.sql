-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- The website's Search Console and Analytics figures, stored per day
-- (docs/GOOGLE.md "Stored figures"): the worker fetches them every night at
-- 00:00 UTC, so the admin panel's reports read the database instead of
-- waiting on Google. Kept indefinitely; Search Console itself keeps only 16
-- months. Platform tables: about the public website, never about a company;
-- only the platform role reads and writes them. All are new and empty, so
-- plain indexes are safe.

-- One row per source and property: the nightly run, a run the admin asked
-- for, the backfill's progress and the day's use of the call budget.
CREATE TABLE google_sync_state (
    source          text NOT NULL CHECK (source IN ('search_console', 'analytics')),
    property        text NOT NULL CHECK (length(property) BETWEEN 1 AND 300),
    -- Set by the admin panel, cleared when the run ends.
    requested_at    timestamptz,
    -- Set while a worker runs (a stale one is taken over).
    started_at      timestamptz,
    finished_at     timestamptz,
    -- The nightly re-fetch of the last days is due from here on.
    next_run_at     timestamptz NOT NULL DEFAULT 'epoch',
    -- The backfill (or a catch-up) goes on at the next tick.
    more            boolean NOT NULL DEFAULT false,
    last_success_at timestamptz,
    last_error      text NOT NULL DEFAULT '' CHECK (length(last_error) <= 1000),
    -- The stored days, oldest_day to newest_day without a gap.
    oldest_day      date,
    newest_day      date,
    -- How far back the backfill goes, and whether it got there.
    backfill_to     date,
    backfill_done   boolean NOT NULL DEFAULT false,
    -- Figures from this day on may still change.
    incomplete_from date,
    -- Analytics: the property's time zone, its key events and whether
    -- Google left rows out (data thresholds) in the last run.
    time_zone       text NOT NULL DEFAULT '' CHECK (length(time_zone) <= 100),
    key_events      text[] NOT NULL DEFAULT '{}',
    thresholded     boolean NOT NULL DEFAULT false,
    -- Calls to Google per day (Pacific time, as Google counts its quotas).
    calls_day       date NOT NULL DEFAULT current_date,
    calls_used      bigint NOT NULL DEFAULT 0 CHECK (calls_used >= 0),
    rows_stored     bigint NOT NULL DEFAULT 0 CHECK (rows_stored >= 0),
    PRIMARY KEY (source, property)
);

-- Search Console, search type web, one row per day and dimension set
-- (grain). Google leaves out anonymized queries, so the grains do not add up
-- to each other: each is stored as Google reports it. Columns outside the
-- grain are ''. position_sum is the average position times the impressions:
-- summed and divided by the summed impressions it gives Google's
-- impression-weighted average of any set of rows.
CREATE TABLE google_search_daily (
    site         text NOT NULL CHECK (length(site) BETWEEN 1 AND 300),
    grain        text NOT NULL CHECK (grain IN ('date', 'query', 'page', 'country', 'device', 'query_page',
                                               'query_country', 'query_device', 'page_country', 'page_device')),
    day          date NOT NULL,
    query        text NOT NULL DEFAULT '' CHECK (octet_length(query) <= 800),
    page         text NOT NULL DEFAULT '' CHECK (octet_length(page) <= 1400),
    country      text NOT NULL DEFAULT '' CHECK (length(country) <= 10),
    device       text NOT NULL DEFAULT '' CHECK (length(device) <= 20),
    clicks       bigint NOT NULL CHECK (clicks >= 0),
    impressions  bigint NOT NULL CHECK (impressions >= 0),
    position_sum double precision NOT NULL CHECK (position_sum >= 0),
    synced_at    timestamptz NOT NULL,
    PRIMARY KEY (site, grain, day, query, page, country, device)
);
-- A query's and a page's own history (the detail pages).
CREATE INDEX google_search_daily_query_idx ON google_search_daily (site, grain, query, day) WHERE query <> '';
CREATE INDEX google_search_daily_page_idx ON google_search_daily (site, grain, page, day) WHERE page <> '';

-- Analytics 4, one row per day of a fixed report (internal/modules/google
-- reports.go: totals, channel, source, campaign, landing, page, country,
-- device, event) and its dimension's value (name; '' for totals). Only the
-- report's own metrics are filled. session_seconds is the average session
-- duration times the sessions, so the average of any set of rows is exact.
CREATE TABLE google_analytics_daily (
    property         text NOT NULL CHECK (length(property) BETWEEN 1 AND 40),
    report           text NOT NULL CHECK (length(report) BETWEEN 1 AND 40),
    day              date NOT NULL,
    name             text NOT NULL DEFAULT '' CHECK (octet_length(name) <= 1500),
    users            bigint NOT NULL DEFAULT 0 CHECK (users >= 0),
    new_users        bigint NOT NULL DEFAULT 0 CHECK (new_users >= 0),
    sessions         bigint NOT NULL DEFAULT 0 CHECK (sessions >= 0),
    engaged_sessions bigint NOT NULL DEFAULT 0 CHECK (engaged_sessions >= 0),
    views            bigint NOT NULL DEFAULT 0 CHECK (views >= 0),
    event_count      bigint NOT NULL DEFAULT 0 CHECK (event_count >= 0),
    key_events       double precision NOT NULL DEFAULT 0 CHECK (key_events >= 0),
    session_seconds  double precision NOT NULL DEFAULT 0 CHECK (session_seconds >= 0),
    synced_at        timestamptz NOT NULL,
    PRIMARY KEY (property, report, day, name)
);

REVOKE ALL ON google_sync_state, google_search_daily, google_analytics_daily FROM messora_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON google_sync_state, google_search_daily, google_analytics_daily TO messora_platform;

-- +goose Down
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS google_analytics_daily;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS google_search_daily;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS google_sync_state;
