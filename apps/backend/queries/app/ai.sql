-- name: ListAIPrices :many
SELECT id, provider_kind, model_pattern, currency, input::text AS input, coalesce(cached_input::text, '')::text AS cached_input, coalesce(cache_write_5m::text, '')::text AS cache_write_5m, coalesce(cache_write_1h::text, '')::text AS cache_write_1h, output::text AS output, rules, effective_from, effective_to, source, source_url, notes, confirmed_by, confirmed_at, created_at, updated_at FROM ai_model_prices ORDER BY provider_kind, model_pattern, effective_from DESC;

-- name: ListAIPricesForKind :many
SELECT id, provider_kind, model_pattern, currency, input::text AS input, coalesce(cached_input::text, '')::text AS cached_input, coalesce(cache_write_5m::text, '')::text AS cache_write_5m, coalesce(cache_write_1h::text, '')::text AS cache_write_1h, output::text AS output, rules, effective_from, effective_to, source, source_url, notes, confirmed_by, confirmed_at, created_at, updated_at FROM ai_model_prices WHERE provider_kind = @provider_kind;

-- name: GetAIPrice :one
SELECT id, provider_kind, model_pattern, currency, input::text AS input, coalesce(cached_input::text, '')::text AS cached_input, coalesce(cache_write_5m::text, '')::text AS cache_write_5m, coalesce(cache_write_1h::text, '')::text AS cache_write_1h, output::text AS output, rules, effective_from, effective_to, source, source_url, notes, confirmed_by, confirmed_at, created_at, updated_at FROM ai_model_prices WHERE id = @id;

-- name: UpsertAIPrice :one
INSERT INTO ai_model_prices (provider_kind, model_pattern, currency, input, cached_input, cache_write_5m, cache_write_1h, output,
                             rules, effective_from, effective_to, source, source_url, notes)
VALUES (@provider_kind, @model_pattern, @currency, (@input::text)::numeric(12, 6), (sqlc.narg(cached_input)::text)::numeric(12, 6), (sqlc.narg(cache_write_5m)::text)::numeric(12, 6), (sqlc.narg(cache_write_1h)::text)::numeric(12, 6),
        (@output::text)::numeric(12, 6), @rules, @effective_from, sqlc.narg(effective_to), @source, @source_url, @notes)
ON CONFLICT (provider_kind, model_pattern, effective_from) DO UPDATE SET
    currency = excluded.currency, input = excluded.input, cached_input = excluded.cached_input,
    cache_write_5m = excluded.cache_write_5m, cache_write_1h = excluded.cache_write_1h, output = excluded.output,
    rules = excluded.rules, effective_to = excluded.effective_to, source = excluded.source, source_url = excluded.source_url,
    notes = excluded.notes,
    -- Changed figures need a fresh confirmation.
    confirmed_by = NULL, confirmed_at = NULL, updated_at = now()
RETURNING id, provider_kind, model_pattern, currency, input::text AS input, coalesce(cached_input::text, '')::text AS cached_input, coalesce(cache_write_5m::text, '')::text AS cache_write_5m, coalesce(cache_write_1h::text, '')::text AS cache_write_1h, output::text AS output, rules, effective_from, effective_to, source, source_url, notes, confirmed_by, confirmed_at, created_at, updated_at;

-- name: InsertAIPriceIfAbsent :execrows
INSERT INTO ai_model_prices (provider_kind, model_pattern, currency, input, cached_input, cache_write_5m, cache_write_1h, output,
                             rules, effective_from, effective_to, source, source_url, notes)
VALUES (@provider_kind, @model_pattern, @currency, (@input::text)::numeric(12, 6), (sqlc.narg(cached_input)::text)::numeric(12, 6), (sqlc.narg(cache_write_5m)::text)::numeric(12, 6), (sqlc.narg(cache_write_1h)::text)::numeric(12, 6),
        (@output::text)::numeric(12, 6), @rules, @effective_from, sqlc.narg(effective_to), @source, @source_url, @notes)
ON CONFLICT (provider_kind, model_pattern, effective_from) DO NOTHING;

-- name: InsertAIPrice :one
INSERT INTO ai_model_prices (provider_kind, model_pattern, currency, input, cached_input, cache_write_5m, cache_write_1h, output,
                             rules, effective_from, effective_to, source, source_url, notes)
VALUES (@provider_kind, @model_pattern, @currency, (@input::text)::numeric(12, 6), (sqlc.narg(cached_input)::text)::numeric(12, 6), (sqlc.narg(cache_write_5m)::text)::numeric(12, 6), (sqlc.narg(cache_write_1h)::text)::numeric(12, 6),
        (@output::text)::numeric(12, 6), @rules, @effective_from, sqlc.narg(effective_to), @source, @source_url, @notes)
RETURNING id, provider_kind, model_pattern, currency, input::text AS input, coalesce(cached_input::text, '')::text AS cached_input, coalesce(cache_write_5m::text, '')::text AS cache_write_5m, coalesce(cache_write_1h::text, '')::text AS cache_write_1h, output::text AS output, rules, effective_from, effective_to, source, source_url, notes, confirmed_by, confirmed_at, created_at, updated_at;

