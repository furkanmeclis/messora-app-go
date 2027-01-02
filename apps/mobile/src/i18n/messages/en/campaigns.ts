const campaigns = {
    title: 'Campaigns',
    create: 'New campaign',
    filter: 'Status',
    emptyTitle: 'No campaigns yet',
    emptyBody: 'Send an approved template to a tag, group or segment.',
    emptyFiltered: 'Nothing here for this filter',
    selectOne: 'Select a campaign to see its progress.',
    search: 'Search campaigns',
    noResults: 'No campaign matches the search.',
    open: 'Open',
    more: 'Campaign actions',
    status: {
        draft: 'Draft',
        scheduled: 'Scheduled',
        preparing: 'Preparing',
        running: 'Sending',
        paused: 'Paused',
        paused_limit: 'Waiting for the limit',
        completed: 'Completed',
        cancelled: 'Cancelled',
        failed: 'Failed',
    },
    resends: {
        status: 'Sent, resends waiting',
        count: '{count} person is tried again later|{count} people are tried again later',
        next: 'next try {at}',
        why: 'Meta limits how many marketing messages a person gets. These people are sent the message again by itself.',
        plan: {
            title: 'People Meta puts off',
            intro: 'Meta limits how many marketing messages a person gets and puts some messages off. When should these people be tried again?',
            auto: 'Automatically',
            autoHint: '24 hours after they were put off',
            at: 'Choose a date and time',
            atHint: '24 hours later at the earliest',
            off: 'Do not try again',
            offHint: 'The campaign ends when its sending is over',
            when: 'Next try',
            attempts: 'How many more tries at most?',
            attemptsValue: '{count} try|{count} tries',
            attemptsHint:
                'If Meta puts them off again, the second try follows a day later.',
            until: 'Last date',
            untilHint:
                'After this date nobody gets a message from this campaign, not even people still waiting for their first one.',
            rules: 'Quiet hours, consent and sending limits apply to the later tries too.',
            sumAuto:
                'Tried again automatically 24 hours after they were put off',
            sumAt: 'Next try {at}',
            sumOff: 'Not tried again',
            sumAttempts: 'at most {count} more try|at most {count} more tries',
            sumUntil: 'last date {at}',
            change: 'Change the plan',
            dialogTitle: 'Plan the later tries',
            save: 'Save the plan',
            saved: 'Plan saved.',
            ended: 'The campaign has ended.',
            endNow: 'End the campaign',
            offEnds:
                '{count} person is not tried again and the campaign ends at once.|{count} people are not tried again and the campaign ends at once.',
            offLater:
                'People who were put off are not tried again. The campaign ends once everybody else was sent the message.',
            eAt: 'Choose a time at least 24 hours and at most 30 days ahead.',
            eUntil: 'The last date must be after the next try and at most 31 days ahead.',
        },
    },
    rowProgress: '{done} of {total} handled',
    recipients: '{count} recipient|{count} recipients',
    scheduledFor: 'Starts {when}',
    eta: 'About {time} left',
    rate: '{rate} messages/s',
    units: {
        h: 'h',
        min: 'min',
        s: 's',
    },
    live: 'Live',
    progress: 'Progress',
    stats: {
        total: 'Recipients',
        sent: 'Sent',
        delivered: 'Delivered',
        read: 'Read',
        failed: 'Failed',
        skipped: 'Skipped',
        pending: 'Pending',
        replied: 'Replied',
    },
    suggested: {
        viaApi: 'Created via the API',
        viaKey: 'Created via the API: {key}',
        at: 'Suggested start: {date}',
        hint: 'The campaign does not start by itself at this time. Check it, then schedule it or start it now.',
        passed: 'The suggested start has passed: {date}',
        passedHint: 'Choose a new time or start it now.',
        chosen: 'The suggested time is chosen ({date}). You can change it.',
    },
    details: 'Details',
    template: 'Template',
    number: 'Sending number',
    audience: 'Audience',
    audienceAll: 'All contacts',
    audienceTag: 'Tag',
    audienceGroup: 'Group',
    audienceSegment: 'Segment',
    audienceContacts: 'Selected contacts',
    audiencePrevious: 'Not reached by an earlier campaign',
    createdAt: 'Created',
    startedAt: 'Started',
    finishedAt: 'Finished',
    endedLastDate:
        'The campaign’s last date has passed. People whose turn had not come by then did not get it.',
    endedOffer:
        'The offer ended before the campaign finished, so the remaining people did not get it.',
    endedDisconnected:
        'The campaign’s time ran out while WhatsApp was disconnected. The offer had ended, so the remaining people did not get it.',
    pausedReason: {
        iys_unavailable: 'İYS could not be reached',
        manual: 'Paused by a teammate.',
        messaging_limit:
            'Waiting for the messaging limit; it resumes by itself.',
        offer_expired: 'The linked offer has ended.',
        channel_disconnected:
            'WhatsApp was disconnected. It goes on by itself to the remaining people once the account is connected again.',
        template_category_changed:
            'Meta changed the template’s category; waiting for your approval.',
        template_category_unverified:
            'The template’s category could not be read from Meta.',
        template_unavailable:
            'WhatsApp is connected again, but the template is missing there or not approved.',
        system: 'Paused by Messora.',
        spam_protection:
            'Paused by campaign protection (spam and quality signals).',
        quiet_hours: 'Waiting for the quiet hours to end; resumes by itself.',
        contact_limit:
            'The workspace’s contact limit is full and everyone left is new. It does not continue by itself: resume it once there is room, or cancel it and create a new campaign with an audience without new people.',
        subscription_read_only: 'The workspace is read-only.',
        message_balance:
            'Paused by the former message balance check; you can resume it.',
        other: 'Paused: {reason}',
    },
    buttons: {
        title: 'Button automations',
        question: 'Run them for this campaign?',
        yes: 'Yes, run them',
        no: 'No',
        noneCanRun:
            'These automations cannot run. The campaign is still sent, and taps arrive in the inbox.',
        unread: 'The buttons’ automations could not be read. If you start now, they will not run for this campaign.',
        results: 'Buttons',
        resultsOn:
            'The first tap on a button starts its automation once per person.',
        resultsOff:
            'Button automations are off for this campaign; taps are still counted.',
        missing: 'Choose whether they run.',
        started: '{name}: started {count} times',
        state: {
            inactive: 'The automation is off: it will not run until it is on',
            deleted: 'The automation was deleted: it will not run',
            button_missing: 'The template no longer has this button',
        },
    },
    category: {
        title: 'Meta changed the template’s category',
        moved: 'Category: {from} → {to}',
        cost: 'Estimated cost: {from} → {to}',
        spent: 'Cost so far: {amount}',
        remaining: 'People left: {count}',
        eligible: 'Can be sent to in this category: {count}',
        remainingCost: 'Estimated cost of the rest: {from} → {to}',
        noCost: 'cannot be estimated',
        confirm: 'Send as {category}',
        marketingRules:
            'If it goes on as marketing, marketing consent and İYS are checked again for everybody left; people without consent get nothing.',
    },
    resumesAt: 'Resumes {when}',
    actions: {
        start: 'Start',
        pause: 'Pause',
        resume: 'Resume',
        cancel: 'Cancel campaign',
        delete: 'Delete',
    },
    confirm: {
        startTitle: 'Start the campaign?',
        startBody:
            '{count} recipients get the message right away. You can pause or cancel while it runs, but sent messages cannot be taken back.',
        cancelTitle: 'Cancel the campaign?',
        cancelBody:
            'Recipients that have not been sent to yet are dropped. This cannot be undone.',
        deleteTitle: 'Delete the campaign?',
        deleteBody: 'Its statistics are deleted too.',
        startBodyAll:
            'The whole audience gets the message right away. You can pause or cancel while it runs, but sent messages cannot be taken back.',
    },
    done: {
        start: 'Campaign started',
        pause: 'Campaign paused',
        resume: 'Campaign resumed',
        cancel: 'Campaign cancelled',
        delete: 'Campaign deleted',
    },
    readOnly:
        'The workspace is read-only for now: campaigns cannot be started or resumed.',
    showAnalytics: 'Analytics',
    wizard: {
        iys: {
            title: 'İYS (Turkish numbers)',
            counts: '{inScope} Turkish (+90) numbers; {unconsented} without recorded marketing consent.',
            consentedOnly: 'Send only to people who consented',
            consentedOnlyHint:
                'Turkish numbers without recorded consent are skipped; everyone else gets the message.',
            gateTitle: 'İYS rule for Turkish numbers',
            gateBody:
                'Marketing templates go to Turkish (+90) numbers only with the İYS extension or recorded consent. Your business stays responsible for the consent of the people you write to.',
            openMarket: 'Open İYS in the Market',
            consentedOnlySet:
                'Only people who consented get this campaign. Start it again.',
            checked:
                'İYS: {ret} refused, {unknown} without a record, {unavailable} checked at the start.',
        },
        title: 'New campaign',
        next: 'Next',
        startShort: 'Start',
        scheduleShort: 'Schedule',
        sendLater: 'Send later',
        steps: {
            basics: 'Basics',
            audience: 'Audience',
            template: 'Template',
            variables: 'Variables',
            review: 'Review and send',
        },
        name: 'Campaign name',
        namePlaceholder: 'Winter sale',
        number: 'Send from',
        noNumbers:
            'No phone number is connected. Connect one in the web panel.',
        audienceKind: 'Who receives it',
        preview: 'Preview',
        when: 'When',
        inAnHour: 'Within an hour',
        tomorrowMorning: 'Tomorrow 09:00',
        eligible: 'Will receive',
        estimate: 'Estimated duration',
        finishAt: 'Finishes around {when}',
        checking: 'Checking the audience…',
        saveDraft: 'Save as draft',
        schedule: 'Schedule campaign',
        missing: {
            resendAt:
                'Choose a time at least 24 hours and at most 30 days ahead.',
            resendUntil:
                'The last date must be after the next try and at most 31 days ahead.',
            name: 'Give the campaign a name.',
            number: 'Choose the sending number.',
            audience: 'Choose who receives it.',
            template: 'Choose a template.',
            values: 'Choose a field or type a text.',
            schedule: 'Choose a time in the future.',
            classes: 'Choose at least one reason.',
            notApproved:
                'Meta has not approved this template. Choose another one.',
            file: 'Choose the file.',
            location: 'Enter the latitude and longitude.',
            expiration: 'The offer has to end after the campaign starts.',
        },
        reason: {
            iys_required: 'No consent; İYS required',
            iys_ret: 'Refused in İYS',
            iys_unknown: 'No record in İYS',
            iys_unavailable: 'İYS not reachable',
            iys_no_consent: 'Not consented',
            opted_out: 'Opted out',
            meta_marketing_stopped: 'Stopped marketing in WhatsApp',
            undeliverable: 'Undeliverable number',
            opt_out_requested: 'Asked to stop',
            consent_unknown: 'No recorded consent',
            replied_after_opt_out: 'Wrote again after opting out',
            authentication_needs_phone: 'One-time codes need a phone number',
            no_whatsapp_id: 'No way to write to them on WhatsApp',
        },
        kinds: {
            segment: 'A segment',
            group: 'A group',
            tag: 'A tag',
            all: 'All contacts',
            previous: 'Not reached before',
        },
        stepHints: {
            basics: 'Name the campaign and choose the number it is sent from.',
            audience:
                'Who receives the campaign. Opted-out contacts are always skipped.',
            template:
                'Choose what you send. Meta has to approve a template first.',
            variables:
                'Choose what stands in each variable. The preview shows a real contact of your audience.',
            review: 'Check everything, then save as draft, start now or schedule.',
        },
        kindHints: {
            segment: 'Contacts that match saved rules, always up to date',
            group: 'A list of contacts you put together',
            tag: 'Everyone who has a certain tag',
            all: 'Everyone who has not opted out',
            previous: 'Try again with the people an ended campaign missed',
        },
        none: {
            segment: 'No segments yet.',
            group: 'No groups yet.',
            tag: 'No tags yet.',
        },
        noMatch: 'Nothing matches the search.',
        showAll: 'Show all ({count})',
        aboutContacts: 'About {count} contacts',
        skipsNote:
            'Duplicates and contacts without consent are skipped when the campaign starts.',
        nameHint: 'Only your team sees it.',
        continueTo: 'Continue: {step}',
        previewFor: 'Preview for {name}',
        previewNext: 'Show another contact',
        previewLoading: 'Finding a contact of your audience…',
        previewNobody:
            'There is no contact of this audience to show, so fields stay empty.',
        forecast: 'Before you send',
        ofTotal: 'of {total} contacts in the audience',
        newContacts:
            'New contacts in this audience: {count}. They do not count towards your workspace’s contacts yet and will once you write to them (now {used} of {limit}).',
        overContactLimit:
            'This campaign goes over your workspace’s contact limit: the limit is {limit}, {used} are used, and {count} people in it are new. Narrow the audience or ask a workspace owner to make room.',
        nobody: 'Nobody in this audience can receive it.',
        blockedTitle: '{count} contacts are left out',
        warnedTitle: '{count} of them have no recorded consent',
        sendNow: 'Send now',
        sendNowHint: 'Starts as soon as you confirm',
        sendLaterHint: 'Starts by itself at the time you choose',
        summary: 'Your choices',
        cannotStart:
            'You can save the draft; someone allowed to start campaigns sends it.',
        notSaved: 'The campaign was not saved',
        draftSaved: 'Draft saved',
        scheduled: 'Campaign scheduled',
        startCampaign: 'Start campaign',
    },
    analytics: {
        title: 'Analytics',
        pick: 'Showing',
        pickTitle: 'What to look at',
        noCampaigns: 'Analytics appear here once a campaign has been sent.',
        reactions: 'Reactions',
        breakdown: 'Results by group',
        dimension: {
            tag: 'Tag',
            group: 'Group',
            segment: 'Segment',
            contact_type: 'Contact type',
        },
        noBreakdown: 'No data for this breakdown.',
        forecast: 'Forecast vs actual',
        forecastValue: 'Forecast {forecast} · actual {actual}',
        provisional: 'Still running: the numbers are provisional.',
        quality: 'Quality at Meta',
        metric: {
            eligible: 'Eligible',
            sent: 'Sent',
            delivered: 'Delivered',
            read: 'Read',
            replied: 'Replied',
            positive: 'Positive',
            negative: 'Negative',
            neutral: 'Neutral',
            opted_out: 'Opted out',
        },
        all: 'All campaigns',
        allHint: 'Everything you sent in a period',
        period: 'Period',
        days: '{count} day|{count} days',
        partOf: '{part} of {whole}',
        nothingInPeriod: 'No campaign started in this period.',
        nothingSent: 'Nothing sent yet',
        comeBack: 'The numbers appear here as soon as messages go out.',
        capped: 'Only the {count} most recently created campaigns are included.',
        sentMessages: 'Messages sent: {count}',
        byStartDay:
            'By the day the campaign started. Touch a column to see its number.',
        byStartWeek:
            'By the week the campaign started. Touch a column to see its number.',
        inPeriod: '{count} campaign|{count} campaigns',
        summary: '{sent} sent to {recipients} recipients · {failed} failed',
        overTime: 'When it happened',
        touchHint: 'Touch a column to see its number.',
        activity: {
            measures: 'Measures',
            range: 'Period',
            ranges: {
                first_hour: 'First hour',
                first_day: 'First 24 hours',
                all: 'All',
                custom: 'Custom',
            },
            interval: 'Interval',
            auto: 'Automatic',
            autoNow: 'Automatic ({interval})',
            intervals: {
                '1m': '1 minute',
                '5m': '5 minutes',
                '10m': '10 minutes',
                '30m': '30 minutes',
                '1h': '1 hour',
                '1d': '1 day',
            },
            every: {
                '1m': 'Minute by minute',
                '5m': 'Every 5 minutes',
                '10m': 'Every 10 minutes',
                '30m': 'Every 30 minutes',
                '1h': 'Hour by hour',
                '1d': 'Day by day',
            },
            cumulative: 'Cumulative',
            from: 'From',
            to: 'To',
            apply: 'Show',
            endFirst: 'The end must be after the start.',
            tooLong: 'A period has at most 366 days.',
            outside: 'Outside this period: {list}',
            zone: 'Times are in the workspace’s time zone, {zone}.',
            touch: 'Touch the chart to see the numbers of an interval.',
        },
        reactionsHint:
            'From the template’s buttons as you labelled them, or labels set by hand.',
        noGroup: 'None',
        cost: 'Cost',
        aiCost: 'Ora cost',
        costHint: 'Estimated from Meta’s price list. Meta’s invoice decides.',
        qualityHint:
            'Low quality can lower your sending limit or pause the template.',
        aiCredits: '{credits} Ora credits',
    },
    unreached: {
        temporary: 'Temporary error',
        rejected_by_meta: 'Rejected by Meta',
        ecosystem_limit: 'Meta’s per-user marketing limit',
        undeliverable: 'Undeliverable number',
        permanent: 'Permanent error',
        never_sent: 'Never sent / cancelled',
        user_stopped_marketing: 'Stopped marketing in WhatsApp',
        blocked_by_consent: 'Blocked by consent',
    },
    unreachedHint: {
        temporary:
            'Meta kept returning temporary errors; trying again later often works.',
        rejected_by_meta:
            'Meta refused the message (e.g. template or number problem at that time).',
        ecosystem_limit:
            'Meta held the marketing message back for this customer (131049). Wait at least a day.',
        undeliverable:
            'Meta could not deliver to the number (131026). Usually pointless to try again.',
        permanent:
            'Account, payload or missing variable problem on our side; fix it before retrying.',
        never_sent:
            'The campaign was cancelled or stopped before these were sent.',
        user_stopped_marketing:
            'The customer stopped marketing from you in WhatsApp — cannot be targeted.',
        blocked_by_consent:
            'Consent rules block these customers — cannot be targeted.',
    },
    previous: {
        classes: 'Who to target again',
        none: 'No finished campaigns yet.',
        hardBlocks:
            'Contacts who stopped your marketing in WhatsApp or did not consent are never included.',
    },
    forecast: {
        cost: 'Estimated Meta cost',
        noCapacity: 'No capacity on the number right now.',
        failed: 'The forecast could not be calculated.',
        loading: 'Calculating the forecast…',
        windows:
            '{remaining} more new customers can be messaged today: sending needs {windows} 24-hour windows.',
        rates: 'Expected performance',
        free: '{count} free of charge',
        notInRateCard: '{count} without a known price (not included)',
        costHint:
            'An estimate from the recipients’ countries, the template’s category and Meta’s price list.',
        basedOn:
            'Based on {count} completed campaign of yours.|Based on {count} completed campaigns of yours.',
    },
    failures: {
        '130472':
            'Not delivered: the person is part of a Meta experiment on marketing messages.',
        '131026':
            'Not delivered: the number may not be on WhatsApp or cannot receive messages.',

        '131037':
            'Not sent: Meta has not approved the number’s display name. See its status in WhatsApp Manager under Account tools, Phone numbers.',
        '131047':
            'The 24-hour reply window has closed. Send a template to write again.',
        '131048':
            'Meta limited how much this number may send. Meta says this can happen when earlier messages were blocked or flagged as spam.',
        '131049':
            'Meta did not deliver this because the person received many marketing messages.',
        '131050': 'The person turned off marketing messages in WhatsApp.',
        '131051': 'This message type is not supported.',
        '131053':
            'The media could not be uploaded. Check the file type and size.',
        '131056':
            'Too many messages to this person in a short time. Try again shortly.',
        '131062':
            'WhatsApp does not accept this type of message for people who hide their phone number. Send another type of message.',
        '132000':
            'The number of template variables does not match the values sent.',
        '132001':
            'The template does not exist in this language or is not approved yet.',
        '132015': 'Meta paused the template because of low quality.',
        '132016':
            'Meta turned the template off for good because of low quality.',
        CONTACT_NOT_REACHABLE:
            'This person hides their phone number and cannot be reached from this WhatsApp number yet. Wait until they write to it, or send from the number they wrote to.',
        TEMPLATE_NEEDS_PHONE:
            'One-time code templates can only be sent to a phone number, and this person hides theirs. Use another type of template.',
    },
    filters: {
        all: 'All',
        ongoing: 'Ongoing',
        scheduled: 'Scheduled',
        draft: 'Drafts',
        completed: 'Completed',
        stopped: 'Cancelled or failed',
    },
    endedOn: 'Ended {when}',
    startedOn: 'Started {when}',
    createdOn: 'Created {when}',
    failedCount: '{count} message failed|{count} messages failed',
    results: 'Results',
    shareOf: {
        sent: 'Share of the recipients who may get it',
        delivered: 'Share of the sent messages',
        read: 'Share of the delivered messages; people can turn read receipts off',
        replied: 'Share of the delivered messages',
        failed: 'Share of the recipients who may get it',
    },
    analyticsHint: 'By hour, reactions, cost and groups',
    draftHint: 'A draft: nothing has been sent yet.',
    lastErrorTitle: 'Sending ran into a problem',
    deleteCampaign: 'Delete campaign',
    message: 'Message',
    messageFor: 'As {name} sees it',
    templateGone:
        'The template is no longer there, so the message cannot be shown.',
    unreachedTitle: 'Not reached: {count}',
    unreachedOther: 'Not delivered',
    failedPeople: 'Failed messages',
    health: {
        title: 'Sending health',
        footer: 'Meta does not tell which customer blocked or reported the business. These are the signals it gives.',
        stoppedTitle: 'A danger sign stopped this campaign',
        stoppedWarning: 'Stopped because Meta put off many messages',
        runningTitle: 'Meta is putting off many messages',
        running: 'The campaign goes on; this is only a warning.',
        rules: {
            error_131048:
                'Meta limited how much this number may send (131048). Meta says this can happen when earlier messages were blocked or flagged as spam.',
            account_restriction: 'Meta restricted the account ({event}).',
            deferred_rate:
                'Meta put off {count} of the last {attempts} people to a later day (131049): {rate}, threshold {threshold}.',
            deferred_rate_all:
                'Meta put off {count} of the {attempts} people since sending started or was resumed to a later day (131049): {rate}, threshold {threshold}.',
            ecosystem_rate:
                '{rate} of the last {attempts} messages were put off by Meta or went to people who had turned marketing off (131049 and 131050 together, a former rule; threshold {threshold}).',
            opt_out_rate:
                '{count} of the last {attempts} people opted out after this campaign: {rate}, threshold {threshold}.',
            opt_out_rate_all:
                '{count} of the {attempts} people since sending started or was resumed opted out after this campaign: {rate}, threshold {threshold}.',
            number_quality: 'The number’s quality is {quality}.',
            number_quality_fell:
                'The number’s quality fell from {from} to {quality} during the campaign.',
            template_paused: 'Meta stopped the template (status: {status}).',
            template_quality: 'The template’s quality is {quality}.',
            template_quality_fell:
                'The template’s quality fell from {from} to {quality} during the campaign.',
        },
        advice: {
            error_131048:
                'Do not go on right away. Check the audience and the text, write only to people who expect your messages, and start again with a small group.',
            account_restriction:
                'Open WhatsApp Manager first, see what is restricted and settle it there.',
            deferred_rate:
                'This is not a penalty: Meta limits how much marketing one person gets, and the share differs from list to list. Messora tries these people again after at least 24 hours.',
            opt_out_rate:
                'Look at who you write to, how often and with what text before you go on.',
            number_quality:
                'Wait until the quality recovers. Meta looks at the last 7 days, the latest ones most.',
            template_paused:
                'Meta does not send this template now. Wait until it is active again, or make a new campaign with another template.',
            template_quality:
                'Improve the text or choose another template before you go on.',
        },
        resumeTitle: 'Resume despite the danger sign?',
        resumeBody:
            'A danger sign stopped this campaign. Going on without fixing the cause can lower the number’s quality or get the account restricted.',
        signals: {
            spam_limit: 'Sending limited by Meta (131048)',
            account_restriction: 'Account restriction',
            template_status: 'Template status',
            number_quality: 'Number quality',
            template_quality: 'Template quality',
            opt_out: 'Opted out after this campaign',
            deferred: 'Put off by Meta (131049)',
            marketing_off: 'Had turned marketing off before (131050)',
        },
        levels: {
            ok: 'Fine',
            warning: 'Warning',
            danger: 'Danger',
            unknown: 'Not known',
        },
        ofPeople: '{count} of {attempts} people',
        none: 'None',
        history:
            'This campaign {rate}, your {campaigns} earlier campaigns together {average}.',
        noHistory:
            'Not enough earlier campaigns to compare with: it takes {needed} finished ones of this template category with at least 50 people each; there are {campaigns}.',
    },
};
export default campaigns;
