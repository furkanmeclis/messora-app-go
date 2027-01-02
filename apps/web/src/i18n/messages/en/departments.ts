const departments = {
    title: 'Departments',
    description:
        'Route every conversation to the right team, transfer between them and see who is available.',
    new: 'New department',
    setupTitle: 'Set up Departments',
    setupHint:
        'Departments start working once the setup is finished: until then the inbox works as before.',
    openSetup: 'Open the setup',
    notInstalled:
        'Install the Departments extension in the Market to use departments.',
    openMarket: 'Open the Market',
    active: 'Active',
    archived: 'Archived',
    isDefault: 'Default',
    members: '{count} members',
    noDepartments: 'No departments yet.',
    fields: {
        name: 'Name',
        code: 'Code',
        codeHint:
            'Lower-case letters, digits, "-" and "_"; used in rules, mentions (@code) and the API.',
        description: 'Description',
        descriptionHint:
            'What the department handles. Ora routing reads it to choose a department.',
        assignmentMode: 'Assignment',
        memberCap: 'Open conversations per member',
        memberCapHint: 'Empty: no limit.',
        businessHours: 'Business hours',
        businessHoursHint:
            'SLA targets count only in these hours. Empty: around the clock.',
        reopenRule: 'When a closed conversation is reopened',
        reopenDays: 'Days',
        aiProfile: 'Ora profile',
        aiProfileNone: 'The number’s profile',
    },
    assignment: {
        pool: 'Shared pool (members take conversations)',
        round_robin: 'Round robin',
        least_busy: 'Least busy',
    },
    reopen: {
        same: 'It stays in the same department',
        window: 'Same department within the days below, then routing',
        reroute: 'It goes through routing again',
    },
    hours: {
        days: {
            mon: 'Monday',
            tue: 'Tuesday',
            wed: 'Wednesday',
            thu: 'Thursday',
            fri: 'Friday',
            sat: 'Saturday',
            sun: 'Sunday',
        },
        closed: 'Closed',
        addSpan: 'Add hours',
        removeSpan: 'Remove',
        errors: {
            badTime: 'Use HH:MM times.',
            endBeforeStart: 'Each span ends after it starts.',
            tooManySpans: 'At most 3 spans a day.',
            overlap: 'The spans of a day overlap.',
        },
        always: 'Around the clock',
    },
    roles: {
        member: 'Member',
        lead: 'Lead',
    },
    membersTitle: 'Members',
    membersHint:
        'Members see and answer the department’s conversations; leads also manage it and hear of transfers.',
    addMember: 'Add a member',
    removeMember: 'Remove',
    saved: 'Department saved.',
    created: 'Department created.',
    membersSaved: 'Members saved.',
    archive: {
        title: 'Archive',
        action: 'Archive department',
        hint: 'Its open conversations and tickets move to the department you choose; closed ones and reports keep it.',
        target: 'Move open work to',
        targetNone: 'Nothing to move',
        confirm: 'Archive {name}?',
        done: '{name} archived: {conversations} conversations and {tickets} tickets moved.',
        restore: 'Restore',
        restored: 'Department restored.',
        delete: 'Delete',
        deleteHint:
            'Only a department that never held a conversation or ticket can be deleted.',
        deleteConfirm: 'Delete {name} for good?',
        deleted: 'Department deleted.',
        confirmTo:
            'Open conversations and tickets move to {target}; whoever has them keeps them. You can restore the department later, but what moved stays there.',
        confirmEmpty:
            'You have not chosen where open work goes: this only works when nothing is open here. You can restore the department later.',
        chooseTarget:
            'This department still has open work. Choose where it goes in the box next to the button, then archive again.',
    },
    settingsTitle: 'Company settings',
    defaultDepartment: 'Default department',
    defaultHint: 'Conversations no rule places go here.',
    transferVisibility: 'After a transfer',
    visibility: {
        nobody: 'Only the new department sees the conversation',
        transferrer: 'The person who transferred keeps read-only access',
        old_department: 'The old department keeps read-only access',
    },
    settingsSaved: 'Settings saved.',
    routing: {
        title: 'Routing',
        description:
            'A new conversation goes through the enabled methods in order; the first match places it, otherwise the default department takes it.',
        methods: {
            number: 'By the number written to',
            tag: 'By the contact’s tags',
            ai: 'By Ora',
            external: 'By your own system',
        },
        methodHints: {
            number: 'Each of your numbers can lead to a department.',
            tag: 'The first matching tag in the list wins.',
            ai: 'Ora reads the message and the departments’ descriptions.',
            external: 'Your service answers with a department code.',
        },
        aiUnavailable: 'Needs Ora to be on with access to a model.',
        externalSetup: 'Set up your system',
        up: 'Move up',
        down: 'Move down',
        defaultLast: 'Then: the default department',
        numberRules: 'Numbers',
        tagRules: 'Tags',
        addRule: 'Add rule',
        none: '—',
        threshold: 'Ora confidence',
        thresholdHint: 'Below this the next method decides.',
        saved: 'Routing saved.',
        noRules: 'No rules yet: this step places nothing.',
    },
    classifier: {
        title: 'Your own system',
        description:
            'Let your own service choose the department. Example: a customer writes about order 10482, your service looks it up in your ERP and sees that it was returned, and the conversation goes to Returns.',
        setup: 'Setup',
        progress: '{done} of {total} steps done',
        stepDone: 'Done',
        stepOpen: 'To do',
        paused: 'Your service failed {count} times in a row. Routing skips it until {time}.',
        steps: {
            write: 'Write the service',
            address: 'Enter its address',
            secret: 'Create the secret',
            webhook: 'Connect the webhook and the API key',
            test: 'Test it',
            route: 'Switch it on in routing',
        },
        mode: 'When does your service answer?',
        modes: {
            direct: 'At once',
            webhook: 'Later, through the API',
        },
        modeHints: {
            direct: 'Messora asks your service and waits for the answer, 5 seconds at most. The simplest way: choose it if your system can answer right away.',
            webhook:
                'Messora sends a webhook event, and your service sends the answer to the API within 10 to 300 seconds. Choose it if the lookup takes longer.',
        },
        webhookUnavailable: 'Needs the Webhooks and Public API extensions.',
        request: 'What Messora sends',
        requestHint: {
            direct: 'A POST request to your address for every new conversation that reaches this routing step.',
            webhook:
                'The event {event} to your webhook for every new conversation that reaches this routing step.',
        },
        sendPhone: 'Send the phone number',
        sendFields: 'Contact fields to send',
        sendFieldsHint:
            'Field keys, separated by commas. The example below follows your settings.',
        savedWithAddress:
            'These settings are saved together with the address in step 2.',
        exampleRequest: 'Example request',
        exampleEvent: 'Example event',
        fields: {
            messages:
                'Up to {count} of the customer’s messages, oldest first. media_type is filled for files.',
            conversation:
                'The number the customer wrote to, whether the conversation was reopened and when it was last closed.',
            contact:
                'The customer: name, tags, language, phone number and the fields you chose. A field the contact does not have is left out.',
            previous:
                'Up to {count} departments the conversation was in before, latest first.',
            departments:
                'Your active departments. Your answer names one of them.',
            before: 'Answer before this time.',
        },
        signature:
            'Every request carries the header {header}: the time (t) and an HMAC-SHA256 (v1) of the time, a dot and the raw body, made with your secret. The samples check it and refuse requests older than 5 minutes.',
        reply: 'What you answer',
        replyHint: {
            direct: 'Status 200 with this JSON, {size} KB at most.',
            webhook:
                'Send this JSON to the API with your API key. The conversation’s id is in the event.',
        },
        exampleAnswer: 'Example answer',
        answerFields: {
            department: 'Code or id of an active department.',
            assignee:
                'Optional. E-mail address or id of a member of that department; anyone else is ignored.',
            note: 'Optional. A reason of up to {count} characters, kept with the routing record.',
        },
        code: 'Sample service',
        codeHint:
            'Complete and ready to run. It finds the order number in example data; replace that part with your own lookup.',
        codeWebhook:
            'It also answers the test on this page, which asks the address directly.',
        language: 'Programming language',
        start: 'Start it',
        curlRequest: 'Try your service with curl',
        curlAnswer: 'Send the answer with curl',
        address: 'Address',
        addressHint: {
            direct: 'A public HTTPS address. Redirects are not followed.',
            webhook:
                'A public HTTPS address, the same as in your webhook. In this mode only the test on this page asks it directly, but routing skips the step without it.',
        },
        timeout: 'Longest wait for the answer',
        seconds: '{n} s',
        wait: 'Longest wait for the answer (seconds)',
        failures: 'If something goes wrong',
        failureRules: {
            next: 'No answer in time, an error status, invalid JSON or an unknown department: the conversation goes on with the next routing step. Messora does not ask again.',
            fallback:
                'If no step finds a department, the default department takes the conversation.',
            pause: 'After {count} failures in a row, routing skips your service for {minutes} minutes and notifies the people who manage departments. An unknown department does not count as a failure.',
            late: 'No answer in time: the conversation goes on with the next routing step. A later answer gets status 409 and changes nothing.',
            unknown:
                'Unknown department: the API answers with status 422. The conversation keeps waiting, so you can send a corrected answer.',
            reply: 'Automations and the Ora reply wait for the department for {seconds} seconds at most.',
        },
        secret: 'Signing secret',
        secretHint:
            'With it your service checks that a request really comes from Messora.',
        secretNew:
            'Copy the secret now, it is not shown again. In the samples it is MESSORA_SECRET.',
        create: 'Create secret',
        rotate: 'Renew secret',
        rotateHint:
            'The old secret keeps working for {hours} hours: until then every request carries a signature for both.',
        webhookHint:
            'The event reaches your service through a webhook; the answer needs an API key.',
        endpoint: 'Webhook for the event {event}',
        endpointHint:
            'Use the same address. The webhook has its own secret, in the samples MESSORA_WEBHOOK_SECRET.',
        openWebhooks: 'Open webhooks',
        key: 'API key with the permission {scope}',
        keyHint: 'In the samples it is MESSORA_API_KEY.',
        openKeys: 'Open API keys',
        testHint:
            'Sends a request with a test contact to the saved address. No conversation changes, and a failed test does not pause your service.',
        testWebhook:
            'The test asks the address directly and reads the answer from the response. It does not send the event.',
        testDirty:
            'You have unsaved changes. The test uses the saved settings.',
        testNeeds: 'Enter the address and create the secret first.',
        samples: 'Sample messages',
        sampleTexts: {
            returned: 'I want to return order 10482',
            shipped: 'Where is my order 10517?',
            other: 'Hello, when are you open?',
        },
        sample: 'Message',
        run: 'Run test',
        testOk: 'It works: the conversation would go to {name}.',
        testFailed: 'No department was chosen',
        duration: '{ms} ms',
        status: 'HTTP {status}',
        sent: 'Request sent',
        received: 'Answer received',
        outcomes: {
            ok: 'Department chosen',
            timeout: 'No answer in time',
            http_error: 'Error or no connection',
            invalid_json: 'Not valid JSON',
            unknown_department: 'Unknown department',
            breaker_open: 'Skipped, service paused',
            late: 'Answer came too late',
            not_member: 'Person not in the department',
        },
        fixes: {
            timeout:
                'Your service did not answer within {seconds} seconds. Make it faster, allow more time in step 2, or let it answer later through the API.',
            connection:
                'Messora could not reach the address. Check that the service is running, that the address is public and that its HTTPS certificate is valid.',
            redirect:
                'The address answered with a redirect ({status}). Enter the final address.',
            signature:
                'Your service refused the request ({status}). Check that it uses the current secret and signs the raw body, before the JSON is parsed.',
            path: 'The address answered with {status}. Check the path and that it accepts POST.',
            status: 'Your service answered with {status}. Look at its error log.',
            size: 'The answer is larger than {size} KB. Send only the JSON shown in step 1.',
            json: 'The answer is not a JSON object like the one in step 1.',
            unknown:
                'No active department has the code “{code}”. Use one of: {codes}',
            empty: 'The answer names no department. Use one of: {codes}',
        },
        routeOn: 'Routing asks your service as step {n}.',
        routeOff:
            'Routing does not ask your service yet. Switch on the step “{step}” there and choose its place in the order.',
        openRouting: 'Open routing',
        calls: 'Recent calls',
        callsHint: 'The latest 20 calls. Calls are kept for 30 days.',
        noCalls: 'No calls yet',
        noCallsHint: 'Tests and the calls of real conversations appear here.',
        way: 'Way of answering',
        testCall: 'Test',
        time: 'Time',
        result: 'Result',
        durationHead: 'Duration',
        codes: 'Department codes',
        codesHint: 'Your service answers with one of these.',
        copyCode: 'Copy the code {code}',
        saved: 'Settings saved.',
    },
    inbox: {
        all: 'All my departments',
        pool: 'Waiting: {count}',
        routing: 'Routing…',
        readOnly: 'Read-only',
        take: 'Take',
        taken: 'The conversation is yours.',
        reasons: {
            sticky: 'Back to its last department',
            number: 'By the number written to',
            tag: 'By a contact tag',
            ai: 'By Ora',
            external: 'By your own system',
            default: 'Default department',
            manual: 'Placed by hand',
            transfer: 'Transferred',
            campaign: 'Campaign reply',
            archive: 'Moved from an archived department',
        },
    },
    transfer: {
        title: 'Transfer',
        department: 'Department',
        person: 'Person',
        anyone: 'Anyone in the department',
        note: 'Note for the department',
        submit: 'Transfer',
        done: 'Transferred to {name}.',
        hint: 'Choose who continues with {name}.',
        noTarget: 'There is no other department.',
    },
    status: {
        teamHint:
            'Your colleagues see it. When you come back, you are available again; a break or busy you chose stays.',
        title: 'My status',
        available: 'Available',
        busy: 'Busy',
        break: 'On a break',
        offline: 'Offline',
        backAt: 'Back at',
        breakFor: 'Back when?',
        minutes: '{minutes} min',
        until: 'Back at {time}',
        saved: 'Status updated.',
        hint: 'New conversations are given to you automatically only while you are available.',
    },
    wizard: {
        steps: {
            ai: 'Ora reply',
            departments: 'Departments',
            members: 'Members',
            default: 'Default',
            routing: 'Routing',
            review: 'Review',
        },
        aiTitle: 'Should Ora answer in departments?',
        aiOn: 'Yes, with each department’s Ora profile',
        aiOff: 'No, only people answer',
        aiNeedsAccess: 'Ora is not available to your company yet.',
        aiSettings: 'Ora settings',
        departmentsTitle: 'Which departments do you have?',
        add: 'Add department',
        remove: 'Remove',
        membersTitle: 'Who works in each department?',
        needsLead: 'Every department needs a lead.',
        defaultTitle: 'Where do conversations go when no rule matches?',
        routingTitle: 'How should new conversations find their department?',
        reviewTitle: 'Ready',
        reviewHint:
            'Finishing places the open conversations without a department by your number and tag rules, the rest in the default department. Closed conversations stay as they are.',
        back: 'Back',
        next: 'Next',
        finish: 'Finish and place open conversations',
        placing: 'Placing open conversations…',
        placed: '{placed} conversations placed.',
        byReason: 'By number: {number} · by tag: {tag} · default: {default}',
        pending: '{pending} still being placed in the background.',
        done: 'Departments are on.',
        openDepartments: 'Open departments',
        notInIt: 'Not in this one',
        missing: {
            departments:
                'Give every department a name and a code of at least two characters, or remove the empty one.',
            members: 'Choose a lead for every department to go on.',
            default: 'Choose the default department to go on.',
        },
    },
    newHint: 'You add its members in the next step.',
    noDepartmentsHint:
        'Create the first one and add the people who answer there.',
    noArchived: 'No archived departments.',
    tabs: 'Department pages',
    tabSettings: 'Settings',
    settingsHint: 'Rules that apply to all departments.',
    setupDone:
        'The setup is finished. You can go through it again at any time.',
    assignmentShort: {
        pool: 'Shared pool',
        round_robin: 'In turn',
        least_busy: 'Least busy',
    },
    assignmentHint: {
        pool: 'Conversations wait and members take them.',
        round_robin:
            'Each conversation goes to the next available member. “Available” is the status people set in their profile menu; while nobody is available, conversations wait in the shared pool.',
        least_busy:
            'Goes to the available member with the fewest open conversations. “Available” is the status people set in their profile menu; while nobody is available, conversations wait in the shared pool.',
    },
    noMembers: 'No members yet',
    noMembersHint:
        'Without members nobody sees the conversations that arrive here.',
    memberAdded: '{name} added.',
    memberRemoved: '{name} removed.',
    removeConfirm: 'Remove {name} from the department?',
    removeConfirmHint:
        'They no longer see its conversations. You can add them again later.',
    removeNamed: 'Remove {name}',
    roleOf: 'Role of {name}',
    openCount: '{count} open',
    searchPeople: 'Search people',
    everyoneIn: 'Everyone in your company is already a member.',
    everyoneInHint:
        'Invite someone to the company first. They appear here once they accept the invitation.',
    everyoneInAsk: 'Ask an owner or admin to invite someone to the company.',
    inviteTeam: 'Open Users',
    facts: {
        title: 'At a glance',
        available: 'Available now',
        availableOf: '{available} of {total} members',
        open: 'Open conversations with members',
        noLimit: 'No limit',
        always: 'Around the clock',
        change: 'Change settings',
    },
};
export default departments;
