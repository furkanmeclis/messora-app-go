-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- Departments mode: when the reply cap let a pending conversation's held
-- messages go on before routing finished (later messages are not held).
ALTER TABLE conversations ADD COLUMN routing_resumed_at timestamptz;

-- +goose Down
SET LOCAL lock_timeout = '5s';
-- squawk-ignore ban-drop-column
ALTER TABLE conversations DROP COLUMN routing_resumed_at;
