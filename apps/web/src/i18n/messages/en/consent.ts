const consent = {
    statuses: {
        opted_in: 'Opted in',
        unknown: 'Unknown',
        opt_out_requested: 'Opt-out requested',
        opted_out: 'Opted out',
        resubscribed: 'Resubscribed',
    },
    categories: {
        marketing: 'Marketing',
        service: 'Service',
        all: 'Both',
    },
    categoryHints: {
        marketing: 'Campaigns, offers and other marketing templates.',
        service:
            'Utility and authentication templates, such as order updates and codes.',
        all: 'Marketing and service at once.',
    },
    flags: {
        metaStopped: 'Stopped in WhatsApp',
        metaStoppedHint:
            'The customer chose “Stop” for your marketing messages in WhatsApp. Marketing stays blocked until they choose “Resume” there.',
        undeliverable: 'Undeliverable',
        undeliverableHint:
            'Meta could not deliver to this number. Nothing is sent until the customer writes again.',
        undeliverableCode: 'Meta error {code}',
    },
    reasons: {
        contact_deleted: 'Contact deleted',
        iys_required: 'No consent; İYS required',
        iys_ret: 'Refused in İYS',
        iys_unknown: 'No record in İYS',
        iys_unavailable: 'İYS not reachable',
        iys_no_consent: 'Not consented (consented-only audience)',
        opted_out: 'Opted out',
        meta_marketing_stopped: 'Stopped marketing in WhatsApp',
        undeliverable: 'Undeliverable number',
        opt_out_requested: 'Asked to stop',
        consent_unknown: 'No recorded consent',
        replied_after_opt_out: 'Wrote again after opting out',
        authentication_needs_phone: 'One-time codes need a phone number',
        no_whatsapp_id: 'No way to write to them on WhatsApp',
    },
    reasonHelp: {
        iys_required:
            'A Turkish number without recorded marketing consent, and the platform requires İYS.',
        iys_ret: 'İYS records that this number refused marketing messages.',
        iys_unknown:
            'İYS has no record for the number; it is sent with a warning.',
        iys_unavailable:
            'İYS could not be asked; the campaign waits instead of sending.',
        iys_no_consent:
            'The campaign goes only to people who consented, and this Turkish number has no recorded consent.',
        opted_out: 'They opted out of this kind of message.',
        meta_marketing_stopped:
            'They turned off your marketing messages in WhatsApp.',
        undeliverable:
            'Meta could not deliver to the number; it is reachable again once the customer writes.',
        opt_out_requested:
            'They asked to stop. Marketing waits until an agent confirms the opt-out or clears the request.',
        consent_unknown: 'There is no record that they agreed to marketing.',
        replied_after_opt_out:
            'They opted out but wrote again, so a reply in that conversation is allowed.',
        authentication_needs_phone:
            'One-time code templates go to phone numbers only, and these people hide theirs in WhatsApp.',
        no_whatsapp_id:
            'They have no phone number, and WhatsApp has not given this number a way to write to them. That changes once they write to it.',
    },
    events: {
        opt_in: 'Opted in',
        opt_out: 'Opted out',
        opt_out_requested: 'Asked to stop',
        resubscribed: 'Resubscribed',
        unknown: 'Set to unknown',
        meta_marketing_stopped: 'Stopped marketing in WhatsApp',
        meta_marketing_resumed: 'Resumed marketing in WhatsApp',
        undeliverable: 'Marked undeliverable by Meta',
        deliverable: 'Reachable again',
    },
    sources: {
        manual: 'by hand',
        bulk: 'bulk action',
        api: 'API',
        import: 'import',
        keyword: 'keyword in a message',
        meta_user_preferences: 'WhatsApp setting',
        imported_from_phone: 'import from the phone',
        meta_error: 'Meta error',
        automation: 'automation',
        inbound: 'customer message',
    },
    card: {
        title: 'Subscription & consent',
        description:
            'Marketing templates need marketing consent; utility and authentication templates need service consent.',
        change: 'Change consent',
        confirmOptOut: 'Confirm opt-out',
        clearRequest: 'Keep subscribed',
        requestPending:
            'They asked to stop receiving messages. Marketing is paused until you confirm the opt-out or clear the request.',
        updated: 'updated {time}',
        reason: 'Reason: {reason}',
    },
    dialog: {
        title: 'Change consent',
        description:
            'Each change is kept in the consent history with your name and reason.',
        category: 'Category',
        status: 'New status',
        reason: 'Reason',
        reasonPlaceholder: 'e.g. Asked by phone to stop offers',
        reasonRequired: 'Write why the contact opted out.',
        hardNote:
            'A customer who stopped marketing in WhatsApp, or a number Meta cannot deliver to, stays blocked whatever is chosen here.',
        save: 'Save',
        saved: 'Consent updated.',
        permission: 'How did they give permission?',
        permissionPlaceholder: 'e.g. Asked for offers in the shop',
        permissionRequired:
            'This person had refused messages. Write how they gave permission now.',
    },
    history: {
        title: 'Consent history',
        empty: 'No consent changes yet.',
        emptyRecorded:
            'There is no history entry for the current status; the contact may have been imported from a phone, for example.',
        loadFailed: 'The consent history could not be loaded.',
        by: 'by {name}',
        automatic: 'automatically',
        via: 'via {source}',
        both: 'both',
    },
    filters: {
        marketing: 'Marketing consent',
        service: 'Service consent',
        reachability: 'Reachability',
    },
    preflight: {
        title: 'Who receives this message',
        checking: 'Checking consent for the audience…',
        failed: 'Consent could not be checked: {message}',
        audience: 'Your audience has {n} person|Your audience has {n} people',
        refused: '; {n} said they don’t want messages.',
        blockedOnly: '; {n} can’t receive this message.',
        allClear: '; all of them can receive this message.',
        eligible: '{n} will receive it',
        eligibleWarned: '{n} will receive it, {warned} of them with a warning',
        blocked: 'Not sent ({n})',
        warned: 'Sent with a warning ({n})',
        hard: 'Always blocked',
        category: {
            marketing:
                'This is a marketing template: it goes to people who gave marketing consent, never to those who refused.',
            utility:
                'This is a utility template: people who refused service messages do not get it; marketing consent does not matter.',
            authentication:
                'This is an authentication template: people who refused service messages do not get it; marketing consent does not matter.',
        },
        hardNote:
            'Opted-out contacts, customers who stopped your marketing in WhatsApp and undeliverable numbers can never be sent to: no setting, API call or automation overrides this.',
        unknownChoice: {
            title: 'Who gets this marketing message?',
            only: 'Only people who gave consent',
            onlyHint: 'Recommended. Everyone else in the audience is left out.',
            include:
                'Also {n} person whose consent is unknown|Also {n} people whose consent is unknown',
            includeHint:
                'Nothing shows that they agreed to marketing. Write to them only if you have their consent elsewhere.',
            blocked:
                'Your consent settings never allow marketing to people whose consent is unknown.',
            confirm:
                'This includes {n} person whose marketing consent is unknown.|This includes {n} people whose marketing consent is unknown.',
        },
        changePolicy: 'Change in consent settings',
        newContacts:
            'New contacts in this audience: {n}. They do not count towards your plan yet and will once you write to them (now {used} of {limit}).',
        overContactLimit:
            'This campaign goes over your plan’s contact limit: the limit is {limit}, {used} are used, and {n} people in it are new. Narrow the audience or upgrade your plan to start it.',
        noneEligible: 'Nobody in this audience can receive this template.',
    },
    settings: {
        tab: 'Subscription & consent',
        hardTitle: 'Always blocked',
        hardBody:
            'Contacts who opted out of a category, customers who stopped your marketing in WhatsApp and numbers Meta could not deliver to never receive those messages. Settings, the API and automations cannot override this.',
        unknownTitle: 'Marketing without recorded consent',
        unknownDescription:
            'Contacts added by hand, imported or who wrote first often have no recorded marketing consent.',
        unknown: {
            allow: 'Only by deliberate choice',
            allowHint:
                'Campaigns and automations leave them out unless somebody includes them on purpose; a campaign shows how many they are.',
            block: 'Never',
            blockHint:
                'Only contacts who opted in or resubscribed receive marketing.',
        },
        steps: {
            who: {
                title: 'Who gets marketing messages?',
                description:
                    'People who agreed do, people who opted out do not. You decide about those with no recorded consent.',
            },
            stop: {
                title: 'How does a customer stop them?',
                description:
                    'By writing to you. Exact words work at once; your team confirms unclear phrases.',
            },
            back: {
                title: 'How do they come back?',
                description:
                    'A customer who opted out subscribes again by writing one of these words.',
            },
            reply: {
                title: 'What are they answered?',
                description:
                    'The automatic reply that confirms they left or came back.',
            },
        },
        keywordsDescription:
            'Messages from customers are checked against these lists. Upper and lower case and accents are ignored; up to 50 entries per list.',
        stop: 'Stop words',
        stopHint:
            'A message that is exactly one of these opts the contact out of marketing at once.',
        request: 'Opt-out request phrases',
        requestHint:
            'A message containing one of these is flagged for an agent to confirm; marketing pauses meanwhile. Common wordings such as “don’t message me” are recognised in six languages without adding them.',
        resume: 'Resubscribe words',
        resumeHint:
            'A message that is exactly one of these subscribes the contact to marketing again.',
        confirm: 'Reply with a confirmation',
        confirmHint:
            'After a stop or resubscribe word, the contact gets this reply in your company’s language.',
        stopMessage: 'After a stop word',
        resumeMessage: 'After a resubscribe word',
        saved: 'Consent settings saved.',
    },
    notification: {
        optOutRequested: 'A customer asked to stop receiving messages.',
        open: 'Open conversation',
    },
    statusHints: {
        opt_out_requested:
            'They asked to stop and nobody has confirmed it yet. No marketing is sent meanwhile.',
        opted_out: 'Final: no messages of this category are sent.',
    },
};

export default consent;
