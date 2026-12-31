const aiApps = {
    packs: {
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
            desc: 'Departments, members and routing; transfer or take conversations and set your status (the classifier and company-wide settings stay in the panel).',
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
    title: 'AI apps',
    heroTitle: 'Work with Messora from your AI app',
    heroBody:
        'Ask Claude, ChatGPT or Cursor who is waiting for a reply, or have them prepare a campaign. They work in this workspace as you, with your role’s permissions.',
    connect: 'Connect an app',
    connectHint: 'You do this once per app, best on your computer.',
    other: 'Another app',
    otherNote: 'Any app that takes a remote MCP server',
    claudeCodeNote: 'In the terminal',
    setupTitle: 'Connect {app}',
    step: {
        copy: 'Copy your Messora address',
        run: 'Run this in the terminal',
        add: 'Add it in {app}',
        addOther: 'Add it in the app',
        allow: 'Allow it in Messora',
        allowBody:
            'The app opens Messora in the browser. Sign in, check what it may do and choose “Allow access”.',
        done: 'It then appears here, and you can disconnect it at any time.',
    },
    how: {
        other: 'Look for “remote MCP server” or “custom connector” in its settings and paste the address. If it asks for authentication, choose OAuth.',
        claude: 'Settings → Connectors → Add custom connector, paste the address.',
        chatgpt:
            'Settings → Apps & Connectors → Create (developer mode), paste the address, authentication OAuth.',
        cursor: 'Settings → Tools & MCP → New MCP server, enter the address as its url.',
        vscode: 'Command Palette → “MCP: Add Server” → HTTP, paste the address.',
    },
    copy: 'Copy',
    copied: 'Copied',
    send: 'Send to my computer',
    connected: 'Connected apps',
    none: 'No app is connected yet.',
    mine: 'My apps',
    everyone: 'All members',
    lastUsed: 'Last used {when}',
    neverUsed: 'Not used yet',
    ended: 'Disconnected',
    unverified: 'Unverified',
    unverifiedBody:
        'Messora does not recognise this app. Disconnect it if you did not connect it yourself.',
    may: 'It may use',
    facts: {
        member: 'Member',
        since: 'Connected',
        used: 'Last used',
        calls: 'Requests so far',
        host: 'Address',
    },
    disconnect: 'Disconnect',
    confirmTitle: 'Disconnect {app}?',
    confirmBody:
        'The app loses access at once. It can connect again only after someone allows it again.',
    disconnected: 'App disconnected.',
    can: 'What apps can do',
    canHint:
        'When you connect an app you choose which of these it gets. Deleting things, members and roles, payments, security settings and data exports are never open to apps.',
    readOnly: 'Read only',
    notInPlan: 'Not in your plan',
    notForRole: 'Nothing for your role',
    keptTitle: 'Your plan no longer includes this',
    keptBody:
        'The apps below cannot work at the moment. You can still disconnect them.',
};
export default aiApps;
