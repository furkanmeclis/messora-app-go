-- The enterprise plan's description no longer offers own AI keys: every
-- company uses Messora AI (owner's decision). A text a platform admin
-- edited stays as it is.

-- +goose Up
UPDATE plans
SET description_tr = 'Özel limitler, kendi alan adınız ve SMTP sunucunuz; teklifle.',
    description_en = 'Custom limits, your own domain and SMTP server; priced per offer.',
    updated_at = now()
WHERE key = 'enterprise'
  AND description_tr = 'Özel limitler, kendi alan adınız, SMTP sunucunuz ve AI anahtarlarınız; teklifle.'
  AND description_en = 'Custom limits, your own domain, SMTP server and AI keys; priced per offer.';

-- +goose Down
UPDATE plans
SET description_tr = 'Özel limitler, kendi alan adınız, SMTP sunucunuz ve AI anahtarlarınız; teklifle.',
    description_en = 'Custom limits, your own domain, SMTP server and AI keys; priced per offer.',
    updated_at = now()
WHERE key = 'enterprise'
  AND description_tr = 'Özel limitler, kendi alan adınız ve SMTP sunucunuz; teklifle.'
  AND description_en = 'Custom limits, your own domain and SMTP server; priced per offer.';
