/** The ClickFix connection (docs/CLICKFIX.md). */
const clickfix = {
<<<<<<< HEAD
    suggest: {
        title: 'Want all support requests in one place?',
        line: 'Need a full support inbox? ClickFix connects to Messora without writing code.',
        price: 'The connection is free; a Messora plan is paid.',
        open: 'See the connection',
        dismiss: 'Hide the ClickFix suggestion',
    },
=======
>>>>>>> origin/main
    connect: {
        metaTitle: 'Connect ClickFix',
        title: 'ClickFix wants to connect to your WhatsApp numbers in Messora',
        about: 'ClickFix is an AI-assisted customer support platform that brings requests from WhatsApp, email, web chat and other channels into one inbox.',
        organization: 'ClickFix organisation',
        organizationHint:
            'The name ClickFix gave. Approve only if you started the connection yourself.',
        workspace: 'Workspace',
        switch: 'Use another workspace',
        test: 'Test',
        accessTitle: 'What ClickFix can do on the numbers you open',
        access: {
            read: 'See the conversations, messages, files and contacts of these numbers',
            write: 'Write to customers and send approved templates',
            close: 'Close and reopen conversations; this shows on both sides',
            never: 'Your other numbers, campaigns, billing and members stay closed to it.',
        },
        replaces:
            'This organisation is connected already. The new connection replaces the old one once ClickFix has finished setting it up.',
        planTitle: 'Your plan does not include this connection',
        planBody:
            'The connection uses the Public API and webhooks. Choose a plan that has both, then come back to ClickFix.',
        planButton: 'See the plans',
        installTitle: 'Install the ClickFix extension first',
        installBody:
            'It is free with a paid Messora plan. Your request is kept for 30 minutes; you continue here after installing.',
        installButton: 'Open ClickFix in the Market',
        noNumbers:
            'This workspace has no WhatsApp number yet. Connect one first, then start again in ClickFix.',
        support: 'Support sessions cannot connect apps.',
        approve: 'Connect',
        approving: 'Connecting…',
        deny: 'Cancel',
        redirect: 'You then go back to ClickFix (getclickfix.com).',
        errorTitle: 'ClickFix could not be connected',
        noPermission:
            'Only members who may manage extensions can connect ClickFix. Ask an administrator of this workspace.',
        toPanel: 'Go to the panel',
    },
    numbers: {
        title: 'Numbers open to ClickFix',
        hint: 'Agents of both sides can always write on these numbers.',
        inUse: 'Open to another connection',
        owner: 'Who should give the automatic replies?',
        ownerHint:
            'Only one side answers automatically, so a customer never gets two answers. Buttons of messages Messora sent always work in Messora.',
        owners: { messora: 'Messora', clickfix: 'ClickFix', off: 'Nobody' },
        advanced: 'Advanced',
        ai: 'AI replies',
        automations: 'Automations (greeting, out of hours)',
    },
    panel: {
        title: 'Connections',
        empty: 'No ClickFix organisation is connected yet. Start the connection in ClickFix: Channels → WhatsApp → Messora.',
        open: 'Open ClickFix',
        waiting: '{organization} is waiting to be connected.',
        continue: 'Continue',
        since: 'Connected since {date}',
        save: 'Save',
        saved: 'Saved. ClickFix has been told.',
        disconnect: 'Disconnect',
        disconnectTitle: 'Disconnect {organization}?',
        disconnectBody:
            'ClickFix no longer sees or answers the conversations of these numbers. Your conversations and messages stay in Messora, and Messora gives the automatic replies again.',
        disconnected: 'Disconnected.',
    },
    thread: {
        byClickfix: 'Automatic replies by ClickFix',
        pause: 'Pause automatic replies',
        pauseHint:
            'The AI and the automations of Messora and ClickFix go silent in this conversation.',
        resume: 'Resume automatic replies',
        resumeHint:
            'The automatic replies of both sides stopped because an agent wrote. They also resume by themselves when the conversation is closed and the customer writes again.',
        paused: 'Automatic replies are paused.',
        resumed: 'Automatic replies are on again.',
    },
    advanced: {
        title: 'Somebody else has answered meanwhile',
        body: '{author} wrote to the customer while you were typing. Your message was not sent.',
        send: 'Send anyway',
        back: 'Back to my message',
    },
    authors: {
        ai: 'AI',
        automation: 'Automation',
        phone: 'WhatsApp Business app',
    },
};

export default clickfix;
