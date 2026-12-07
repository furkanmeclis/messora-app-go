# Twenty CRM extension

Twenty is an open-source CRM. This extension connects your Twenty workspace to Messora: people and companies stay in sync in both directions, WhatsApp conversations show up in the CRM, and Twenty lists become campaign audiences.

> Status: design. This guide will be updated while the extension is built.

## What it connects to

- **Twenty Cloud** or **Twenty on your own server**. Your own server needs an `https` address Messora can reach from the internet.
- The connection uses an **API key** you create in Twenty (Settings → API & Webhooks). Messora stores the key encrypted and never shows it again.
- For instant updates from Twenty, Messora asks you to add a **webhook** in Twenty. The address and secret are shown during setup.

## Where it appears in Messora

| Place | What changes |
|---|---|
| **New campaign → Audience** | A **Twenty** option next to segment, group and tag. Pick one of your Twenty views; the list is read from Twenty when the campaign starts. |
| **Inbox → next to the conversation** | The contact's Twenty card: company, deal stage, amount, owner, with the last sync time. |
| **Contact page → timeline** | Twenty events: deal stage changed, task created, note added. |
| **Automations → triggers** | "Twenty: person created", "Twenty: deal stage changed". |
| **Automations → steps** | "Twenty: create task", "Twenty: move deal", "Twenty: add note". |
| **Template and campaign variables** | `{{twenty.company_name}}`, `{{twenty.owner_name}}`. |
| **Market → Installed → Twenty** | Connection settings, field mapping, sync status, errors. |

## What it can change in Twenty

- Creates and updates people: name, phone, e-mail and the fields you map.
- Writes tags and consent status to the fields you map.
- Adds tasks and notes and moves deals, only through automation steps you set up.
- **If you choose**, writes conversation summaries or full conversations to the person's timeline. Both are off by default.
- It never **deletes** anything in Twenty.

## What it can change in Messora

- Creates and updates contacts, matched by phone number (e-mail if there is none).
- Adds tags and groups.
- It **never changes marketing or service consent.** Contacts without consent get no campaign messages, whatever Twenty says.
- It sends no messages, except through a "send template" automation step you set up.

## Setup

1. In Twenty, create an API key under Settings → API & Webhooks.
2. In Messora, Market → Twenty CRM → **Install**. Read and accept the data declaration.
3. Enter your Twenty address and API key, then **Test connection**.
4. Choose the sync direction, the conflict rule and the field mapping. Check the preview of the first sync.
5. Add the webhook address and secret shown in Messora to Twenty.
6. When the first sync finishes, the status turns **Active**.

## Sync rules

- **Matching:** phone number in international format (+90…), e-mail if no phone matches.
- **Conflicts:** "latest change wins" by default; per field "Twenty wins" or "Messora wins".
- **Missed changes:** if a webhook does not arrive, a nightly reconciliation catches it.
- **Deletes:** a record deleted on one side is not deleted on the other; the link is removed and reported.

## Status and errors

Market → Installed → Twenty shows the last sync, errors of the last 24 hours and availability over 30 days. States:

- **Active:** all good.
- **Degraded:** errors in the last hour, syncing continues.
- **Failing:** the API key is invalid or Twenty cannot be reached. You are notified.
- **Paused:** you paused it.

When Twenty cannot be reached, a campaign with a Twenty audience does not start and the preflight says why. Your other campaigns are not affected.

## Removing

Market → Installed → Twenty → **Remove**. The API key and connection details are deleted at once and syncing stops. Synced contacts stay on both sides. You can delete the webhook in Twenty yourself.

## Data declaration

The declaration you accept before installing: which data goes in which direction, for what purpose and when; what Messora keeps and for how long. The latest version is published on the market page.
