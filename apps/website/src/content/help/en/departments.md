---
title: "Departments: route conversations to the right team"
seoTitle: "WhatsApp departments: routing and transfers | Messora"
description: "Set up sales, support and billing departments in Messora: route conversations by number, tag or Ora, assign them and transfer them between teams."
category: "inbox"
order: 3
updated: 2027-01-02
howto:
  name: "How to set up departments in Messora"
  steps:
    - "Open the Departments package in the Market, choose the parts you want and install them."
    - "Click Open the setup on the Departments page."
    - "Add your departments, their members and their leads."
    - "Choose the default department and the routing methods."
    - "Click Finish and place open conversations."
faq:
  - q: "Do department members see other departments' conversations?"
    a: "No. Members see the conversations of their own departments and those assigned to them. Roles that may read every conversation still see all of them."
  - q: "Where does a conversation go when no rule matches?"
    a: "To the default department. You choose it in the setup and can change it later under Company settings on the Departments page."
  - q: "Is my data deleted if I remove the Departments extension?"
    a: "No. Departments, members, rules, tickets and notes are kept. The inbox works as it did before, and everything carries on when you install the extension again."
---

Departments split the shared inbox into teams, such as sales, support and billing. A conversation is in one department at most, that department's members answer it, and other teams do not see it. Departments are free on every plan.

## Installing the package

Open **Market → Departments**. The package has four parts. **Departments** is the base; choose the others as you need them:

| Part | What it adds |
|---|---|
| **Departments** | Departments, members, routing, transfers and member status |
| **Tickets** | Numbered tickets for work that needs follow-up. See [Tickets](/en/help/tickets) |
| **Notes** | Notes for one department, and mentioning a department with `@code` |
| **SLA** | Response and resolution targets, with warnings before time runs out |

Installing needs the permission to manage extensions ([Market](/en/help/market)). It changes nothing by itself: the inbox works as before until the setup below is finished.

## The setup

Click **Open the setup** on the **Departments** page:

1. **Ora reply**: should Ora answer in departments, or only people?
2. **Departments**: give each department a name and a short code. Do write a description: routing by Ora reads it to choose a department.
3. **Members**: choose who works in each department. Every department needs at least one **Lead**. A person can be in several departments.
4. **Default**: where conversations go when no rule matches.
5. **Routing**: how new conversations find their department.
6. **Review**: turn departments on with **Finish and place open conversations**.

Open conversations are placed by your number and tag rules, the rest in the default department. Closed conversations stay as they are.

## How routing works

A new conversation goes through the enabled methods in order. The first match places it. Change the order and the methods under **Routing** on the **Departments** page.

