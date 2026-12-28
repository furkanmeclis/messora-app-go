---
title: "Media library: upload files once, use them everywhere"
seoTitle: "Media library and WhatsApp file limits | Messora"
description: "Upload images, videos, audio and documents once to the Messora media library and reuse them in campaigns, templates, the inbox, automations and offers."
category: "messaging"
order: 5
updated: 2026-12-28
howto:
  name: "How to upload and use files in the Messora media library"
  steps:
    - "Open Library in the sidebar."
    - "Open the folder the files belong in, or make one with New folder."
    - "Click Upload files or drop files onto the page."
    - "Choose whether the files are shared with the team."
    - "In a campaign, template, the inbox, an automation or an offer, open the media picker's Library tab."
    - "Find the file and click Use this file."
faq:
  - q: "Can I send every file I upload to the library on WhatsApp?"
    a: "No. The library keeps files up to 100 MB, but WhatsApp has its own type and size limits. They are checked when you use a file in a message, and the picker says clearly why a file does not fit."
  - q: "Can my teammates see my private files?"
    a: "No. A file set to Only me is seen, downloaded and chosen only by the person who uploaded it. Files shared with the team can be used by everyone in the workspace."
  - q: "What happens if I upload the same file twice?"
    a: "Messora recognises the content and does not store it a second time; the existing file is returned and your storage is not counted twice."
---

The media library is your workspace's shared file store. Upload campaign images, product videos, catalogues and voice notes once, then reuse them in campaigns, template examples, inbox replies, automations and offers.

## The library page

Open **Library** in the sidebar (the page title is **Media library**).

{{shot:library|The media library page: folders, filters, and files in the grid view.}}

It works like the file manager on your computer:

- **Views** on the left: **Files** (folders and everything in them), **Recently added**, **My files** (what you uploaded) and **Team files** (what is shared with the team).
- **Folders**: click one to open it; the path at the top takes you back.
- **Search and filters**: names and tags, plus **Type**, **Tag** and **Owner**. A search looks in every folder.
- A **Grid** and a **List** view, and your workspace's **Storage** use.

When you open a file, the **File details** panel shows the preview, type, size, dimensions, who uploaded it, how often it was used and **Where it is used** (the campaigns, automations or offers that use it).

## Uploading files

1. Click **Upload files**, or drag and drop files onto the page. They go into the folder that is open. Images, videos, audio and documents up to 100 MB are accepted; HTML, SVG and similar markup files are not.
2. Use **Share new uploads with the team** to decide whether the files are open to the whole team.

If you uploaded the same content before, Messora notices and says it is already in the library; the file is not stored twice. Library files count toward your plan's storage; when it is full, no new file can be uploaded ([Billing and plans](/en/help/billing-and-plans)).

## Folders

- Create a folder where you are with **New folder**. Folders can hold other folders.
- Move files by dragging them onto a folder, or choose **Move to folder** in a file's menu. Select several files to move, share or delete them together.
- Rename, move or remove a folder from its menu.

> **Note:** Removing a folder does not delete files. Its files move to the folder above, and its subfolders are removed.

The person who created a folder can change it as long as it holds nobody else's files. **Owner**, **Admin** and **Manager** can change every folder.

## Editing, sharing and deleting

A file's menu offers **Rename**, **Edit tags**, **Move to folder**, **Share with the team** / **Make private**, **Copy link**, **Download** and **Delete**.

- **Visibility:** **Only me** means only you see the file; a **Team** file can be used by everyone in the workspace. Only the person who uploaded a shared file can make it private again.
- **Link:** the copied download link is valid for one hour and only opens at your workspace's address.
- **Deleting:** if a campaign that has not finished, an active automation or an offer that has not ended uses the file, Messora lists them. If you choose **Delete anyway**, those sends cannot send the file. Template examples never block a delete, because Meta keeps its own copy of the example. Afterwards the file is no longer chosen for you when you send the template.

Everyone can view the library, upload files, and edit and delete their own files. Editing and deleting team files and changing the library setting is open to the **Owner**, **Admin** and **Manager** roles. See [Roles and permissions](/en/help/roles-and-permissions).

## "Save to library" and "Share with the team"

Wherever you choose a file in the panel (campaigns, templates, the inbox, automations, offers), the same media picker opens. It has two tabs:

- **Upload**: a new file from your computer, with two options:
  - **Save to library**: the file is stored once and reused in later campaigns and messages. It is on by default for images and videos, off for documents and audio. In the template builder a file is always saved.
  - **Share with the team**: everyone in the workspace can pick the saved file. Its starting value comes from the library setting.
- **Library**: search the library or choose a folder, pick a file and click **Use this file**.

> **Tip:** Owners, admins and managers can switch **Share new uploads with the team by default** on or off with the settings button (**Library settings**) at the top of the library page. Everyone can still keep their own file private.

## Where you can use the library

| Where | What you choose |
|---|---|
| **Campaigns** | The header media of templates with an image, video or document header, and carousel card images. See [Campaigns](/en/help/campaigns) |
| **Template builder** | The example file sent to Meta for a template with a media header. See [Message templates](/en/help/message-templates) |
| **Sending a template** | The template's own file is already chosen. For templates that came from Meta, Messora may copy the example into the library as a team file, named after the template |
| **Inbox** | An image, video, document or audio file attached to a reply; the header media of template replies. See [Team inbox](/en/help/team-inbox) |
| **Automations** | The header media in the **Send template** step. See [Automations](/en/help/automations) |
| **Offers** | The offer's image. See [Offers](/en/help/offers) |

When a library file is sent, Messora uploads it to Meta for the sending number and reuses the media id Meta returns for a while, so a large campaign does not upload the same image again for every recipient.

## WhatsApp file limits

The library can keep files WhatsApp cannot send (a 20 MB image or a WAV file, for example). The limits are checked when you use a file: in the picker, with a message naming the limit, and again when a message is queued and when a campaign, automation or offer is saved.

| Use | Accepted |
|---|---|
| Image | JPEG, PNG; at most 5 MB; at most 4096 pixels on an edge |
| Video | MP4, 3GPP (H.264 + AAC); at most 16 MB |
| Audio | AAC, AMR, MP3, M4A, OGG (Opus); at most 16 MB |
| Document | PDF, Word, Excel, PowerPoint, text; at most 100 MB |

Source: Meta's Cloud API media reference ([developers.facebook.com](https://developers.facebook.com/documentation/business-messaging/whatsapp/business-phone-numbers/media)).

## Search

Library files are also searched in the command palette (⌘K / Ctrl+K). Private files only appear in their uploader's searches. The **Upload a file to the library** quick action opens the upload area directly. See [Search and the command palette](/en/help/search-command-palette).
