-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- Three MCP tool packs (docs/MCP.md): the Market and the support tickets in
-- every plan that has the in-panel assistant, the AI profiles in every plan
-- that has AI agents. Plans without the feature get false, so the plan
-- editor shows each pack switched off rather than missing. The platform
-- admin edits them like every feature. A version before this one reads the
-- plans' features as a map and ignores keys it does not know.
UPDATE plans SET features = features
    || jsonb_build_object('mcp_market', coalesce((features->>'ai_assistant')::boolean, false))
    || jsonb_build_object('mcp_support', coalesce((features->>'ai_assistant')::boolean, false))
    || jsonb_build_object('mcp_ai_profiles', coalesce((features->>'ai_agents')::boolean, false));

-- +goose Down
UPDATE plans SET features = features - ARRAY['mcp_market', 'mcp_support', 'mcp_ai_profiles'];
