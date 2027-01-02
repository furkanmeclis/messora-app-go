-- +goose Up
SET LOCAL lock_timeout = '5s';

-- The icon and colour of a chat with Ora (issue #309). icon and color are the
-- member's own choice: while they are set, nothing else changes them. look is
-- what Ora suggests from the chat: {"icon","color","names"}; look_at is when it
-- was asked for, so that two requests do not ask twice.
ALTER TABLE assistant_threads
    ADD COLUMN icon    text CHECK (icon ~ '^[a-z][a-z-]{1,31}$'),
    ADD COLUMN color   text CHECK (color ~ '^#[0-9a-f]{6}$'),
    ADD COLUMN look    jsonb,
    ADD COLUMN look_at timestamptz;

-- +goose Down
SET LOCAL lock_timeout = '5s';
ALTER TABLE assistant_threads
    DROP COLUMN look_at,
    DROP COLUMN look,
    DROP COLUMN color,
    DROP COLUMN icon;
