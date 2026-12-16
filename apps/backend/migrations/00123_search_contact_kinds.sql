-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- Groups, segments, tags and the company's own phone numbers are found by
-- the workspace search: their changes are queued like every other searchable
-- record (search_queue, 00045). What exists already is indexed by the
-- reconcile job (the documents' schema version went up). A worker of the
-- version before skips entities it does not know. Creating a trigger reads
-- no rows; it holds its table's lock until the commit.
CREATE TRIGGER search_ins AFTER INSERT ON contact_groups REFERENCING NEW TABLE AS new_rows FOR EACH STATEMENT
    EXECUTE FUNCTION search_queue('contact_group', 'id');
CREATE TRIGGER search_upd AFTER UPDATE ON contact_groups REFERENCING OLD TABLE AS old_rows NEW TABLE AS new_rows FOR EACH STATEMENT
    EXECUTE FUNCTION search_queue('contact_group', 'id', 'name', 'description');
CREATE TRIGGER search_del AFTER DELETE ON contact_groups REFERENCING OLD TABLE AS old_rows FOR EACH STATEMENT
    EXECUTE FUNCTION search_queue('contact_group', 'id');

-- A segment's rules are not searchable, so changing them queues nothing.
CREATE TRIGGER search_ins AFTER INSERT ON segments REFERENCING NEW TABLE AS new_rows FOR EACH STATEMENT
    EXECUTE FUNCTION search_queue('segment', 'id');
CREATE TRIGGER search_upd AFTER UPDATE ON segments REFERENCING OLD TABLE AS old_rows NEW TABLE AS new_rows FOR EACH STATEMENT
    EXECUTE FUNCTION search_queue('segment', 'id', 'name', 'description');
CREATE TRIGGER search_del AFTER DELETE ON segments REFERENCING OLD TABLE AS old_rows FOR EACH STATEMENT
    EXECUTE FUNCTION search_queue('segment', 'id');

-- search_upd on tags stays: it queues the contacts of a renamed tag (00045).
CREATE TRIGGER search_ins AFTER INSERT ON tags REFERENCING NEW TABLE AS new_rows FOR EACH STATEMENT
    EXECUTE FUNCTION search_queue('tag', 'id');
CREATE TRIGGER search_upd_self AFTER UPDATE ON tags REFERENCING OLD TABLE AS old_rows NEW TABLE AS new_rows FOR EACH STATEMENT
    EXECUTE FUNCTION search_queue('tag', 'id', 'name');
CREATE TRIGGER search_del AFTER DELETE ON tags REFERENCING OLD TABLE AS old_rows FOR EACH STATEMENT
    EXECUTE FUNCTION search_queue('tag', 'id');

-- Quality, limits and status change often and are not searchable.
CREATE TRIGGER search_ins AFTER INSERT ON phone_numbers REFERENCING NEW TABLE AS new_rows FOR EACH STATEMENT
    EXECUTE FUNCTION search_queue('phone_number', 'id');
CREATE TRIGGER search_upd AFTER UPDATE ON phone_numbers REFERENCING OLD TABLE AS old_rows NEW TABLE AS new_rows FOR EACH STATEMENT
    EXECUTE FUNCTION search_queue('phone_number', 'id', 'verified_name', 'display_phone_number');
CREATE TRIGGER search_del AFTER DELETE ON phone_numbers REFERENCING OLD TABLE AS old_rows FOR EACH STATEMENT
    EXECUTE FUNCTION search_queue('phone_number', 'id');

-- +goose Down
DROP TRIGGER IF EXISTS search_del ON phone_numbers;
DROP TRIGGER IF EXISTS search_upd ON phone_numbers;
DROP TRIGGER IF EXISTS search_ins ON phone_numbers;
DROP TRIGGER IF EXISTS search_del ON tags;
DROP TRIGGER IF EXISTS search_upd_self ON tags;
DROP TRIGGER IF EXISTS search_ins ON tags;
DROP TRIGGER IF EXISTS search_del ON segments;
DROP TRIGGER IF EXISTS search_upd ON segments;
DROP TRIGGER IF EXISTS search_ins ON segments;
DROP TRIGGER IF EXISTS search_del ON contact_groups;
DROP TRIGGER IF EXISTS search_upd ON contact_groups;
DROP TRIGGER IF EXISTS search_ins ON contact_groups;
