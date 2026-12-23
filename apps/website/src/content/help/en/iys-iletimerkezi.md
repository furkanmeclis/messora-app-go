---
title: "Connecting İYS with İleti Merkezi"
seoTitle: "Connect İYS with İleti Merkezi | Messora"
description: "Connect Messora's free İYS extension to your İleti Merkezi account: API key, hash, İYS and brand codes, the connection test and opt-out reports."
category: "messaging"
order: 7
updated: 2026-12-22
howto:
  name: "How to connect İYS with İleti Merkezi in Messora"
  steps:
    - "Open the İYS extension in the Market and click Install."
    - "On Settings › İYS, choose İleti Merkezi as the integrator."
    - "Enter the API key and hash of your İleti Merkezi account."
    - "Enter your İYS code, brand code and sender details, then click Save."
    - "Click Test the connection."
faq:
  - q: "How is my API key stored in Messora?"
    a: "Credentials are stored encrypted and never shown again; only their last characters appear. To change them, enter new ones."
  - q: "Does İleti Merkezi tell Messora about consent changes?"
    a: "No. Messora asks İYS about numbers before sending and keeps the answer for a day, so no separate address is needed."
---

The İYS extension asks İYS, through your integrator, before marketing templates go to the +90 numbers of customers in Türkiye. This guide connects an İleti Merkezi account. For the scope, see [İYS: what is checked, and when](/en/help/iys-scope-and-checks).

## Before you start

- İYS service enabled on your İleti Merkezi account,
- Your account's **API key** and **hash** (in the API settings of the İleti Merkezi panel),
- Your **İYS code** and **brand code** in İYS.

## Connecting

1. Open the **İYS** extension in the **Market** and click **Install**. It is free on every plan.
2. On **Settings › İYS**, choose **İleti Merkezi** as the integrator.
3. Fill in **API key** and **API hash**.
4. Enter the **İYS code** and **brand code** as digits.
5. Choose the sender: a **company** (trade name and 16-digit MERSİS number) or a **sole trader** (the owner's name and identity number).
6. Choose the recipient type (**Individuals** or **Businesses**) and how opt-outs are reported, then click **Save**.
7. Click **Test the connection**. When it succeeds, the connection shows as verified.

## If the connection breaks

If İleti Merkezi refuses your credentials, the connection is marked unverified and the people you chose (or owners and admins) are told. Meanwhile İYS cannot be asked about marketing templates to +90 numbers; fix the credentials and test the connection again.

## Turkish opt-out phrases

So that customers can also stop marketing with phrases such as "istemiyorum", use **Add the suggested Turkish phrases** on **Settings › İYS**. The phrases are added to your stop words on **Settings › Consent and opt-out**.
