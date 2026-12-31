-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- The review of an answer is AI usage of its own purpose. The purpose is
-- added to the list as it is, whatever other migrations put there. The
-- stored rows are checked in 00502, without this transaction's table lock.
-- +goose StatementBegin
DO $$
DECLARE def text;
BEGIN
    SELECT pg_get_constraintdef(oid) INTO STRICT def FROM pg_constraint
    WHERE conname = 'ai_usage_purpose_check' AND conrelid = 'ai_usage'::regclass;
    IF position('''answer_review''' IN def) = 0 THEN
        def := replace(replace(def, ' NOT VALID', ''), '''auto_reply''::text', '''auto_reply''::text, ''answer_review''::text');
        IF position('''answer_review''' IN def) = 0 THEN
            RAISE EXCEPTION 'ai_usage_purpose_check has another shape: %', def;
        END IF;
        ALTER TABLE ai_usage DROP CONSTRAINT ai_usage_purpose_check;
        EXECUTE 'ALTER TABLE ai_usage ADD CONSTRAINT ai_usage_purpose_check ' || def || ' NOT VALID';
    END IF;
END $$;
-- +goose StatementEnd

-- +goose Down
SET LOCAL lock_timeout = '5s';
DELETE FROM ai_usage WHERE purpose = 'answer_review';
-- +goose StatementBegin
DO $$
DECLARE def text;
BEGIN
    SELECT pg_get_constraintdef(oid) INTO STRICT def FROM pg_constraint
    WHERE conname = 'ai_usage_purpose_check' AND conrelid = 'ai_usage'::regclass;
    ALTER TABLE ai_usage DROP CONSTRAINT ai_usage_purpose_check;
    EXECUTE 'ALTER TABLE ai_usage ADD CONSTRAINT ai_usage_purpose_check '
        || replace(replace(def, ' NOT VALID', ''), ', ''answer_review''::text', '') || ' NOT VALID';
END $$;
-- +goose StatementEnd
