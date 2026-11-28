-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- Owner's decision (2026-11-28): an own sub-domain and a custom domain are
-- for the enterprise plan only, so the pro plan loses custom_domain. Only
-- seeded plans the platform admin has not edited change: features (and the
-- descriptions that named the custom domain) must still equal the seed of
-- migration 00034; edited plans keep what the admin set.
UPDATE plans
SET features = '{"custom_smtp": false, "byo_ai_keys": false, "custom_domain": false, "public_api": true, "webhooks": true, "ai_agents": true}',
    updated_at = now()
WHERE key = 'pro'
  AND features = '{"custom_smtp": false, "byo_ai_keys": false, "custom_domain": true, "public_api": true, "webhooks": true, "ai_agents": true}'::jsonb;

UPDATE plans
SET description_tr = 'Birden çok numara, sınırsız otomasyon ve yüksek API kotası.',
    description_en = 'Several numbers, unlimited automations and a high API quota.',
    updated_at = now()
WHERE key = 'pro'
  AND description_tr = 'Birden çok numara, sınırsız otomasyon, özel alan adı ve yüksek API kotası.'
  AND description_en = 'Several numbers, unlimited automations, a custom domain and a high API quota.';

UPDATE plans
SET description_tr = 'Özel limitler, kendi alan adınız, SMTP sunucunuz ve AI anahtarlarınız; teklifle.',
    description_en = 'Custom limits, your own domain, SMTP server and AI keys; priced per offer.',
    updated_at = now()
WHERE key = 'enterprise'
  AND description_tr = 'Özel limitler, kendi SMTP sunucunuz ve kendi AI anahtarlarınız; teklifle.'
  AND description_en = 'Custom limits, your own SMTP server and your own AI keys; priced per offer.';

-- +goose Down
UPDATE plans
SET features = '{"custom_smtp": false, "byo_ai_keys": false, "custom_domain": true, "public_api": true, "webhooks": true, "ai_agents": true}',
    updated_at = now()
WHERE key = 'pro'
  AND features = '{"custom_smtp": false, "byo_ai_keys": false, "custom_domain": false, "public_api": true, "webhooks": true, "ai_agents": true}'::jsonb;

UPDATE plans
SET description_tr = 'Birden çok numara, sınırsız otomasyon, özel alan adı ve yüksek API kotası.',
    description_en = 'Several numbers, unlimited automations, a custom domain and a high API quota.',
    updated_at = now()
WHERE key = 'pro'
  AND description_tr = 'Birden çok numara, sınırsız otomasyon ve yüksek API kotası.'
  AND description_en = 'Several numbers, unlimited automations and a high API quota.';

UPDATE plans
SET description_tr = 'Özel limitler, kendi SMTP sunucunuz ve kendi AI anahtarlarınız; teklifle.',
    description_en = 'Custom limits, your own SMTP server and your own AI keys; priced per offer.',
    updated_at = now()
WHERE key = 'enterprise'
  AND description_tr = 'Özel limitler, kendi alan adınız, SMTP sunucunuz ve AI anahtarlarınız; teklifle.'
  AND description_en = 'Custom limits, your own domain, SMTP server and AI keys; priced per offer.';
