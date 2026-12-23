# İYS

## What it does

İYS (İleti Yönetim Sistemi) is Türkiye's register of consent for commercial electronic messages. This extension checks your marketing messages to Turkish numbers against İYS through the İYS integrator you already work with, reports WhatsApp opt-outs to İYS, checks your marketing templates and exports your consent records.

## What is checked and when

- Only **marketing templates** sent to **Turkish (+90) phone numbers**. Utility and authentication templates, replies inside the customer service window, other countries' numbers and contacts without a phone number are not checked.
- Before a campaign is sent and before a single marketing template is queued, Messora asks your integrator for each number's İYS status (at most once a day per number):
  - **RET** (refused in İYS): the message is not sent.
  - **No record**: the message is sent and counted as a warning.
  - **ONAY**: the message is sent. An İYS consent is a hint only; it is not WhatsApp consent.
  - **İYS cannot be reached**: nothing is sent to that number; a campaign pauses and can be resumed.

## Choosing your integrator

Open **Settings › İYS** after installing and pick the integrator you use:

- **İleti Merkezi**: in the İleti Merkezi panel, turn on *Settings › Security › Access Permissions › Allow API access*, then copy the API key and hash from *Settings › Security › API Access*. Enter them with your İYS brand code. If you limit API access to fixed IP addresses there, allow Messora's addresses too.
- **NetGSM**: enter your NetGSM user code, password and İYS brand code. To receive İYS changes from NetGSM, give NetGSM the webhook address shown on the settings page.
- **Direct İYS access** (advanced): for brands with their own İYS API contract. Enter the İYS API user, password, İYS code and brand code.

Then press **Test connection**. The checks start only after a successful test.

## Sender identity and templates

Enter your trade name and MERSİS number (or, for a sole trader, your name and ID number). Messora checks your marketing templates for the trade name, the MERSİS number, contact details and an opt-out line, and lists what is missing. These are warnings; nothing is blocked.

## Reporting opt-outs to İYS

When a Turkish contact opts out on WhatsApp, Messora can report the number to İYS as a refusal (MESAJ RET) within three business days:

- **Automatic**: reported right away.
- **After approval**: a member approves each report; Messora reminds you one business day before the deadline.
- **Off**: nothing is reported; you are still notified of each opt-out.

The opt-out phrases are your consent keyword lists (Settings › Consent). The settings page offers the suggested Turkish phrases (for example "istemiyorum", "beni silin", "RET") in one click.

## The platform requirement

Messora may require the İYS extension for marketing templates to Turkish numbers. Then, without the extension, marketing templates go only to contacts whose marketing consent is recorded in Messora. Only Messora's team can make exceptions.

## What Messora does not do

Messora does not obtain consent for you, does not register WhatsApp consent in İYS (İYS has no WhatsApp channel) and does not make your messaging lawful on its own. Your business remains responsible for consent and for the content of its messages.

## Removing it

Removing it never deletes data: your settings, encrypted credentials, İYS statuses and reports stay, and installing it again brings everything back. Delete the credentials in the settings page if you want them gone.

## Your data

The Market shows its privacy declaration in full: what leaves Messora, where it goes, what Messora stores and for how long, and what it never does.
