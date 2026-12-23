/** The in-panel AI assistant. */
const assistant = {
    title: 'AI assistant',
    subtitle:
        'Ask about your workspace. It works with your role’s permissions; changes run only after you approve them.',
    open: 'Ask the assistant',
    openShort: 'Assistant',
    fullPage: 'Open as a page',
    close: 'Close',
    newChat: 'New chat',
    threads: 'Chats',
    noThreads: 'No chats yet.',
    untitled: 'New chat',
    rename: 'Rename',
    renameTitle: 'Rename the chat',
    renameLabel: 'Title',
    renamed: 'Chat renamed.',
    remove: 'Delete',
    removeTitle: 'Delete this chat?',
    removeBody: 'The chat and its messages are deleted. This cannot be undone.',
    removed: 'Chat deleted.',
    placeholder: 'Ask about contacts, conversations, templates…',
    send: 'Send',
    stop: 'Stop',
    disclaimer:
        'The assistant can make mistakes; check important answers. Every change waits for your approval.',
    thinking: 'Thinking…',
    welcome: {
        title: 'Hello {name}, how can I help?',
        body: 'I can look things up in your workspace and prepare changes for you to approve.',
        short: 'Ask and I will look. Changes run once you approve them.',
    },
    suggestions: {
        unread: {
            title: 'Waiting conversations',
            prompt: 'Which conversations are waiting for a reply? Summarise them briefly.',
        },
        contacts: {
            title: 'New contacts',
            prompt: 'Which contacts were added recently? List them in a table.',
        },
        templates: {
            title: 'Approved templates',
            prompt: 'Which message templates are approved and ready to send?',
        },
        campaigns: {
            title: 'Campaign results',
            prompt: 'How did the latest campaigns perform? Compare their results.',
        },
        extensions: {
            title: 'Extensions',
            prompt: 'Which extensions are there?',
        },
        installedExtensions: {
            title: 'Installed extensions',
            prompt: 'Which extensions are installed, and do their connections work?',
        },
        aiProfiles: {
            title: 'AI profiles',
            prompt: 'Which AI profiles do we have, and which numbers do they answer?',
        },
        aiProfileHandoff: {
            title: 'Handing over to the team',
            prompt: 'When does the AI hand a conversation to the team?',
        },
        supportTickets: {
            title: 'Support tickets',
            prompt: 'Which of our support tickets are open? Summarise them.',
        },
        supportWaiting: {
            title: 'Support replies',
            prompt: 'Has Messora’s support team answered any of our tickets?',
        },
    },
    tool: {
        running: 'Running',
        done: 'Done',
        error: 'Failed',
        pending: 'Waits for your approval',
        denied: 'Declined',
        cancelled: 'Not run',
        items: '{count} item|{count} items',
        write: 'Changes data',
        details: 'Details',
        args: 'Arguments',
        result: 'Result',
    },
    approval: {
        title: 'Approve this action?',
        body: 'The assistant wants to run “{tool}” as you. It is recorded in the audit log.',
        approve: 'Approve and run',
        deny: 'Decline',
        privacy: 'Privacy declaration of “{name}” (version {version})',
        privacyAccept:
            'Approving installs it and accepts the full declaration for the workspace.',
        privacyFull: 'Read the full declaration',
    },
    status: {
        cancelled: 'Stopped.',
        maxSteps: 'Stopped after the step limit.',
    },
    errors: {
        AI_CREDITS_EXHAUSTED: 'The workspace’s AI credits are used up.',
        AI_BUDGET_EXCEEDED: 'The workspace’s monthly AI budget is used up.',
        AI_BUSY: 'The AI provider is busy. Try again in a moment.',
        AI_REFUSED: 'The model declined to answer.',
        AI_DISABLED: 'AI is turned off for the workspace.',
        ASSISTANT_BUSY: 'The assistant is still answering in this chat.',
        ASSISTANT_RATE_LIMITED:
            'Too many questions in a minute. Wait a moment.',
        ASSISTANT_NOT_CONFIGURED: 'The assistant has no AI model yet.',
        network: 'The connection was lost. Try again.',
        gone: 'This chat no longer exists.',
        generic: 'The assistant could not answer. Try again.',
    },
    unavailable: {
        ai_disabled: {
            title: 'AI is turned off',
            body: 'Turn on AI in the workspace’s AI settings to use the assistant.',
            action: 'AI settings',
        },
        budget_exceeded: {
            title: 'The monthly AI budget is used up',
            body: 'Raise the budget in the AI settings or wait for next month.',
            action: 'AI settings',
        },
        credits_exhausted: {
            title: 'The AI credits are used up',
            body: 'The assistant pauses until the credits renew or more are added.',
            action: 'Plan and credits',
        },
        not_configured: {
            title: 'The assistant is not set up yet',
            body: 'Messora has not chosen the assistant’s AI model yet. Try again later.',
            action: '',
        },
        support_session: {
            title: 'Not in support sessions',
            body: 'The assistant works only in the members’ own sessions.',
            action: '',
        },
        not_in_plan: {
            title: 'Not in your plan',
            body: 'The AI assistant comes with the Growth, Pro and Enterprise plans.',
            action: 'See plans',
        },
    },
    usage: '{credits} credits',
    via: 'via the AI assistant',
    copy: 'Copy',
    copied: 'Copied.',
    tools: '{count} tool available|{count} tools available',
    admin: {
        title: 'Assistant usage',
        description:
            'How much each workspace uses the in-panel AI assistant: answers, tool calls, tokens and the AI credits they cost (no message text).',
        days: 'Last {count} days',
        search: 'Search workspaces',
        empty: 'No workspace used the assistant in this period.',
        cols: {
            tenant: 'Workspace',
            tenants: 'Workspaces',
            members: 'Members',
            turns: 'Answers',
            toolCalls: 'Tool calls',
            tokens: 'Tokens (in / out)',
            credits: 'Credits',
            cost: 'Cost (USD)',
            errors: 'Errors',
            lastUsed: 'Last used',
        },
        modelTitle: 'AI assistant model',
        modelHint:
            'The key and model the in-panel assistant answers with. Without a choice it uses the default model above. Calls are paid with the workspace’s AI credits.',
        model: 'Model',
        useDefault: 'Default model',
        toolsHint:
            'Choose a model that calls tools well (e.g. Claude Sonnet, GPT-5): the assistant works through the MCP tools.',
    },
};

export default assistant;
