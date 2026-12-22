---
title: "İYS checks with NetGSM"
seoTitle: "İYS checks with NetGSM | Messora"
description: "Connect Messora's free İYS extension to your NetGSM account and set the address where NetGSM tells Messora about consent changes."
category: "messaging"
order: 8
updated: 2026-12-22
howto:
  name: "How to connect İYS with NetGSM in Messora"
  steps:
    - "Install the İYS extension in the Market."
    - "On Settings › İYS, choose NetGSM as the integrator."
    - "Enter your NetGSM user code and password, your İYS and brand codes, then click Save."
    - "Click Test the connection."
    - "Copy the NetGSM address shown on the page into NetGSM's İYS notification setting."
faq:
  - q: "Does a RET from NetGSM change the customer's consent in Messora?"
    a: "No. A change from NetGSM updates only the number's İYS status; no marketing template goes to that number. The contact's own consent record in Messora stays as it is."
  - q: "Can I share the NetGSM address?"
    a: "No. It carries a secret key of your company; give it only to NetGSM."
---

The İYS extension asks İYS through NetGSM before marketing templates go to the +90 numbers of customers in Türkiye. NetGSM can also tell Messora about consent changes in İYS. For the scope, see [İYS: what is checked, and when](/en/help/iys-scope-and-checks).

## Connecting

1. Install the **İYS** extension in the **Market**.
2. On **Settings › İYS**, choose **NetGSM** as the integrator.
3. Enter your NetGSM **user code** and **password**.
4. Enter the **İYS code**, **brand code** and sender details, then click **Save**.
5. Click **Test the connection**.

## Consent changes coming in

After saving, the page shows the **Address for NetGSM**. Copy it into the İYS consent change notification setting of the NetGSM panel. When a number turns RET in İYS, Messora updates its status at once and sends it no marketing template.

The address carries a secret key of your company. If you think it was shared, write to our support team.

## Opt-out reports

Opt-outs of +90 customers who stop marketing on WhatsApp are reported to İYS through NetGSM, as you chose (after your approval or automatically). They are due three business days after the opt-out.