- **By the number written to**: each of your numbers can lead to a department.
- **By the contact's tags**: the first matching tag in the list wins.
- **By Ora**: it reads the message and the departments' descriptions. Below the confidence you set, the next method decides.
- **By your own system**: your service answers with a department code. The setup is [below](#connecting-your-own-system).

Replies to a campaign can go straight to a department too. While routing runs, the conversation shows **Routing…**.

## Connecting your own system

Your own service can choose the department. Example: a customer writes about order 10482, your service looks it up in your ERP and sees that it was returned, and the conversation goes to Returns.

The page **Departments → Your own system** leads through the setup in order: write the service, enter its address, create the secret, test it and switch it on under **Routing**. The examples there use your own department codes, with ready services for Node.js, PHP, Python and Go.

### Two ways to answer

- **At once**: Messora asks your address and waits for the answer, 5 seconds at most. This is the simplest way.
- **Later, through the API**: Messora sends the event `conversation.routing_requested` to your webhook, and your service sends the answer to the API within 10 to 300 seconds. It needs the Webhooks and Public API extensions.

### What Messora sends

The POST request to your address:

```json
{
  "messages": [
    {
      "id": "01a20000-0000-7000-8000-000000000002",
      "text": "I want to return order 10482",
      "type": "text",
      "media_type": null
    }
  ],
  "conversation": {
    "id": "01a20000-0000-7000-8000-000000000001",
    "receiving_number": "+90 850 000 00 00",
    "reopened": false,
    "last_closed_at": null
  },
  "contact": {
    "id": "01a20000-0000-7000-8000-000000000003",
    "name": "Ayşe Örnek",
    "phone": "+905550000000",
    "tags": [
      "vip"
    ],
    "custom_fields": {
      "customer_no": "C-1042"
    },
    "language": "tr"
  },
  "previous_departments": [
    {
      "department": {
        "id": "01a20000-0000-7000-8000-000000000101",
        "code": "support",
        "name": "Support"
      },
      "from": "2026-11-02T10:00:00Z",
      "to": "2026-11-03T08:00:00Z"
    }
  ],
  "departments": [
    {
      "id": "01a20000-0000-7000-8000-000000000101",
      "code": "support",
      "name": "Support"
    },
    {
      "id": "01a20000-0000-7000-8000-000000000102",
      "code": "returns",
      "name": "Returns"
    }
  ]
}
```

You choose whether the phone number is sent, and which contact fields. Every request carries the header `Messora-Signature: t=<time>,v1=<signature>`. The signature is the HMAC-SHA256 of the time, a dot and the raw body, made with your secret. For 24 hours after you renew the secret the header has two `v1` values; the request is valid when one of them matches.

### What you answer

Status 200 with at most 64 KB:

```json
{
  "department": "returns",
  "assignee": "ayse@example.com",
  "note": "Order 10482 was returned"
}
```

`department` is the code or id of an active department. `assignee` and `note` are optional. An `assignee` who is not a member of that department is ignored.

### Sample service (Node.js)

Save it as `route.mjs`, set `MESSORA_SECRET` to your secret and start it with `node route.mjs`. Replace the order lookup with your own.

```js
// route.mjs (Node.js 18 or newer, no packages)
import { createHmac, timingSafeEqual } from 'node:crypto';
import { createServer } from 'node:http';

const SECRET = process.env.MESSORA_SECRET;
if (!SECRET) throw new Error('Set MESSORA_SECRET');

// Example data. Look the order up in your own ERP or database instead.
const orders = { 10482: 'returned', 10517: 'shipped' };

function chooseDepartment(request) {
  const text = request.messages.map((message) => message.text).join(' ');
  const [number] = text.match(/[0-9]{5,}/) ?? [];
  return orders[number] === 'returned' ? 'returns' : 'support';
}

// Messora-Signature: t=<unix seconds>,v1=<hex HMAC-SHA256 of "<t>.<raw body>">
// After a secret is renewed there are two v1 values for a while: one must match.
function verify(secret, header, body) {
  const parts = (header ?? '').split(',').map((part) => part.trim().split('='));
  const t = parts.find(([key]) => key === 't')?.[1];
  const age = Math.abs(Date.now() / 1000 - Number(t));
  if (!(age <= 300)) return false; // older than 5 minutes: a replay
  const want = createHmac('sha256', secret).update(t + '.').update(body).digest();
  return parts.some(([key, value]) => {
    const got = Buffer.from(key === 'v1' ? (value ?? '') : '', 'hex');
    return got.length === want.length && timingSafeEqual(got, want);
  });
}

createServer(async (req, res) => {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const body = Buffer.concat(chunks); // verify the raw bytes, then parse them
  if (!verify(SECRET, req.headers['messora-signature'], body)) {
    res.writeHead(401).end();
    return;
  }
  const department = chooseDepartment(JSON.parse(body));
  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ department }));
}).listen(process.env.PORT ?? 8080);
```

If you answer later, use the conversation's id from the event and your API key with the permission `conversations.route`:

```bash
curl -X POST 'https://acme.messora.tech/api/v1/conversations/01a20000-0000-7000-8000-000000000001/route' \
  -H 'Authorization: Bearer msk_live_…' \
  -H 'Content-Type: application/json' \
  --data-binary '{"department":"returns","assignee":"ayse@example.com","note":"Order 10482 was returned"}'
```

### If something goes wrong

- No answer in time, an error status, invalid JSON or an unknown department: the conversation goes on with the next method. If none matches, it goes to the default department.
- When you answer **at once**, routing skips your service for 5 minutes after 5 failures in a row and notifies the people who manage departments. An unknown department does not count as a failure.
- When you answer **later, through the API**, an unknown department gets status 422 and the conversation keeps waiting; a late answer gets 409.
- The test on the page and the list **Recent calls** show what went wrong.

## Who answers the conversation?

The department's **Assignment** setting decides:

- **Shared pool**: members pick conversations themselves with **Take**.
- **Round robin**: the next available member gets it.
- **Least busy**: the available member with the fewest open conversations gets it.

Set a limit with **Open conversations per member**. **My status** in the top bar matters as well: members who are **Busy** or **On a break** get no automatic assignments. When nobody is available, the conversation waits in the pool and is assigned once someone is.

## Transferring to another department

Choose **Transfer** in the conversation, pick the department and, if you like, a person, and write a short note for the new team. What the old side still sees is set under **Company settings → After a transfer**: nothing, read-only access for the person who transferred, or read-only access for the old department.

## Templates and departments

With departments on, you choose which departments may use a template. Fill in **Departments** when you create a template, or open an existing one and change its departments. Only owners and admins see a template with no department. Templates and edits by members who may create templates but are not owners or admins go through an approval inside your company first, and are not sent to Meta before it. See [Message templates](/en/help/message-templates).

## Archiving a department

Instead of deleting a team that has closed, use **Archive department**: its open conversations and tickets move to the department you choose, and history and reports are kept. Only a department that never held a conversation or ticket can be deleted. When you archive the default department, the one you choose becomes the default.

## Related articles

- [Team inbox](/en/help/team-inbox)
- [Tickets](/en/help/tickets)
- [Roles and permissions](/en/help/roles-and-permissions)
