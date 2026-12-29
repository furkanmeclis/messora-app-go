-- Automations of template quick reply buttons (docs/AUTOMATIONS.md
-- "Template buttons").

-- name: TemplateButtonAutomations :many
-- active is false for a deleted automation (automation_id NULL).
SELECT b.button_text, b.automation_id, coalesce(a.name, b.automation_name)::text AS automation_name, coalesce(a.active, false)::boolean AS active
FROM template_button_automations b LEFT JOIN automations a ON a.id = b.automation_id
WHERE b.account_id = @account_id AND b.template_name = @template_name AND b.template_language = @template_language
ORDER BY b.button_text;

-- name: DeleteTemplateButtonAutomations :exec
DELETE FROM template_button_automations
WHERE account_id = @account_id AND template_name = @template_name AND template_language = @template_language;

-- name: UnsetTemplateButtonAutomation :exec
DELETE FROM template_button_automations
WHERE account_id = @account_id AND template_name = @template_name AND template_language = @template_language AND button_text = @button_text;

-- name: SetTemplateButtonAutomation :exec
INSERT INTO template_button_automations (account_id, template_name, template_language, button_text, automation_id, automation_name)
VALUES (@account_id, @template_name, @template_language, @button_text, @automation_id::uuid, @automation_name)
ON CONFLICT (tenant_id, account_id, template_name, template_language, button_text)
DO UPDATE SET automation_id = EXCLUDED.automation_id, automation_name = EXCLUDED.automation_name, updated_at = now();

-- name: AutomationChoices :many
SELECT id, name, active FROM automations ORDER BY active DESC, lower(name), id;

-- name: AutomationStates :many
SELECT id, name, active FROM automations WHERE id = ANY(@ids::uuid[]);

-- name: SetCampaignButtons :one
UPDATE campaigns SET button_automations = sqlc.narg(buttons), run_button_automations = sqlc.narg(run)
WHERE id = @id RETURNING *;

-- name: ButtonRecipient :one
-- The recipient of the campaign message a customer answered, with the
-- campaign's buttons. By contact, not by message: a message that was sent
-- again has another id than the one that arrived.
SELECT r.id, c.button_automations, coalesce(c.run_button_automations, false)::boolean AS run
FROM campaign_recipients r JOIN campaigns c ON c.id = r.campaign_id
WHERE r.campaign_id = @campaign_id AND r.contact_id = @contact_id
ORDER BY r.id LIMIT 1;

-- name: InsertButtonPress :execrows
INSERT INTO campaign_button_presses (campaign_id, recipient_id, button_text, message_id, pressed_at)
VALUES (@campaign_id, @recipient_id, @button_text, @message_id, @pressed_at)
ON CONFLICT DO NOTHING;

-- name: GetButtonPress :one
SELECT * FROM campaign_button_presses WHERE recipient_id = @recipient_id AND button_text = @button_text;

-- name: SetButtonPressRun :exec
UPDATE campaign_button_presses SET run_id = @run_id::uuid WHERE recipient_id = @recipient_id AND button_text = @button_text;

-- name: CampaignButtonPresses :many
SELECT button_text, count(*) AS pressed, count(run_id) AS started
FROM campaign_button_presses WHERE campaign_id = @campaign_id GROUP BY button_text;
