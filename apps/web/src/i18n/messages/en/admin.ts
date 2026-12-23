/** The platform admin panel's shell, lists and settings. */
const admin = {
    shell: {
        home: 'Platform admin home',
        detail: 'Details',
        shortcuts: 'Keyboard shortcuts',
        language: 'Language',
        light: 'Light',
        dark: 'Dark',
        system: 'System',
    },
    nav: {
        failedJobs: 'Failed jobs',
        onboardings: 'Tech Provider onboardings',
    },
    table: {
        all: 'All',
        status: 'Status',
        dates: 'Dates',
        from: 'From',
        to: 'To',
        clearDates: 'Clear dates',
        clearFilters: 'Clear filters',
        filters: 'Filters',
        reasonHint: 'Write at least {min} characters.',
        csv: 'CSV',
        open: 'Open',
        details: 'Details',
        copyId: 'Copy ID',
        emptyHint: 'Try another search or clear the filters.',
    },
    tenants: {
        allPlans: 'All plans',
        allSubscriptions: 'All subscriptions',
        noPlan: 'No plan (default)',
        visit: 'Open the company’s panel',
    },
    users: {
        anyMfa: 'Any 2FA',
        mfaOn: '2FA on',
        mfaOff: '2FA off',
        anyRole: 'Any role',
        notAdmin: 'Not a platform admin',
        copyEmail: 'Copy e-mail address',
    },
    audit: {
        search: 'Search admin, action or changes',
        allAreas: 'All areas',
        filterAction: 'Only this action',
        entity: 'Record',
        areas: {
            tenant: 'Companies',
            domain: 'Domains',
            support: 'Support',
            user: 'Accounts',
            plan: 'Plans',
            billing: 'Billing',
            platform: 'Platform settings',
            tech_provider: 'Tech Provider',
        },
    },
    support: {
        ended: 'Ended',
        endSelected: 'End selected',
        opened: 'Opened',
        expires: 'Expires',
    },
    requests: { search: 'Search company or requester' },
    payments: {
        search: 'Search sender, description or reference',
        amount: 'Amount',
        received: 'Received',
        sender: 'Sender',
        description: 'Description',
        match: 'Match',
        candidates: '{count} candidate|{count} candidates',
        matchManually: 'Match by hand',
    },
    proformas: {
        search: 'Search number, reference or company',
        due: 'Due',
        copyReference: 'Copy payment reference',
    },
    invoices: {
        search: 'Search number or company',
        proforma: 'Proforma',
    },
    aiKeys: { models: 'Models', checked: 'Last check' },
    domains: {
        empty: 'No addresses yet.',
        kind: 'Kind',
        checked: 'Last check',
        noAction: 'Nothing to do: the address is verified.',
    },
    jobs: { platform: 'Platform' },
    onboardings: {
        title: 'Tech Provider onboardings',
        description:
            'Every company’s Embedded Signup with Messora’s Meta app: where it stands, what failed and how often it was tried.',
        detailHint:
            'The {count} steps of the Embedded Signup and what happened at each.',
        search: 'Search company, WABA, number or name',
        empty: 'No onboardings yet.',
        emptyHint:
            'They appear here once a company connects WhatsApp through Messora.',
        disabled: 'Tech Provider is switched off',
        disabledHint:
            'Companies connect their own Meta apps only. Switch Tech Provider on (after Meta’s approval) to track onboardings here.',
        status: {
            running: 'Running',
            failed: 'Failed',
            completed: 'Completed',
            cancelled: 'Abandoned',
        },
        columns: {
            company: 'Company',
            phone: 'Phone number ID',
            step: 'Step',
            status: 'Status',
            error: 'Error',
            attempts: 'Attempts',
            updated: 'Updated',
        },
        done: 'Done',
        steps: {
            exchange: {
                name: 'Code exchange',
                hint: 'Meta’s one-time code becomes the business token; the WABA and number are checked against it.',
            },
            claim: {
                name: 'Claim',
                hint: 'The WABA is routed to the company and its account stored (disabled until the end).',
            },
            subscribe: {
                name: 'Webhook subscription',
                hint: 'Messora’s app subscribes to the WABA’s webhooks.',
            },
            register: {
                name: 'Number registration',
                hint: 'The number is registered for the Cloud API with its two-step PIN.',
            },
            sync_contacts: {
                name: 'Request the contacts from the phone',
                hint: 'Asks the WhatsApp Business app for its contacts. Meta takes this once per number, within 24 hours.',
            },
            sync_history: {
                name: 'Request the chat history from the phone',
                hint: 'Asks the WhatsApp Business app for the last 6 months of chats. If refused, it is tried again for 24 hours.',
            },
            finish: {
                name: 'Finish',
                hint: 'Numbers and token health are read and the account goes live.',
            },
        },
        timeline: 'Steps',
        actions: 'Actions',
        business: 'Business ID',
        pin: 'PIN',
        pinGenerated: 'Generated by Messora',
        pinOwn: 'Chosen by the company',
        started: 'Started',
        completed: 'Completed',
        openCompany: 'Open the company',
        retry: 'Retry from the failed step',
        retried: 'Onboarding run again.',
        abandon: 'Mark abandoned',
        abandoned: 'Onboarding marked abandoned.',
        abandonTitle: 'Mark this onboarding abandoned?',
        abandonBody:
            'It is cancelled as the company would: Messora’s app leaves the WABA, the route is removed and an account without history is deleted.',
        losesData:
            'Contacts and chats from the phone may still be arriving. If you mark this as abandoned, what is on its way is lost and cannot be requested again for this number.',
        reason: 'Reason (audit log, optional)',
        codeRequired:
            'The code exchange failed: Meta’s code works once, so the company has to connect with Meta again from its panel.',
    },
    plans: {
        month: 'month',
        tenantCount: '{count} company|{count} companies',
        compare: 'All plans side by side',
        visibility: 'Visibility',
        showTenants: 'Companies on this plan',
        empty: 'No plans yet.',
        editHint:
            'Key {key} · 1 company on it. Changes reach it within 30 seconds.|Key {key} · {count} companies on it. Changes reach them within 30 seconds.',
        saved: 'All changes saved',
        fixErrors: 'Fix the marked fields first.',
        publicHint:
            'Listed on the pricing page and in the workspaces’ plan comparison.',
        customPricingHint:
            'Shown as “by offer”; prices below are kept as a reference.',
        yearlyHint: 'Without a yearly price, a year costs ten months.',
        yearlyWarning: 'The yearly price is more than twelve monthly payments.',
        planned: 'Coming soon',
        previewHint: 'How the plan appears on the public pricing page.',
        previewHidden: 'Not public: hidden on the pricing page',
        previewStart: 'Start free trial',
        previewContact: 'Contact sales',
        tabs: {
            general: 'General',
            pricing: 'Pricing',
            limits: 'Limits',
            features: 'Features',
            extensions: 'Extensions',
            tiers: 'Contact tiers',
            preview: 'Preview',
            history: 'History',
        },
        sections: {
            identity: 'Name and description',
            identityHint:
                'Shown to companies and on the pricing page in their language.',
            visibility: 'Availability',
            pricing: 'List prices',
            pricingHint:
                'In US dollars. Billing settings decide whether tax is included. Empty: not shown and not sold.',
        },
        limitGroups: {
            workspace: 'Workspace',
            messaging: 'Messaging',
            ai: 'AI',
            api: 'API and webhooks',
        },
        featureGroups: {
            messaging: 'Messaging',
            ai: 'AI',
            integrations: 'Integrations',
            workspace: 'Workspace',
            mcp: 'MCP tool packs',
            automation: 'Automation',
        },
        marketExtension: 'Market extension: {key}',
        featureNames: {
            mcp_server: 'MCP server',
            ai_assistant: 'AI assistant',
        },
        featureHints: {
            mcp_server:
                'Claude, ChatGPT, Cursor and other AI clients work with the workspace through MCP (tool packs by plan).',
            ai_assistant:
                'The in-panel assistant that runs the same tools with Messora’s AI keys and credits.',
        },
        units: {
            count: 'items',
            per_second: '/ second',
            per_minute: '/ minute',
            per_month: '/ month',
            bytes: 'GiB',
            credits: 'credits / month',
        },
        errors: {
            key: 'Lowercase letters, digits, - and _; 2–31 characters, starting with a letter.',
            required: 'Required.',
            tooLong: 'Too long.',
            price: 'A price like 29 or 29.50.',
            limit: 'A whole number, 0 or more.',
        },
        tiers: {
            title: 'Contact tiers',
            placeholder:
                'Contact ranges with their price multipliers are managed here once card payments are switched on.',
        },
    },
    admins: {
        nav: 'Platform admins',
        title: 'Platform admins',
        description:
            'People who can sign in to this admin panel. Adding or removing one asks for a reason and an authenticator code.',
        listTitle: 'Admins',
        name: 'Name',
        email: 'E-mail',
        mfa: 'Two-factor',
        mfaOn: 'On',
        mfaOff: 'Not set up yet',
        lastLogin: 'Last sign-in',
        since: 'Admin since',
        never: 'Never',
        you: 'You',
        disabled: 'Disabled',
        addTitle: 'Add an admin',
        addDescription:
            'The person needs a Messora account. No invitation is sent: someone without an account signs up first.',
        emailPlaceholder: 'name@example.com',
        add: 'Add admin',
        remove: 'Remove',
        removeTitle: 'Remove {email} as a platform admin?',
        removeBody:
            'Their admin panel sessions end at once. Their account and workspaces stay as they are.',
        selfHint: 'You cannot remove yourself.',
        lastHint: 'The last active admin cannot be removed.',
        addReason: 'e.g. joined the support team',
        removeReason: 'e.g. left the team',
        addSummary:
            '{email} will be able to see and change everything in the admin panel.',
        addedTitle: 'Admin added',
        addedReady:
            '{email} can now sign in here with their own password and authenticator code.',
        addedSetup:
            '{email} can now sign in here. They set up two-factor authentication at their first sign-in.',
        removedTitle: 'Admin removed',
        removedBody:
            '{email} can no longer sign in here. Their open sessions were ended.',
    },
    stepUp: {
        step: 'Step {n} of 2',
        reason: 'Reason',
        reasonHint: 'At least 3 characters. Recorded in the audit log.',
        code: 'Code from your authenticator app',
        codeHint:
            'The six-digit code. Nothing happens until you confirm with it.',
        codeRetry:
            'Nothing was changed. A code works only once: wait for the next one in the app and enter it.',
    },
    settings: {
        saved: 'Settings saved.',
        unsaved: 'Unsaved changes',
        reset: 'Discard',
        leaveUnsaved: 'You have unsaved changes. Leave the page anyway?',
        leave: 'Leave without saving',
        groups: {
            access: 'Access',
            messaging: 'Messaging and AI',
            billing: 'Billing',
            website: 'Brand and website',
            platform: 'Platform',
            alerts: 'Monitoring',
        },
        nav: {
            general: 'Sign-up and addresses',
            flags: 'Feature flags',
            branding: 'Brand and support',
            legal: 'Legal pages',
            limits: 'Fair use',
            media: 'Files and media',
            alerts: 'Alerts',
        },
        signup: {
            title: 'Trial',
            description:
                'How long new workspaces try Messora (sign-up and companies opened here).',
            trialDays: 'Trial days',
            trialDaysHint:
                '1–90 days. Companies already in a trial keep their end date.',
        },
        branding: {
            pageTitle: 'Brand and legal',
            pageDescription:
                'Messora’s name, website and support links and legal pages. They appear in e-mails and on the sign-in screens.',
            description:
                'E-mail headers and footers use these; workspaces’ e-mails still show the company’s own name.',
            identity: 'Name and company',
            links: 'Website and support',
            product_name: 'Product name',
            company_name: 'Legal name',
            company_nameHint: 'In the footer of every e-mail.',
            company_address: 'Postal address (optional)',
            website_url: 'Website',
            support_url: 'Support page',
            support_urlHint: 'The “Need help?” link of every e-mail.',
            help_url: 'Help center',
            help_urlHint:
                'Linked from the sign-in screens. Empty: the support page.',
            status_url: 'Status page (optional)',
            support_email: 'Support e-mail (optional)',
        },
        legal: {
            description:
                'The pages the sign-in and sign-up screens and the e-mails link to. Only https addresses.',
            privacy_url: 'Privacy policy',
            terms_url: 'Terms of service',
            cookies_url: 'Cookie policy (optional)',
            data_request_url: 'Data request form (optional)',
            kvkk_url: 'KVKK disclosure (optional)',
            kvkk_urlHint:
                'Shown to people whose region is Türkiye; empty hides the link.',
            data_request_urlHint:
                'Also the data deletion address given to Meta.',
        },
        fairness: {
            pageTitle: 'Fair use',
            pageDescription:
                'All companies share the same servers. These two limits keep one busy company from making the others wait.',
            title: 'Per-company limits',
            description:
                'The same for every company. A saved change applies within half a minute.',
            share: 'One company’s share at busy times',
            shareHint: '5–100%. Default 50%.',
            mps: 'Most campaign messages per second',
            mpsHint:
                'All campaigns of the company together. Default 200; 0 removes the limit.',
            shareExample:
                'Example: if the server can do 20 jobs at once, one company gets at most {n} of them at a busy time.',
            mpsExample:
                'Example: a campaign to 10,000 people takes about {time} or longer.',
            mpsNone:
                'No limit: only the plan’s and Meta’s own rate limits apply.',
            guide: {
                title: 'How it works',
                shareTitle: 'Share',
                share: 'Covers all background work: sending, imports, automations. It applies only when the server is full; while there is room, a company may go above its share.',
                mpsTitle: 'Campaign speed',
                mps: 'Always applies and slows only campaigns. Replies from the inbox are not affected.',
                waitTitle: 'At the limit',
                wait: 'Nothing is lost and nothing fails. The work waits a moment and runs when its turn comes.',
                orderTitle: 'Other limits',
                order: 'If the company’s plan has a lower campaign speed, that one applies. Meta’s own rate limit per number applies as well.',
                whenTitle: 'When to change them',
                when: 'Lower them if other companies’ messages are late during a big campaign. Raise the campaign speed if campaigns are slow while the server is idle.',
            },
        },
        media: {
            pageTitle: 'Files and media',
            pageDescription:
                'Upload limits below the server’s own ceilings (Meta’s and the API’s limits stay the maximum).',
            title: 'Upload limits',
            description: 'They can only tighten the built-in limits.',
            import_max_mb: 'Contact import file',
            logo_max_kb: 'Workspace logo',
            inbound_max_mb: 'Stored customer file',
            range: '{min}–{max} {unit}',
        },
        flags: {
            pageTitle: 'Feature flags',
            pageDescription:
                'Platform-wide switches of capabilities that are being rolled out. Plans decide who gets a feature; a flag decides whether it exists at all.',
            title: 'Flags',
            description:
                'A flag that is off hides the feature across the platform; once on, it shows in the workspaces whose plan includes it.',
            items: {
                oauth_github: {
                    name: 'Sign in with GitHub',
                    hint: 'Needs the GitHub OAuth app.',
                },
                oauth_google: {
                    name: 'Sign in with Google',
                    hint: 'Needs the Google OAuth client.',
                },
                passkeys: {
                    name: 'Passkeys',
                    hint: 'Passwordless sign-in with WebAuthn.',
                },
                global_search: {
                    name: 'Global search',
                    hint: 'The command palette over contacts, conversations and more.',
                },
                web_push: {
                    name: 'Web push notifications',
                    hint: 'Browser notifications next to e-mail and in-app.',
                },
                support_tickets: {
                    name: 'Support tickets',
                    hint: 'Feedback and support requests from the panel.',
                },
                media_library: {
                    name: 'Media library',
                    hint: 'The company’s shared file library.',
                },
                mcp_server: {
                    name: 'MCP server',
                    hint: 'One MCP endpoint with OAuth for AI clients.',
                },
                ai_assistant: {
                    name: 'AI assistant',
                    hint: 'The in-panel assistant.',
                },
                status_page: {
                    name: 'Status page',
                    hint: 'status.messora.tech with the public summary.',
                },
            },
        },
    },
};
export default admin;
