/** Plans, usage and gated features. */
const plans = {
    tab: 'Plan & usage',
    title: 'Plan & usage',
    description:
        'Your plan, what it includes and how much of it the workspace uses.',
    current: 'Current plan',
    defaultPlan: 'Default plan',
    trialUntil:
        'Your trial ends on {date} ({count} day left).|Your trial ends on {date} ({count} days left).',
    trialEnd:
        'Without a paid plan the workspace then becomes read-only: you can still see and export your records, but sending stops.',
    overridden: 'Custom limits',
    overriddenHint: 'Messora set limits of their own for this workspace.',
    status: {
        trial: 'Trial',
        active: 'Active',
        past_due: 'Payment due',
        read_only: 'Read-only',
        canceled: 'Canceled',
    },
    usageTitle: 'Usage',
    usageHint:
        'API calls and Ora credits start again every month (UTC). At a limit nothing you already have is switched off, but you cannot add more. Once the monthly API calls or Ora credits are used up, API requests and Ora replies pause until the next month.',
    unlimited: 'Unlimited',
    fairUse: 'Unlimited (fair use)',
    of: '{used} of {limit}',
    overLimit:
        'Over the limit: what exists keeps working, but no more can be added.',
    resources: {
        users: 'Users',
        phone_numbers: 'WhatsApp numbers',
        ai_agents: 'Ora profiles',
        automation_flows: 'Active automation flows',
        storage_bytes: 'Storage',
        knowledge_sources: 'Knowledge base sources',
        knowledge_pages: 'Knowledge base web pages',
        knowledge_text_bytes: 'Knowledge base text',
        webhook_endpoints: 'Webhook endpoints',
        contacts: 'Contacts',
    },
    limits: {
        users: 'Users',
        phone_numbers: 'WhatsApp numbers',
        ai_agents: 'Ora profiles',
        automation_flows: 'Active automation flows',
        ai_credits_per_month: 'Ora credits / month',
        api_calls_per_month: 'API calls / month',
        storage_bytes: 'Storage',
        knowledge_sources: 'Knowledge base sources',
        knowledge_pages: 'Knowledge base web pages',
        knowledge_text_bytes: 'Knowledge base text',
        webhook_endpoints: 'Webhook endpoints',
        webhook_deliveries_per_minute: 'Webhook deliveries / minute',
        campaign_messages_per_second: 'Campaign messages / second',
        contacts: 'Contacts',
        session_requests_per_minute: 'Panel requests / minute',
        api_key_requests_per_minute: 'API key requests / minute',
    },
    apiCalls: 'API calls this month',
    apiCallsNone: 'The public API is not part of this plan.',
    credits: {
        title: 'Ora credits this month',
        hint: 'Every Ora request spends credits; longer conversations spend more. At zero, Ora replies stop and conversations go to your team.',
        remaining: '{remaining} of {granted} credits left',
        usedThisMonth: '{used} credits used this month',
        resets: 'Resets on {date}',
        unlimited: 'Metered, no limit on this plan',
        exhausted:
            'This month’s Ora credits are used up: Ora replies and Ora steps with Messora’s keys are paused until {date}.',
    },
    featuresTitle: 'Features',
    partnerActive: {
        title: 'Provider programme',
        badge: 'Active',
        description:
            'Your workspace is a notification provider: manage your sub-customers, their credits and the credit cost of each template over the Partner API with an API key that has the partner scopes.',
        docs: 'Partner API documentation',
    },
    included: 'Included',
    notIncluded: 'Not included',
    notInstalled: 'Included, not installed yet',
    notActive: 'Included, not active now',
    features: {
        custom_smtp: {
            name: 'Own SMTP server',
            hint: 'Send e-mail through your company’s own mail server.',
        },
        byo_ai_keys: {
            name: 'Own AI keys',
            hint: 'Use your own OpenAI, Anthropic, Gemini or DeepSeek keys; no credits used.',
        },
        custom_domain: {
            name: 'Custom domain',
            hint: 'Open the panel and API on your own domain.',
        },
        public_api: {
            name: 'Public API',
            hint: 'API keys for your own systems.',
        },
        webhooks: {
            name: 'Webhooks',
            hint: 'Signed event notifications to your systems.',
        },
        ai_agents: {
            name: 'Ora profiles',
            hint: 'Ora replies, drafts and Ora automation steps.',
        },
        mcp_server: {
            name: 'MCP server',
            hint: 'Claude, ChatGPT, Cursor and other AI apps work in the workspace through MCP.',
        },
        ai_assistant: {
            name: 'Ora',
            hint: 'An assistant in the panel that works with your data; changes need your approval.',
        },
        mcp_contacts: {
            name: 'MCP: contacts',
            hint: 'AI apps search and edit contacts, tags and groups.',
        },
        mcp_inbox: {
            name: 'MCP: inbox',
            hint: 'AI apps read conversations, reply and assign.',
        },
        mcp_messaging: {
            name: 'MCP: messages',
            hint: 'AI apps send messages and templates.',
        },
        mcp_templates: {
            name: 'MCP: templates and offers',
            hint: 'AI apps create template drafts and offers.',
        },
        mcp_campaigns: {
            name: 'MCP: campaigns',
            hint: 'AI apps draft, schedule and analyse campaigns.',
        },
        mcp_automations: {
            name: 'MCP: automations',
            hint: 'AI apps create and switch automations.',
        },
        mcp_webhooks: {
            name: 'MCP: webhooks',
            hint: 'AI apps configure webhook endpoints.',
        },
        mcp_library: {
            name: 'MCP: media library',
            hint: 'AI apps list the media library.',
        },
        mcp_insights: {
            name: 'MCP: search and analytics',
            hint: 'AI apps search and read analytics.',
        },
        mcp_market: {
            name: 'MCP: Market',
            hint: 'AI apps read the Market; installing stays in the Market and Ora.',
        },
        mcp_ai_profiles: {
            name: 'MCP: Ora profiles',
            hint: 'AI apps read and change Ora profiles (with Ora profiles in the plan).',
        },
        mcp_support: {
            name: 'MCP: support',
            hint: 'AI apps read, open and answer the workspace’s support tickets.',
        },
        partner: {
            name: 'Provider programme (Partner API)',
            hint: 'Sub-customers, their credits with an expiry date and a credit tariff per template, over the Partner API.',
        },
    },
    compareTitle: 'Compare plans',
    compareHint:
        'Prices are in your company’s currency (TL in Türkiye, US dollars abroad); the Billing page shows the total with tax. Yearly: 12 months for the price of 10.',
    monthly: 'Monthly',
    yearly: 'Yearly',
    perMonth: '{price} / month',
    perYear: '{price} / year',
    customPricing: 'By offer',
    fromPrice: 'from {price}',
    yourPlan: 'Your plan',
    change: {
        button: 'Change plan',
        title: 'Request a plan change',
        description:
            'Choose the plan you want and Messora will contact you. To switch without waiting, buy the plan on the Billing page.',
        trial: 'The request does not change the end date of your trial.',
        billing: 'Go to Billing',
        plan: 'Plan',
        cycle: 'Billing',
        message: 'Message (optional)',
        messagePlaceholder:
            'E.g. when you would like to switch, or what you need.',
        submit: 'Send request',
        sent: 'Request sent. We will get back to you shortly.',
        open: 'Plan change requested: {plan} ({cycle}) on {date}. We will get back to you shortly.',
        ask: 'Send a request',
    },
    upgrade: {
        title: 'Not in your plan',
        hint: '{feature} is not part of your plan.',
        link: 'See plans',
        limit: 'Your plan’s limit for {resource} is reached: {current} of {limit}.',
        limitAdded: 'New contacts in this campaign: {added}.',
        limitShort: 'Your plan’s limit for {resource} is reached.',
        market: 'Install from the Market',
        marketTitle: 'A Market extension',
        extension: {
            not_installed:
                '{feature} is a Market extension: install it to use it.',
            not_entitled:
                '{feature} is not part of your plan; get it in the Market.',
            paused: '{feature} is paused: resume it in the Market.',
            requires_inactive:
                '{feature} needs another extension that is not active.',
            inactive: '{feature} is not active in your workspace.',
        },
    },
    banner: {
        credits:
            'This month’s Ora credits are used up; Ora replies are paused.',
        link: 'Plan & usage',
    },
    email: {
        senderTitle: 'Sender',
        senderHint:
            'E-mails go from Messora’s sender with your company’s name as the sender name. Replies go to your reply-to address.',
        from: 'Sender address',
        displayName: 'Sender name',
        replyTo: 'Reply-to address',
        replyToHint:
            'Where replies to your e-mails go. Empty: Messora’s address.',
        notConfigured: 'Messora’s sender is not configured yet.',
        mode: {
            platform: 'Messora sender',
            custom: 'Your SMTP server',
        },
        customTitle: 'Your own SMTP server',
        customHint:
            'Enterprise plans can send through their own mail server. If it fails, the e-mail goes from Messora’s sender and a warning is shown here.',
        customLocked:
            'Sending through your own SMTP server is part of the Enterprise plan.',
        lastFailure:
            'Your SMTP server failed on {date} ({error}); the e-mail was sent from Messora’s sender.',
        saved: 'E-mail settings saved.',
        replyToInvalid:
            'Enter a full e-mail address, for example info@example.com.',
    },
    ai: {
        storedUnused:
            'This workspace still has its own keys stored. They are kept but not used on this plan; you can delete them.',
        ownLocked:
            'Your own AI keys are part of the Enterprise plan. Until then Messora’s key and your plan’s Ora credits are used.',
        ownFallback:
            'While none of your own keys is chosen, or the chosen key is switched off, Messora’s key is used and Ora credits are counted.',
    },
    gate: {
        apiKeys:
            'The public API is not part of your plan. API keys need the Growth plan or higher.',
        webhooks: 'Webhooks are not part of your plan.',
    },
    admin: {
        nav: {
            plans: 'Plans',
            planRequests: 'Plan requests',
            aiKeys: 'Ora keys',
        },
        plans: {
            title: 'Plans',
            description:
                'Limits, features and list prices of the plans. Changes apply to every company on a plan within 30 seconds.',
            add: 'Add plan',
            edit: 'Edit',
            key: 'Key',
            name: 'Name',
            nameTr: 'Name (Turkish)',
            nameEn: 'Name (English)',
            descriptionTr: 'Description (Turkish)',
            descriptionEn: 'Description (English)',
            sort: 'Order',
            tenants: 'Companies',
            prices: 'Prices',
            priceMonthly: 'Monthly price',
            priceYearly: 'Yearly price',
            customPricing: 'Priced per offer',
            active: 'Active',
            activeHint: 'Can be assigned to companies.',
            public: 'Public',
            publicHint: 'Shown in the workspaces’ plan comparison.',
            hidden: 'Hidden',
            inactive: 'Inactive',
            limitsTitle: 'Limits',
            limitsHint: '0 means no limit.',
            featuresTitle: 'Features',
            saved: 'Plan saved.',
            created: 'Plan added.',
            keyHint:
                'Lowercase letters, digits, - and _ (cannot be changed later).',
        },
        tenant: {
            title: 'Plan',
            description: 'The company’s plan, its usage and Ora credits.',
            plan: 'Plan',
            assign: 'Save plan',
            assigned: 'Plan saved.',
            downgradeHint:
                'Nothing is deleted when a plan is lowered: what is over a limit keeps working, only creating more is refused.',
            lots: 'Credit lots',
            lotsEmpty: 'No credit lots yet.',
            source: { plan: 'Plan', grant: 'Grant', purchase: 'Purchase' },
            granted: 'Granted',
            used: 'Used',
            remaining: 'Left',
            expires: 'Expires',
            never: 'Never',
            note: 'Note',
            grant: 'Grant Ora credits',
            grantHint:
                'Added on top of the plan’s monthly credits; recorded in both audit logs.',
            credits: 'Credits',
            expiresAt: 'Expires (optional)',
            grantNote: 'Reason',
            granted_: 'Credits granted.',
            submitGrant: 'Grant',
            assignTitle: 'Change the plan from {from} to {to}?',
            assignText:
                'The new limits and features apply at once. The current period, a running trial and open proformas stay as they are; the new price counts from the next proforma. The change is written to the company’s audit log.',
        },
        limits: {
            title: 'Own limits',
            description:
                'Limits and features that replace the plan’s for this company.',
            none: 'No own limits. The plan’s values apply.',
            edit: 'Edit',
            dialogHint:
                'A row you turn on replaces the plan’s value. A row that is off follows the plan.',
            limitsTab: 'Limits',
            template: 'Template',
            pickTemplate: 'Fill from a template',
            noTemplates: 'No templates yet',
            templateName: 'Template name',
            saveTemplate: 'Save as template',
            updateTemplate: 'Update template',
            deleteTemplate: 'Delete template',
            deleteConfirm:
                'Delete {name}? The limits of companies filled from it stay as they are.',
            templateHint:
                'A template is copied to the company. Changing the template later does not change companies.',
            templateSaved: 'Template saved.',
            templateDeleted: 'Template deleted.',
            planValue: 'In the plan: {value}',
            useOwn: '{name}: own value',
            asPlanOn: 'In the plan: on',
            asPlanOff: 'In the plan: off',
            plan: 'Plan',
            on: 'On',
            off: 'Off',
            clear: 'Reset all to the plan',
            save: 'Save limits',
            saved: 'Own limits saved.',
            count: '{count} own values',
            needPlan: 'Give the company a plan first.',
        },
        tenants: { plan: 'Plan' },
        aiKeys: {
            title: 'Ora keys',
            description:
                'Messora’s provider keys. Ora always runs on these keys, in every company, and is paid with Ora credits.',
            alwaysTitle: 'Ora always runs on the platform key',
            alwaysHint:
                'Companies cannot choose a provider, a model or a key, and cannot connect one of their own. The key used is the default key chosen below.',
            add: 'Add key',
            kind: 'Provider',
            name: 'Name',
            apiKey: 'API key',
            apiKeyKeep: 'Leave empty to keep the stored key.',
            baseUrl: 'Endpoint (optional)',
            enabled: 'Enabled',
            models: '{count} models',
            test: 'Test',
            tested: 'Checked: {status}',
            remove: 'Remove',
            removeConfirm:
                'Remove Messora’s {name} key? Ora stops until another default key is chosen.',
            removed: 'Key removed.',
            saved: 'Key saved.',
            empty: 'No keys yet.',
            lastCheck: 'Last check {date}',
            kindsHint:
                'DeepSeek is not available: the published list of sub-processors does not allow it for the platform key.',
            refusedTitle: 'DeepSeek keys do not serve Ora',
            refusedHint:
                '{name}: the published list of sub-processors does not allow DeepSeek for the platform key, so this key is never used. Remove it, and choose another default key if it was the default.',
            creditsTitle: 'Ora credits and default model',
            creditsHint:
                'Credits charged per call = cost at the platform price table (USD) × markup ÷ USD per credit, rounded up to 0.001 credit. A model without a price costs the flat amount per successful call.',
            usdPerCredit: 'USD per credit',
            markup: 'Markup',
            unpriced: 'Credits per unpriced call',
            defaultProvider: 'Default key',
            defaultModel: 'Default model',
            defaultHint:
                'Every workspace runs on this key and model. Without them Ora does not work. Workspaces never see which ones they are.',
            none: 'None',
            settingsSaved: 'Ora settings saved.',
            example: 'Example: a call costing $0.002 = {credits} credits.',
            noneWarning:
                'Without a default provider, Ora replies stay off in every workspace.',
        },
        email: {
            title: 'E-mail sender',
            description:
                'The platform’s sender for every e-mail (Resend over SMTP). Workspaces’ e-mails go from it with the company’s name.',
            source: {
                panel: 'Set here',
                env: 'From the environment (SMTP_*)',
                none: 'Not configured',
            },
            resendHint:
                'Resend: host smtp.resend.com, port 465, TLS “tls”, user “resend”, password = the Resend API key; the from address must be on a domain verified in Resend.',
            envTitle: 'Environment',
            envHint:
                'Without a sender set here, SMTP_* of the environment is used.',
            host: 'Host',
            port: 'Port',
            username: 'User',
            password: 'Password',
            passwordKeep: 'Leave empty to keep the stored password.',
            from: 'From',
            tls: 'TLS',
            save: 'Save sender',
            clear: 'Use the environment',
            saved: 'Sender saved.',
            testTo: 'Send a test e-mail to',
            test: 'Send test',
            testSent: 'Test e-mail sent.',
        },
        requests: {
            title: 'Plan requests',
            description: 'Companies asking for another plan.',
            empty: 'No requests.',
            all: 'All',
            status: { open: 'Open', done: 'Done', declined: 'Declined' },
            company: 'Company',
            from: 'From',
            to: 'To',
            cycle: 'Billing',
            message: 'Message',
            requestedBy: 'Requested by',
            created: 'Requested',
            resolve: 'Resolve',
            resolveTitle: 'Resolve the request',
            outcome: 'Outcome',
            note: 'Note',
            apply: 'Assign the requested plan now',
            resolved: 'Request closed.',
        },
    },
};

export default plans;
