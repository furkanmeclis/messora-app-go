-- Which contract texts a buyer accepted for which order
-- (docs/BILLING.md "Contract consent").

-- name: SaveContractText :exec
INSERT INTO contract_texts (sha256, document, language, version, updated_on, title, body)
VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT (sha256) DO NOTHING;

-- name: GetContractText :one
SELECT * FROM contract_texts WHERE sha256 = $1;

-- name: InsertContractAcceptance :one
INSERT INTO contract_acceptances (user_id, user_name, user_email, accepted_at, order_kind, proforma_id, order_summary,
    distance_sales_sha256, pre_information_sha256, immediate_start)
VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING *;

-- name: GetContractAcceptance :one
SELECT * FROM contract_acceptances WHERE id = $1;

-- name: HasContractAcceptance :one
SELECT EXISTS (SELECT 1 FROM contract_acceptances WHERE proforma_id = sqlc.arg(proforma_id)::uuid);

-- name: ListContractAcceptances :many
SELECT a.id, a.tenant_id, a.user_id, a.user_name, a.user_email, a.accepted_at, a.order_kind, a.proforma_id, a.order_summary,
    a.immediate_start, a.mailed_at, a.distance_sales_sha256, a.pre_information_sha256,
    d.version AS distance_sales_version, p.version AS pre_information_version, d.language
FROM contract_acceptances a
JOIN contract_texts d ON d.sha256 = a.distance_sales_sha256
JOIN contract_texts p ON p.sha256 = a.pre_information_sha256
WHERE a.tenant_id = sqlc.arg(tenant_id)
ORDER BY a.id DESC LIMIT 200;

-- name: MarkContractMailed :exec
UPDATE contract_acceptances SET mailed_at = now() WHERE id = $1 AND mailed_at IS NULL;

-- name: ListUnmailedContractAcceptances :many
SELECT id FROM contract_acceptances
WHERE mailed_at IS NULL AND accepted_at < now() - interval '5 minutes' AND accepted_at > now() - interval '7 days'
ORDER BY id LIMIT 20;
