# EasyTrade CRM extension

Connect your EasyTrade CRM to Messora. Customers, appointments and quotations in the CRM start your WhatsApp automations; the customer's CRM record is shown beside the conversation, and you can add notes, tasks and appointments from there.

## Before you start

- Your CRM must be reachable from the internet at an **https** address.
- You need a CRM user who may approve the Messora connection.
- You need a Messora member who may manage extensions. The member who connects also needs the permissions for messages, templates, contacts, campaign drafts, conversations and webhooks; the key given to the CRM uses them.
- The **API** and **Webhooks** extensions must be installed; the Market offers both.

## Connecting the CRM

1. **Market → EasyTrade CRM → Install** and accept the data declaration.
2. **Connect**, enter your CRM address and click **Continue to approval**.
3. Your CRM asks you to sign in and shows your workspace's address. If it is right, click **Approve**.
4. You return to Messora; the connection becomes **Connected** within a few seconds.

If you cancel on the approval screen, nothing is connected. One CRM is connected at a time.

With a key of its own the CRM can send messages and prepare campaign **drafts**. It cannot start a campaign: a person in Messora starts every one.

## Settings

| Setting | What it does |
|---|---|
| **Add CRM customers as contacts** | A customer with a phone number becomes a contact when something happens to them. Bulk Excel imports create none. |
| **Fill in contact details from the CRM** | Fills in an empty name and e-mail address and keeps the fields you matched up to date. |
| **Opt out customers who want no messages in the CRM** | The person leaves marketing messages. A permission given in the CRM does not bring them back. |
| **Assign conversations to the customer's representative** | A conversation nobody has goes to the customer's representative. When the representative changes in the CRM, open conversations move to the new one. |

**Field mapping** writes data such as the stage, status and representative to contact fields, for use in messages and segments.

**Representatives** matches the CRM's representatives to your members by e-mail address. Choose the member by hand when the addresses differ.

## The card beside the conversation

The inbox shows the representative, stage, status, next appointment, open quotation, last sale, number of open tasks and the last note. **Open in the CRM** opens the customer's page. Members with the permission add notes, tasks and appointments from the card, and add the contact to the CRM when it is not there.

When several customers have the same phone number, the card says so. Only notes and tasks can then be added.

## Automations

The CRM's events start automations: new customer, stage, meeting result and call outcome, appointment, quotation, sale, instalment, task, representative and message consent. Changes Messora made in the CRM and bulk imports start none.

Steps: find or create customer, add note, create task, add meeting or appointment, change stage, change status, update details, mark as wanting no messages, ask for a transfer. The lists of stages, results and representatives come from your CRM; while it is down the last list is shown.

The automations that come with it are **off**:

- **New lead**, **customer not reached**, **quotation follow-up** and **appointment reminder** send a template. First submit the draft to Meta in **Templates**, then switch the automation on once it is approved.
- For **customer not reached**, choose your CRM's "not reached" outcome in the trigger; it cannot be switched on without it.
- **Wants no messages** marks a customer who opts out on WhatsApp in the CRM too.
- **Create customer with AI**, **summary to the CRM** and **task for a hot lead** use the AI extension.

## AI

With **CRM record** switched on under Lookups in the AI profile, the AI answers a customer's question about their appointment or quotation from the CRM. It reads only the record of the person it is writing with, and never sees notes or the stage.

## Activity log and problems

**Activity log** on the extension's page shows what came from the CRM and what was written to it, for 30 days. A failed row has **Try again**; the same work is never done twice.

| Problem | Solution |
|---|---|
| The connection was **ended in the CRM** | Remove the connection and connect again. |
| **The CRM cannot be reached** | It recovers by itself once your CRM is back. Messora tries every five minutes. |
| "Several customers" | Merge the customers with the same phone number in the CRM. |
| The customer was not added | The CRM accepts Turkish mobile numbers only. |

## Removing the connection

When you click **Remove**, the key given to the CRM stops working at once. Your contacts, conversations and the customers in the CRM are not deleted.