-- name: UpdateAIPrice :one
UPDATE ai_model_prices SET
    model_pattern = @model_pattern, currency = @currency, input = (@input::text)::numeric(12, 6), cached_input = (sqlc.narg(cached_input)::text)::numeric(12, 6),
    cache_write_5m = (sqlc.narg(cache_write_5m)::text)::numeric(12, 6), cache_write_1h = (sqlc.narg(cache_write_1h)::text)::numeric(12, 6), output = (@output::text)::numeric(12, 6),
    rules = @rules, effective_from = @effective_from, effective_to = sqlc.narg(effective_to), source_url = @source_url, notes = @notes,
    confirmed_by = sqlc.narg(confirmed_by), confirmed_at = sqlc.narg(confirmed_at), updated_at = now()
WHERE id = @id
RETURNING id, provider_kind, model_pattern, currency, input::text AS input, coalesce(cached_input::text, '')::text AS cached_input, coalesce(cache_write_5m::text, '')::text AS cache_write_5m, coalesce(cache_write_1h::text, '')::text AS cache_write_1h, output::text AS output, rules, effective_from, effective_to, source, source_url, notes, confirmed_by, confirmed_at, created_at, updated_at;

-- name: DeleteAIPrice :execrows
DELETE FROM ai_model_prices WHERE id = @id;

-- name: InsertAIUsage :one
INSERT INTO ai_usage (provider_kind, model, purpose, profile_id, conversation_id, contact_id, campaign_id, automation_run_id,
                      input_tokens, cached_tokens, cache_write_tokens, cache_write_1h_tokens, output_tokens, reasoning_tokens,
                      cost, currency, price_id, latency_ms, status, error_kind, key_source, platform_provider_id, credits, department_id, round)
VALUES (@provider_kind, @model, @purpose, sqlc.narg(profile_id), sqlc.narg(conversation_id), sqlc.narg(contact_id),
        sqlc.narg(campaign_id), sqlc.narg(automation_run_id), @input_tokens, @cached_tokens, @cache_write_tokens, @cache_write_1h_tokens,
        @output_tokens, @reasoning_tokens, (sqlc.narg(cost)::text)::numeric(12, 6), sqlc.narg(currency), sqlc.narg(price_id), @latency_ms, @status, sqlc.narg(error_kind),
        sqlc.narg(key_source), sqlc.narg(platform_provider_id), sqlc.narg(credits), sqlc.narg(department_id), @round)
RETURNING id;

-- name: SetAIUsageRoute :exec
-- How a routing answer was taken and the department it named.
UPDATE ai_usage SET department_id = sqlc.narg(department_id), route_outcome = @route_outcome WHERE id = @id;

-- name: AIUsageDepartmentNames :many
SELECT id, name FROM departments WHERE id = ANY (@ids::uuid[]);

-- name: ListAIUsage :many
SELECT * FROM ai_usage ORDER BY created_at DESC, id DESC LIMIT @lim;

-- name: ListAIProfiles :many
SELECT pr.*, pn.display_phone_number AS phone_display
FROM ai_profiles pr LEFT JOIN phone_numbers pn ON pn.id = pr.phone_number_id
ORDER BY pr.created_at;

-- name: GetAIProfile :one
SELECT * FROM ai_profiles WHERE id = @id;

-- name: GetAIProfileForNumber :one
SELECT * FROM ai_profiles WHERE phone_number_id = @phone_number_id;

-- name: GetAIProfileForDepartment :one
-- The AI profile of a department (Departments mode).
SELECT pr.* FROM ai_profiles pr JOIN departments d ON d.ai_profile_id = pr.id WHERE d.id = @department_id;

-- name: InsertAIProfile :one
INSERT INTO ai_profiles (name, phone_number_id, system_prompt, auto_reply, handoff, data_collection,
                         allowed_actions, disclosure_mode, status, lookups, reply_pace, handoff_options, read_files, created_by)
VALUES (@name, sqlc.narg(phone_number_id), @system_prompt, @auto_reply, @handoff,
        @data_collection, @allowed_actions, @disclosure_mode, @status, @lookups, @reply_pace, @handoff_options, @read_files, sqlc.narg(created_by))
RETURNING *;

-- name: UpdateAIProfile :one
UPDATE ai_profiles SET
    name = @name, phone_number_id = sqlc.narg(phone_number_id), system_prompt = @system_prompt,
    auto_reply = @auto_reply, handoff = @handoff, data_collection = @data_collection,
    allowed_actions = @allowed_actions, disclosure_mode = @disclosure_mode, status = @status, lookups = @lookups, reply_pace = @reply_pace, handoff_options = @handoff_options, read_files = @read_files, updated_at = now()
WHERE id = @id
RETURNING *;

-- name: DeleteAIProfile :execrows
DELETE FROM ai_profiles WHERE id = @id;

-- name: PhoneNumberExists :one
SELECT EXISTS (SELECT 1 FROM phone_numbers WHERE id = @id);

-- name: AutomationExists :one
SELECT EXISTS (SELECT 1 FROM automations WHERE id = @id);

-- name: InsertPlatformSettingIfAbsent :execrows
INSERT INTO platform_settings (key, value) VALUES (@key, @value)
ON CONFLICT (key) DO NOTHING;

-- name: ListAISettingsReaders :many
-- Active members who can open the AI settings (ai.read), owners first.
SELECT u.id, u.name, u.email, r.key AS role_key
FROM tenant_memberships m
JOIN users u ON u.id = m.user_id
JOIN roles r ON r.id = m.role_id
WHERE m.status = 'active' AND u.status = 'active'
  AND EXISTS (SELECT 1 FROM role_permissions rp WHERE rp.role_id = r.id AND rp.permission_key = 'ai.read')
ORDER BY r.rank, u.name, u.id;
