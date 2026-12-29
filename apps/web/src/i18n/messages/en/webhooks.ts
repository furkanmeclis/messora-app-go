const webhooks = {
    pausedEvent: 'paused',
    title: 'Webhooks',
    description:
        "Messora sends signed HTTPS requests to these URLs when events happen. Verify the Messora-Signature header with the endpoint's secret.",
    secret: {
        notice: 'Copy the signing secret now. For your security it will not be shown again. Use it to verify the Messora-Signature header of every request.',
        label: 'Signing secret',
        copy: 'Copy secret',
        copied: 'Secret copied',
    },
    fields: {
        url: 'URL',
        urlPlaceholder: 'https://example.com/hooks/messora',
        urlHint: 'HTTPS only. Addresses on private networks are refused.',
        description: 'Description',
        descriptionPlaceholder: 'CRM sync',
        events: 'Events',
        active: 'Active',
    },
    add: {
        button: 'Add endpoint',
        title: 'Add a webhook endpoint',
        description: 'Choose the events this URL should receive.',
        done: 'Done',
    },
    edit: {
        title: 'Edit webhook endpoint',
        description: 'Changes apply to events emitted from now on.',
    },
    columns: {
        endpoint: 'Endpoint',
        events: 'Events',
        status: 'Status',
        secret: 'Secret',
    },
    active: 'Active',
    disabled: 'Disabled',
    deliveries: 'Deliveries',
    moreActions: 'More actions',
    sendTest: 'Send test event',
    enable: 'Enable',
    disable: 'Disable',
    rotateSecret: 'Rotate secret',
    confirmRotateTitle: 'Rotate the signing secret?',
    confirmRotateBody:
        'A new secret is issued. During the overlap every delivery is signed with both secrets (two v1 values), so you can update your receiver without losing events; after it the old secret stops working, also for retries of earlier events.',
    grace: 'Keep the old secret valid for',
    graceNone: 'No overlap (stops at once)',
    graceDay: '24 hours',
    grace3: '3 days',
    graceWeek: '7 days',
    previousUntil: 'Previous secret valid until {date}',
    failing: '{count} failed attempt in a row|{count} failed attempts in a row',
    disabledAt: 'Switched off {date}',
    reEnable: 'Re-enable',
    confirmDeleteTitle: 'Delete this endpoint?',
    confirmDeleteBody:
        'Its delivery log is deleted too. Events are no longer sent to this URL.',
    rotate: 'Rotate',
    newSecret: 'New signing secret',
    empty: 'No webhook endpoints yet',
    emptyHint:
        'Add an endpoint to push messages, conversation changes and campaign results to another system.',
    deliveryStatuses: {
        succeeded: 'succeeded',
        failed: 'failed',
        retrying: 'retrying',
        pending: 'pending',
        delivering: 'delivering',
    },
    attempts: '{count} attempt|{count} attempts',
    nextTry: 'Next try {time}',
    eventColumn: 'Event',
    attemptsColumn: 'Attempts',
    responseColumn: 'Response',
    whenColumn: 'When',
    details: 'Details',
    redeliver: 'Redeliver',
    event: 'Event {id}',
    log: {
        title: 'Delivery log',
        status: 'Status',
        allStatuses: 'All statuses',
        succeeded: 'Succeeded',
        failed: 'Failed',
        retrying: 'Retrying',
        pending: 'Pending',
        refresh: 'Refresh',
        empty: 'No deliveries yet. Send a test event to try the endpoint.',
    },
    groups: {
        messages: 'Messages',
        conversations: 'Conversations',
        campaigns: 'Campaigns',
        contacts: 'Contacts',
        templates: 'Templates',
        partner: 'Partner API',
        other: 'Other',
    },
    events: {
        message_received: 'A customer sent a message.',
        message_auto_reply:
            'It was decided or corrected whether a customer’s message is an automatic reply.',
        message_status:
            'A message you sent changed state: sent, delivered, read or failed.',
        conversation_assigned:
            'A conversation was assigned to someone or unassigned.',
        conversation_closed: 'A conversation was closed.',
        conversation_reopened:
            'A closed conversation was opened again (by a person or a new customer message).',
        campaign_scheduled: 'A campaign was scheduled, or its time changed.',
        campaign_unscheduled:
            'A campaign’s schedule was removed; it is a draft again.',
        campaign_started: 'A campaign began to send (once).',
        campaign_completed: 'A campaign finished sending to every recipient.',
        campaign_failed: 'A campaign stopped because of an error.',
        campaign_cancelled: 'A campaign was cancelled before it finished.',
        contact_created: 'A contact was added in the panel or through the API.',
        contact_updated:
            'A contact was changed in the panel or through the API.',
        contact_opted_out: 'A contact stopped marketing messages.',
        contact_opted_in: 'A contact agreed to marketing messages again.',
        template_status:
            'Meta approved, rejected, paused or disabled a message template.',
        message_sent:
            'Meta sent a sub-customer’s notification (its credits are charged).',
        message_delivered:
            'A notification was delivered to the recipient’s phone.',
        message_read: 'The recipient read a notification.',
        message_failed: 'A notification failed (its credits are given back).',
        credit_low:
            'A sub-customer’s credits fell below its threshold (once per crossing).',
        credit_expired: 'Some of a sub-customer’s credits expired.',
        recipient_opted_out: 'A recipient opted out (a stop word or the API).',
        reply_received:
            'A recipient answered; the reply names the sub-customer it belongs to.',
        approval_requested:
            'A member asked for the company’s approval (creating or editing a template).',
        approval_decided:
            'An approval request was approved, rejected, or approved but its action failed.',
        department_created: 'A department was created.',
        department_updated:
            'A department’s fields, members or default flag changed.',
        department_archived: 'A department was archived.',
        conversation_routed:
            'A conversation was placed in a department by routing.',
        conversation_routing_requested:
            "Routing asks your own system for a new conversation's department.",
        conversation_transferred:
            'A conversation was transferred to another department.',
        ticket_created: 'A ticket was opened.',
        ticket_updated:
            "A ticket's subject, priority, department or assignee changed.",
        ticket_status_changed: "A ticket's status changed.",
        sla_warning: 'A response or resolution target is near (SLA extension).',
        sla_breached: 'A response or resolution target passed (SLA extension).',
    },
    form: {
        unavailable:
            'Not delivered while the {extension} extension is not active.',
        steps: {
            address: 'Address',
            events: 'Events',
            summary: 'Summary',
        },
        stepOf: 'Step {current} of {total}',
        next: 'Continue',
        back: 'Back',
        create: 'Add endpoint',
        save: 'Save changes',
        urlErrors: {
            empty: 'Enter the URL that receives the events.',
            invalid:
                'Enter a full URL, such as https://example.com/hooks/messora.',
            scheme: 'The URL must start with https://.',
            credentials:
                'Remove the user name and password from the URL; verify requests with the signature instead.',
        },
        insecure:
            'Use HTTPS. Plain http:// addresses work only on development installations and are refused in production.',
        privateNetwork:
            'This address is on a private network. Messora does not deliver there unless your operator allowlists the network (WEBHOOK_ALLOWED_CIDRS).',
        urlHint:
            'Messora sends a signed POST request to this URL for every event.',
        descriptionHint: 'Only for you: shown in the endpoint list.',
        search: 'Search events',
        selectAll: 'Select all',
        selectedCount: '{count} event selected|{count} events selected',
        groupCount: '{selected}/{total}',
        noMatch: 'No event matches “{query}”.',
        noneSelected: 'Choose at least one event.',
        example: 'Example payload',
        hideExample: 'Hide example',
        examplePayloadOf: 'Example payload of {type}',
        copy: 'Copy',
        copied: 'Copied',
        summaryTitle: 'Check and confirm',
        summaryUrl: 'URL',
        summaryDescription: 'Description',
        summaryNoDescription: 'No description',
        summaryEvents: 'Events',
        activeHint:
            'Inactive endpoints keep their settings but receive no events.',
        createdTitle: 'Endpoint added',
        createdBody:
            'Copy the signing secret, then send a test event to check your receiver.',
        editSecret:
            'The signing secret is not shown again. Rotate it to get a new one.',
        rotate: 'Rotate secret…',
        unsaved: 'You have unsaved changes.',
    },
    test: {
        title: 'Test delivery',
        intro: 'Sends a webhook.test event to this endpoint only (also when it is inactive) and shows your receiver’s answer.',
        send: 'Send test',
        sending: 'Waiting for your receiver…',
        again: 'Send again',
        ok: 'Your receiver answered',
        failed: 'The delivery failed',
        retrying: 'The delivery failed and will be retried',
        timeout:
            'No answer yet. The delivery is still queued; check the delivery log in a moment.',
        status: 'Status',
        latency: 'Latency',
        body: 'Response body',
        error: 'Error',
        noBody: 'Empty response body',
    },
    saved: 'Webhook saved.',
    enabled: 'Webhook enabled.',
    disabledToast: 'Webhook disabled.',
    deleted: 'Webhook deleted.',
    testQueued:
        'Test event queued. It appears in the delivery log in a moment.',
    redeliveryQueued: 'Delivery queued again.',
};
export default webhooks;
