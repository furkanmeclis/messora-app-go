const settingsNav = {
    label: 'Settings sections',
    jump: 'Go to a settings page',
    groups: {
        company: 'Company',
        plan: 'Plan and billing',
        whatsapp: 'WhatsApp',
        messaging: 'Messaging',
        ai: 'Ora',
        integrations: 'Integrations',
        records: 'Records and data',
    },
    items: {
        approvals: 'Approvals',
        iys: 'İYS',
        general: 'Company settings',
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
        'auto-replies': 'Automatic replies',
        'template-defaults': 'Template defaults',
        'quick-replies': 'Quick replies',
        'ai-settings': 'Company Ora settings',
        'ai-usage': 'Usage',
        'api-keys': 'API keys',
        webhooks: 'Webhooks',
        mcp: 'Connected apps (MCP)',
        email: 'E-mail server',
        'audit-log': 'Audit log',
        'failed-jobs': 'Failed jobs',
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
            title: 'Company settings',
            description:
                'Company name and logo, language and time, sign-in rules.',
        },
        plan: {
            title: 'Plan and usage',
            description: 'What your plan includes and how much of it is used.',
        },
        billing: {
            title: 'Billing',
            description: 'Subscription, proformas, payments and invoices.',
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
                'Who gets marketing messages, how customers stop them and how they come back.',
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
        'auto-replies': {
            title: 'Automatic replies',
            description:
                'How customers’ automatic greeting and away messages are recognised and what happens with them.',
        },
        'template-defaults': {
            title: 'Template defaults',
            description:
                'What a new template starts with in the template builder: language, category and footer.',
        },
        'quick-replies': {
            title: 'Quick replies',
            description:
                'Saved answers the whole team can insert in the inbox with "/".',
        },
        ai: {
            title: 'Ora',
            description:
                'Turn Ora on, set its limits and follow the credits it uses.',
        },
        'ai-usage': {
            title: 'Ora usage',
            description: 'Ora credits used: by day, purpose and campaign.',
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
        'failed-jobs': {
            title: 'Failed jobs',
            description:
                'Background jobs that did not finish after several tries. Retry or delete them.',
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
    leave: 'Leave without saving',
    stay: 'Stay on this page',
};
export default settingsNav;
