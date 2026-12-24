-- +goose Up
-- Every company uses Messora AI: a company no longer connects AI keys of its
-- own or chooses a provider or model (docs/AI.md). Stored keys and choices
-- are removed; ai_usage keeps its rows (provider_id becomes NULL).
UPDATE ai_profiles SET provider_id = NULL, platform_provider_id = NULL, model = NULL
WHERE provider_id IS NOT NULL OR platform_provider_id IS NOT NULL OR model IS NOT NULL;
DELETE FROM ai_providers;
UPDATE settings SET value = value - 'default_provider_id' - 'default_model' - 'monthly_budget' WHERE key = 'ai';

-- +goose Down
-- The removed keys and choices cannot be restored.
SELECT 1;
