const assistant = {
    title: 'AI assistant',
    subtitle:
        'Ask about your workspace. It works with your role’s permissions; changes run only after you approve them.',
    newChat: 'New chat',
    threads: 'Chats',
    noThreads: 'No chats yet.',
    noThreadsBody: 'Ask your first question to start one.',
    untitled: 'New chat',
    rename: 'Rename',
    renameTitle: 'Rename the chat',
    renameLabel: 'Title',
    renamed: 'Chat renamed.',
    remove: 'Delete',
    removeTitle: 'Delete this chat?',
    removeBody: 'The chat and its messages are deleted. This cannot be undone.',
    removed: 'Chat deleted.',
    chatActions: 'Chat actions',
    placeholder: 'Ask about contacts, conversations, templates…',
    send: 'Send',
    stop: 'Stop',
    disclaimer:
        'The assistant can make mistakes; check important answers. Every change waits for your approval.',
    thinking: 'Thinking…',
    welcome: {
        title: 'Hello {name}, how can I help?',
        body: 'I can look things up in your workspace and prepare changes for you to approve.',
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
    },
    approval: {
        title: 'Approve this action?',
        body: 'The assistant wants to run “{tool}” as you. It is recorded in the audit log.',
        approve: 'Approve and run',
        deny: 'Decline',
    },
    status: {
        cancelled: 'Stopped.',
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
        generic: 'The assistant could not answer. Try again.',
    },
    unavailable: {
        ai_disabled: {
            title: 'AI is turned off',
            body: 'An admin can turn on AI in the workspace’s AI settings.',
        },
        budget_exceeded: {
            title: 'The monthly AI budget is used up',
            body: 'An admin can raise the budget in the AI settings, or wait for next month.',
        },
        credits_exhausted: {
            title: 'The AI credits are used up',
            body: 'The assistant pauses until the credits renew.',
        },
        not_configured: {
            title: 'The assistant is not set up yet',
            body: 'Messora has not chosen the assistant’s AI model yet. Try again later.',
        },
        support_session: {
            title: 'Not in support sessions',
            body: 'The assistant works only in the members’ own sessions.',
        },
        not_in_plan: {
            title: 'Not in your plan',
            body: 'The workspace’s plan does not include the AI assistant.',
        },
    },
    copy: 'Copy',
    copied: 'Copied.',
};
export default assistant;
