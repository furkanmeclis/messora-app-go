/** The MCP server: consent screen, connected apps, admin list. */
const mcp = {
    categories: {
        contacts: {
            name: 'Contacts',
            desc: 'Searching, adding, updating and restoring contacts; changing their message consent; tags, groups, segments, notes.',
        },
        inbox: {
            name: 'Inbox',
            desc: 'Reading, answering, assigning, handing over and closing conversations; sending the AI’s drafts; internal notes, quick replies.',
        },
        messaging: {
            name: 'Messages',
            desc: 'Send WhatsApp messages and approved templates.',
        },
        templates: {
            name: 'Templates and offers',
            desc: 'List templates, create and change template drafts and offers.',
        },
        campaigns: {
            name: 'Campaigns',
            desc: 'Campaign drafts, checks, test messages, starting and scheduling, pausing, cancelling; results.',
        },
        automations: {
            name: 'Automations',
            desc: 'Create automations, switch them on and off.',
        },
        webhooks: {
            name: 'Webhooks',
            desc: 'Configure webhook endpoints and test them.',
        },
        library: {
            name: 'Media library',
            desc: 'Seeing the workspace’s files; renaming, moving and sharing them; folders.',
        },
        insights: {
            name: 'Search and analytics',
            desc: 'Overview and insights, quiet hours, Meta prices, referrals, the status of data requests and, for providers, the usage of their customers; search and your notifications in the areas you allow here.',
        },
        market: {
            name: 'Market',
            desc: 'Read the Market’s extensions with their states, their connections and what they added, recommend one with its Market link, and read and change an installed extension’s settings except sensitive ones (installing, buying and removing stay in the Market).',
        },
        ai_profiles: {
            name: 'AI profiles',
            desc: 'Read and change AI profiles; hand a conversation to the AI or take it back.',
        },
        support: {
            name: 'Support',
            desc: 'Your workspace’s support tickets with Messora: read, open and reply.',
        },
        departments: {
            name: 'Departments',
            desc: 'Departments, members and routing; transfer or take conversations and set your status (your own routing system and company-wide settings stay in the panel).',
        },
        tickets: {
            name: 'Tickets',
            desc: 'Read, open and change tickets, write to their contact and add notes.',
        },
        knowledge: {
            name: 'Knowledge base',
            desc: 'The sources, pages and answers your AI replies from: reading, adding and changing them.',
        },
        iys: {
            name: 'İYS',
            desc: 'Whether İYS applies, the opt-outs to report and what templates lack; credentials are never shown.',
        },
        stores: {
            name: 'Stores',
            desc: 'Your connected online stores and the orders of a conversation’s customer.',
        },
        workspace: {
            name: 'Workspace and team',
            desc: 'Workspace settings, members and roles, AI usage and failed jobs. Read only, without e-mail addresses.',
        },
    },
    consent: {
        metaTitle: 'Connect an app',
        title: '{client} wants to work in your Messora workspace',
        subtitle:
            'It will act as you, with exactly your role’s permissions, until you disconnect it.',
        verified: 'Recognised app',
        unverified: 'Unverified app',
        unverifiedBody:
            'Messora does not recognise this app. Continue only if you started this connection yourself and trust the app.',
        claims: 'This app calls itself {brand}, but its codes go to {host}, not to {brand}. Do not continue unless you are sure.',
        claimsMetadata:
            'This app calls itself {brand}, but its details come from {host} and its codes go to {redirect}, not to {brand}. Do not continue unless you are sure.',
        metadataHost: 'App details from',
        workspace: 'Workspace',
        signedInAs: 'Signed in as {name} · {email}',
        switch: 'Use another workspace',
        accessTitle: 'It will be able to',
        accessHint:
            'Only within your role. Deleting the workspace, members and roles, billing, API keys, security settings and data exports are never available to apps.',
        tools: '{count} tool|{count} tools',
        readOnly: 'Read only',
        notInPlan: 'Not in your plan',
        noneForRole: 'Nothing for your role',
        redirect: 'Afterwards you go back to {host}.',
        existing:
            'You connected this app before: allowing again updates its access.',
        approve: 'Allow access',
        deny: 'Cancel',
        approving: 'Connecting…',
        planTitle: 'Your plan does not include the MCP server',
        planBody:
            'Upgrade the workspace’s plan to connect AI apps such as Claude, ChatGPT or Cursor.',
        errorTitle: 'This connection cannot continue',
        back: 'Back to the app',
        toPanel: 'Go to Messora',
        support:
            'Support sessions cannot connect apps. Sign in as yourself to continue.',
    },
    page: {
        endpointTitle: 'MCP address',
        endpointHint:
            'Add this address to your AI app as a remote MCP server (custom connector). The app then opens Messora so that you can allow it.',
        copy: 'Copy',
        copied: 'Address copied',
        howTitle: 'How to connect',
        how: {
            claude: 'Settings → Connectors → Add custom connector, paste the address.',
            chatgpt:
                'Settings → Apps & Connectors → Create (developer mode), paste the address, authentication OAuth.',
            cursor: 'Settings → Tools & MCP → New MCP server, enter the address as its url.',
            vscode: 'Command Palette → “MCP: Add Server” → HTTP, paste the address.',
        },
        packsTitle: 'Tool packs',
        packsHint: 'With every pack, {count} tools are available to you.',
        locked: 'Not in plan',
        notInstalled: 'Not installed',
        paused: 'Paused',
        requiresInactive: 'Needs another extension',
        mine: 'My apps',
        workspace: 'All members',
        listTitle: 'Connected apps',
        columns: {
            app: 'App',
            member: 'Member',
            access: 'Access',
            lastUsed: 'Last used',
            calls: 'Calls',
            connected: 'Connected',
            status: 'Status',
        },
        active: 'Connected',
        revoked: 'Disconnected',
        never: 'Never',
        disconnect: 'Disconnect',
        confirmTitle: 'Disconnect {client}?',
        confirmBody:
            'The app loses access at once. It can connect again only after someone allows it again.',
        disconnected: 'App disconnected',
        emptyTitle: 'No connected apps yet',
        emptyBody:
            'Add the MCP address to Claude, ChatGPT, Cursor or another AI app to work with Messora from there.',
        unverified: 'Unverified',
        all: 'All packs',
    },
    admin: {
        title: 'MCP connections',
        description:
            'AI apps connected to workspaces through the MCP server; disconnect any of them.',
        search: 'App, member e-mail or company',
        active: 'Live connections',
        tenants: 'Companies',
        calls: 'Tool calls',
        status: { all: 'All', active: 'Connected', revoked: 'Disconnected' },
        columns: {
            company: 'Company',
            app: 'App',
            member: 'Member',
            access: 'Access',
            lastUsed: 'Last used',
            calls: 'Calls',
            connected: 'Connected',
            status: 'Status',
        },
        revoke: 'Disconnect',
        confirmTitle: 'Disconnect this app?',
        confirmBody:
            'Every token of the connection ends at once; the workspace’s audit log records it.',
        revoked: 'Disconnected',
        empty: 'No connections',
    },
    gate: {
        title: 'Admin MCP',
        description:
            'Connect an AI app such as Claude to the admin panel: it triages errors, works the support inbox and reads the figures, as you.',
        endpointTitle: 'Admin MCP address',
        endpointHint:
            'Add this address to your AI app as a remote MCP server (custom connector). The app opens this panel so that you can allow it; two-factor sign-in is required.',
        warning:
            'Ticket replies the app writes reach customers by e-mail at once. Every tool call, reads included, is written to the audit log.',
        toolsTitle: 'Tools',
        groups: {
            errors: 'Errors',
            mobile: 'Mobile app',
            support: 'Support',
            companies: 'Companies and users',
            system: 'System',
            google: 'Google and acquisition',
        },
        readOnly: 'Read only',
        writes: 'Changes data',
        connectionsTitle: 'Connections',
        columns: {
            app: 'App',
            admin: 'Admin',
            calls: 'Calls',
            lastUsed: 'Last used',
            connected: 'Connected',
            status: 'Status',
        },
        mine: 'You',
        status: { active: 'Connected', revoked: 'Disconnected' },
        revoke: 'Disconnect',
        confirmTitle: 'Disconnect this app?',
        confirmBody:
            'All of the connection’s tokens end at once; the app has to be allowed again.',
        revoked: 'Connection ended',
        empty: 'No app is connected yet',
        consent: {
            metaTitle: 'Connect an app to the admin panel',
            title: '{client} wants to work in the Messora admin panel',
            subtitle:
                'It will act as you, with platform admin rights, until you disconnect it. Two-factor sign-in stays required.',
            accessTitle: 'It will be able to',
            accessHint:
                'Billing, payments, plans, admin accounts and settings are never available to apps.',
            reply: 'Support replies it writes go to customers at once.',
        },
    },
    via: 'via {client} (MCP)',
};

export default mcp;
