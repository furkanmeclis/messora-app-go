-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- One visibility rule for the inbox (departments spec D26). Every listing
-- of conversations spells the same predicate as the single-conversation
-- check in Go (conversations.Viewer.Access):
--
--   @see_all OR c.assignee_id = @viewer_id
--   OR (NOT @dept_mode AND c.assignee_id IS NULL)
--   OR (@dept_mode AND c.routing_state <> 'pending' AND (
--       c.department_id = ANY (@my_departments)
--       OR (cardinality(@my_departments) = 0 AND c.assignee_id IS NULL AND c.department_id IS NULL)
--       OR conversation_granted(c.id, @viewer_id, @my_departments)))
--
-- It stays written out in the queries (not wrapped in one function) so
-- the planner folds the constant parts away: a function with a sub-select
-- is never inlined, and an opaque filter ruins the row estimates. Only the
-- read-only grant check (after a transfer, D10) is a function.
-- +goose StatementBegin
CREATE FUNCTION conversation_granted(c_id uuid, viewer uuid, my_departments uuid[]) RETURNS boolean
LANGUAGE sql STABLE AS $$
    SELECT EXISTS (SELECT 1 FROM conversation_access_grants g
        WHERE g.conversation_id = c_id AND g.revoked_at IS NULL
          AND (g.user_id = viewer OR g.department_id = ANY (my_departments)))
$$;
-- +goose StatementEnd

-- +goose Down
-- squawk-ignore ban-drop-function
DROP FUNCTION IF EXISTS conversation_granted(uuid, uuid, uuid[]);
