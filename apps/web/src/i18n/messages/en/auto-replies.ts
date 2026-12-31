/** Settings › Automatic replies and the label in the chat. */
const autoReplies = {
    notice: {
        title: 'Recognition can be wrong',
        text: 'WhatsApp does not say that a message was sent automatically; Messora infers it from signals. A real customer message can be taken for an automatic one, and an automatic one can be missed. The team can correct every label in the chat with one click.',
    },
    scope: {
        label: 'Settings for',
        all: 'All numbers',
        own: 'own settings',
        shared: 'This number uses the shared settings. If you change and save something here, it gets settings of its own.',
        overridden:
            'This number has settings of its own; changes to the shared ones do not affect it.',
        reset: 'Use the shared settings',
        resetConfirm:
            'This number’s own settings are deleted and the shared ones apply.',
        resetDone: 'The number now uses the shared settings',
    },
    title: 'Recognising automatic replies',
    description:
        'For the greeting and away messages that customers’ WhatsApp Business app sends on its own.',
    saved: 'Automatic reply settings saved',
    mode: {
        label: 'What to do',
        off: {
            title: 'Off',
            hint: 'No message is labelled.',
        },
        onlyLabel: {
            title: 'Only label',
            hint: 'The chat shows the label “Automatic reply” and the customer does not count as waiting; nothing else changes.',
        },
        apply: {
            title: 'Label and apply effects',
            hint: 'The effects you choose below apply too.',
        },
    },
    detection: {
        title: 'Signals',
        hint: 'Answers to buttons and lists, reactions, media and opt-outs never count as automatic.',
    },
    signals: {
        timing: {
            title: 'Immediate reply',
            hint: 'The reply came this many seconds after our message was delivered.',
        },
        phrase: {
            title: 'Typical phrase',
            hint: 'The message contains a phrase from the list below.',
        },
        repeated: {
            title: 'Same text again',
            hint: 'The same person sent the same text before (20 characters or more).',
        },
        not_read: {
            title: 'Our message was not read yet',
            hint: 'The reply came within two minutes, before our message was read. It looks the same for people who turned read receipts off.',
        },
        from: 'From (s)',
        to: 'To (s)',
    },
    sensitivity: {
        title: 'How many signals must agree',
        hint: 'A low number finds more automatic messages but may also label real customers. Recommended: 2.',
        one: 'With a single signal real customer messages are likely to be labelled.',
    },
    phrases: {
        title: 'Phrases',
        hint: 'Write plain text. Case, accents and punctuation do not matter, and the last word may go on.',
        add: 'New phrase',
        addButton: 'Add',
        exists: 'This phrase is in the list.',
        short: 'Write at least 3 letters or digits.',
        own: 'Your phrases',
        remove: 'Remove “{phrase}”',
        removed: '{count} removed',
        restore: 'Restore',
    },
    effects: {
        title: 'Effects',
        hint: 'The person’s next real message always counts normally.',
        unread: {
            title: 'Not counted as unread',
            hint: 'It is not among those waiting for an answer either.',
        },
        notifications: {
            title: 'No notifications',
            hint: 'Nobody in the team is notified of it.',
        },
        campaign: {
            title: 'Not a campaign reply',
            hint: 'Campaign results show these as a separate number.',
        },
        automation: {
            title: 'AI and automations do not answer',
            hint: 'The message starts no automation.',
        },
        tag: {
            title: 'Tag the contact',
            hint: 'Choose a tag or type a new one. It is only for information and filtering; it stops no message.',
            noAccess: 'Seeing tags needs access to contacts.',
        },
    },
    ai: {
        title: 'Ask the AI when undecided',
        enabled: 'Let the AI judge undecided messages',
        notice: 'Each question uses AI credits, and the last few messages of the conversation go to your AI provider. Only messages with some signals, but not enough, are asked about. If the AI is unsure or does not answer, or there is no credit, the message counts as real.',
        limit: 'Monthly limit (messages)',
        used: '{count} message asked about this month.|{count} messages asked about this month.',
        unavailable:
            'AI is off for the workspace; nothing is asked until it is on.',
        settings: 'AI settings',
        shared: 'The AI setting and its monthly limit are shared by all numbers; change them under “All numbers”.',
    },
    preview: {
        title: 'Preview',
        hint: 'Which messages of the last 7 days the settings on this page would label. Works without saving and changes nothing.',
        run: 'Preview',
        result: '{marked} of {checked} messages would be labelled.',
        undecided:
            '{count} message has only some signals; the AI is asked about it when it is on.|{count} messages have only some signals; the AI is asked about them when it is on.',
        truncated:
            'There are many messages, so only the newest were looked at.',
        stale: 'The settings changed; preview again for the current result.',
        hidden: 'Seeing the texts needs access to all conversations.',
        open: 'Open conversation',
    },
    recount: {
        title: 'Recount past campaigns',
        hint: 'Separates the automatic ones from the campaign replies of the last 30 days. Only campaigns whose delivery times are known change; nobody is notified and no automation starts.',
        run: 'Recount',
        confirm:
            'The reply counts of campaigns may change. This cannot be undone as a whole; you can correct single messages in the chat.',
        needsEffect: 'First turn on “Not a campaign reply” and save.',
        done: '{checked} replies checked; {changed} were automatic and no longer count.',
        unreliable:
            'Left as they are, since delivery times are missing: {names}',
        more: 'There are more replies to check; run it again.',
    },
    chat: {
        label: 'Automatic reply',
        why: 'Why it is labelled',
        reasons: {
            timing: 'It came {count} s after your message was delivered',
            timingPlain: 'It came right after your message was delivered',
            phrase: 'It contains “{phrase}”',
            phrasePlain: 'It contains a typical phrase',
            repeated: 'This person sent the same text before',
            not_read: 'Your message had not been read by then',
            ai: 'The AI took it for automatic',
            agent: 'A team member said it is automatic',
            same_text: 'The team marked the same text of this person before',
        },
        guess: 'This is a guess and can be wrong.',
        settings: 'Automatic reply settings',
        markReal: 'Real message',
        markAutomatic: 'Mark as automatic reply',
        markedReal: 'Corrected to a real message',
        markedAutomatic: 'Marked as an automatic reply',
    },
    campaign:
        '{count} person sent an automatic reply; it does not count as a reply.|{count} people sent an automatic reply; these do not count as replies.',
};
export default autoReplies;
