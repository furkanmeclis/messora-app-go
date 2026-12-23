const settingsNav = {
    label: 'Settings sections',
    jump: 'Go to a settings page',
    groups: {
        workspace: 'Workspace',
        channels: 'Channels',
        messaging: 'Messaging',
        ai: 'AI',
        developer: 'Developer',
        email: 'E-mail',
        security: 'Security',
        notifications: 'Notifications',
    },
    items: {
        approvals: 'Approvals',
        iys: 'İYS',
        general: 'General',
        regional: 'Language and time',
        team: 'Team and roles',
        plan: 'Plan and usage',
        billing: 'Billing',
        referrals: 'Referrals',
        meta: 'WhatsApp connection',
        'phone-numbers': 'Numbers',
        'meta-rates': 'Meta prices',
        consent: 'Consent and opt-out',
        'campaign-protection': 'Campaign protection',
        'quiet-hours': 'Quiet hours',
        'template-defaults': 'Template defaults',
        library: 'Media library',
        'quick-replies': 'Quick replies',
        'ai-settings': 'AI settings',
        'ai-profiles': 'AI profiles',
        'ai-providers': 'Providers',
        'ai-models': 'Models',
        'ai-usage': 'Usage',
        'api-keys': 'API keys',
        webhooks: 'Webhooks',
        mcp: 'Connected apps (MCP)',
        'api-docs': 'API reference',
        email: 'E-mail server',
        security: 'Two-factor and sessions',
        'audit-log': 'Audit log',
        privacy: 'Data and privacy',
        notifications: 'Notification defaults',
    },
    pages: {
        approvals: {
            title: 'Approvals',
            description: 'Template requests waiting for an owner or admin.',
        },
        iys: {
            title: 'İYS',
            description:
                'Türkiye’s message management system: consent checks and opt-out reports for Turkish (+90) numbers.',
        },
        mcp: {
            title: 'Connected apps',
            description:
                'AI clients such as Claude, ChatGPT and Cursor that work in this workspace as you.',
        },
        general: {
            title: 'General',
            description: 'Your organisation’s name and logo.',
        },
        regional: {
            title: 'Language and time',
            description:
                'Defaults for new members: language, time zone, date and time formats.',
        },
        security: {
            title: 'Two-factor and sessions',
            description:
                'Which roles must use two-factor authentication, and how long a session lasts.',
        },
        plan: {
            title: 'Plan and usage',
            description: 'What your plan includes and how much of it is used.',
        },
        billing: {
            title: 'Billing',
            description:
                'Subscription, payments, invoices and the message wallet.',
        },
        meta: {
            title: 'WhatsApp connection',
            description:
                'How Messora connects to Meta for your WhatsApp numbers.',
        },
        'meta-rates': {
            title: 'Meta prices',
            description:
                'Meta’s per-message rate card used for cost estimates.',
        },
        consent: {
            title: 'Consent and opt-out',
            description:
                'Stop and resume words, confirmations and how unknown consent is treated.',
        },
        'campaign-protection': {
            title: 'Campaign protection',
            description:
                'When a running campaign pauses itself to protect your number.',
        },
        'quiet-hours': {
            title: 'Quiet hours',
            description:
                'Hours when campaigns and automations hold their messages until morning.',
        },
        'template-defaults': {
            title: 'Template defaults',
            description:
                'What a new template starts with in the template builder: language, category and footer.',
        },
        library: {
            title: 'Media library',
            description:
                'Whether new uploads are shared with the whole team by default.',
        },
        'quick-replies': {
            title: 'Quick replies',
            description:
                'Saved answers the whole team can insert in the inbox with "/".',
        },
        ai: {
            title: 'AI',
            description:
                'How AI works in your workspace: defaults, providers, models and usage.',
        },
        email: {
            title: 'E-mail',
            description:
                'The sender of your workspace’s e-mails and your own SMTP server.',
        },
        referrals: {
            title: 'Referrals',
            description:
                'Invite companies with your link and earn rewards when they pay.',
        },
        privacy: {
            title: 'Data and privacy',
            description:
                'Requests to export, anonymize or delete all of your company’s data.',
        },
        notifications: {
            title: 'Notification defaults',
            description:
                'What members of this workspace get by default; each person can change it in their account.',
            body: 'Notifications are set per person: each member chooses them in their own account.',
            open: 'Open my notification preferences',
        },
    },
    unsavedTitle: 'Leave without saving?',
    unsavedBody: 'Changes on this page are not saved yet.',
    leave: 'Leave',
    stay: 'Stay',
};
export default settingsNav;
