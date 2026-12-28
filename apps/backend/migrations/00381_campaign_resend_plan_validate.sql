-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- Apart from 00380: reading the rows blocks neither reads nor writes.
ALTER TABLE campaigns VALIDATE CONSTRAINT campaigns_resend_plan_check;

-- +goose Down
SELECT 1;
