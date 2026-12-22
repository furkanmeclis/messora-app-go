const settings = {
    title: 'Settings',
    description: 'Workspace-wide configuration.',
    tabs: {
        general: 'General',
        email: 'E-mail',
        security: 'Security',
        webhooks: 'Webhooks',
        metaRates: 'Meta rate card',
    },
    metaRates: {
        managedByPlatform:
            'Messora keeps Meta’s rate card up to date for every workspace; message costs are calculated from it.',
        title: 'Meta rate card',
        description:
            'Meta publishes its per-message prices only as a rate card, not through an API. Import it here so every billable message is priced in your account’s currency; Meta’s own daily totals are fetched separately for comparison.',
        descriptionReadOnly:
            'Meta publishes its per-message prices only as a rate card, not through an API. Every billable message is priced from it in your account’s currency; Meta’s own daily totals are fetched separately for comparison.',
        hint: 'CSV file, at most 2 MB. Rows replace earlier ones with the same currency, market, category, tier and date.',
        format: 'File format',
        formatHelp:
            'Columns: market, countries (ISO codes separated by spaces or ;), category (marketing, utility, authentication, authentication-international, service), price, currency, effective_from (YYYY-MM-DD), optionally tier_lower and tier_upper (message number within the month) and source. Copy the prices from Meta’s published rate card; the values below are placeholders.',
        imported: '{rates} rates imported for {markets} countries.',
        importFailed: 'The rate card was not imported.',
        empty: 'No rates yet. Until a rate card is imported, message costs are not calculated.',
        market: 'Market',
        category: 'Category',
        price: 'Price per message',
        tier: 'Monthly tier',
        validity: 'Valid',
        since: 'from {from}',
        between: '{from} – {to}',
        importedAt: 'Imported',
    },
    logo: {
        title: 'Logo',
        hint: 'PNG, JPEG, WebP or SVG, up to 2 MB. Shown in the sidebar and on the sign-in page.',
        uploaded: 'Logo updated',
        removed: 'Logo removed',
        remove: 'Remove logo',
    },
    region: {
        title: 'Company region',
        description:
            'The country your company is registered in. It decides the currency and tax of your invoices; your team’s language and time zone stay separate.',
        country: 'Country',
        billingTry:
            'Billing: Turkish lira with {tax}, by card through PayTR or bank transfer.',
        billingUsd: 'Billing: US dollars.',
        locked: 'Your company has billing documents, so the region can no longer be changed here.',
        contactSupport: 'Ask Messora support',
        changeNote: 'New proformas use the currency and tax of the new region.',
        saved: 'Company region saved.',
    },
    general: {
        organization: 'Organisation',
        organizationName: 'Organisation name',
        organizationHint:
            'Shown in the panel, in e-mails and on the sign-in page.',
        readReceipts: 'Read receipts and typing',
        readReceiptsHint:
            'Tell WhatsApp customers their messages were read (blue ticks) and that an agent is typing, as soon as someone opens or answers the conversation.',
        regional: 'Language and region',
        regionalHint:
            'Defaults for new users; everyone can choose their own in their profile.',
        defaultLocale: 'Default language',
        defaultTimezone: 'Default time zone',
        dateFormat: 'Date format',
        timeFormat: 'Time format',
        timeFormats: { '24h': '24-hour (14:30)', '12h': '12-hour (2:30 PM)' },
        example: 'Example: {value}',
        saved: 'Settings saved',
    },
    security: {
        twoFactor: 'Two-factor authentication',
        twoFactorHint:
            'Roles selected here must set up an authenticator app before they can use the panel. Nobody is required by default.',
        requiredFor: 'Required for',
        noneRequired: 'Not required for any role',
        sessions: 'Sessions',
        idleHours: 'Sign out after inactivity (hours)',
        lifetimeDays: 'Maximum session length (days)',
        roles: {
            owner: 'Owner',
            admin: 'Admin',
            manager: 'Manager',
            agent: 'Agent',
        },
    },
    email: {
        title: 'Outgoing e-mail',
        description:
            'Used for invitations, password resets and automation e-mails. Without it, invitation links are shown in the panel to copy.',
        managedByEnv:
            'E-mail is configured with SMTP_* environment variables on the server. Remove SMTP_HOST to manage it here.',
        enabled: 'E-mail is on',
        disabled: 'E-mail is off',
        host: 'SMTP server',
        hostPlaceholder: 'smtp.example.com',
        port: 'Port',
        portHint: 'Leave empty for the default of the security mode.',
        security: 'Security',
        tls: {
            starttls: 'STARTTLS (port 587)',
            tls: 'TLS (port 465)',
            none: 'None (local test servers only)',
        },
        username: 'Username',
        password: 'Password',
        passwordKeep: 'Stored — leave empty to keep it',
        from: 'Sender',
        fromPlaceholder: 'Acme <no-reply@acme.com>',
        test: 'Send a test e-mail',
        testTo: 'Send the test to',
        testSent: 'Test e-mail sent to {to}',
        turnOff: 'Turn e-mail off',
        saved: 'E-mail settings saved',
    },
    quietHours: {
        title: 'Quiet hours',
        description:
            'Campaign and automation messages that fall inside the window wait until it ends.',
        enabled: 'Hold campaign and automation messages during quiet hours',
        start: 'Starts',
        end: 'Ends',
        overnight: 'Ends the next day.',
        days: 'Days',
        daysHint:
            'The days a window starts on: 22:00–08:00 on Friday ends on Saturday morning.',
        timeZone: 'Time zone',
        timeZoneHint: 'Quiet hours follow the workspace time zone.',
        changeTimeZone: 'Change in Language and time',
        status: {
            off: 'Off',
            active: 'Quiet now until {end}',
            next: 'Next window: {start} – {end}',
            none: 'No window in the coming week',
        },
        whatWaits: 'What waits',
        affected:
            'A running campaign pauses and resumes by itself when the window ends. An automation’s send step is moved to the window’s end.',
        notAffected:
            'Not affected: inbox replies, the AI’s conversation replies, consent confirmations and messages sent through the API.',
        saved: 'Quiet hours saved',
    },
};
export default settings;
