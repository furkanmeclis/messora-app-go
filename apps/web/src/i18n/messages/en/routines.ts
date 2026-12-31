/** What Ora does by itself, remembers and suggests (docs/ASSISTANT.md). */
const routines = {
    title: 'Ora’s own work',
    subtitle:
        'What Ora does by itself for you. It reads and prepares; nothing is sent or changed without your approval.',
    back: 'Back to Ora',
    link: 'Ora’s own work',
    settingsLink: 'Ora’s settings',
    empty: 'Ora does nothing by itself yet.',
    emptyHint:
        'Add something below, or write to Ora: “Every weekday at 10 give me a summary”.',
    everyDay: 'Every day',
    weekdays: 'Weekdays',
    at: '{days} at {time}',
    zone: 'Time zone: {zone}',
    next: 'Next: {when}',
    kinds: {
        summary: 'Summary of the night',
        suggestions: 'Suggestions for the AI profiles',
        task: 'Job of your own',
    },
    kindHints: {
        summary:
            'What the AI answered, where it struggled, who still waits and which questions stayed open. On a quiet day there is no summary.',
        suggestions:
            'Looks at questions the AI could not answer and at your team’s replies, and proposes texts for the AI profiles. You decide about each one.',
        task: 'Describe in your own words what Ora should do each time.',
    },
    add: 'Add',
    addTitle: 'Add: {kind}',
    edit: 'Change',
    editTitle: 'Change: {kind}',
    save: 'Save',
    name: 'Name',
    instructions: 'What should Ora do?',
    instructionsHint:
        'For example: List the open tickets and say which are urgent.',
    days: 'Days',
    time: 'Time',
    timezone: 'Time zone',
    chooseDay: 'Choose at least one day.',
    cost: 'About {run} AI credits each time, about {month} a month.',
    costUnknown: 'It is not known how many AI credits this uses.',
    costMeasured: 'Measured on your workspace’s last runs.',
    costNote:
        'When credits run low, this stops first: the rest is kept for the AI profiles that answer customers.',
    added: 'Added.',
    saved: 'Saved.',
    deleted: 'Deleted.',
    pause: 'Pause',
    start: 'Start again',
    runNow: 'Run now',
    started: 'Started. The result appears here.',
    delete: 'Delete',
    deleteTitle: 'Delete this?',
    deleteBody:
        'Ora stops doing it and its past runs are deleted. A chat it wrote into stays.',
    status: {
        active: 'On',
        paused: 'Paused',
        stopped: 'Stopped',
    },
    stop: {
        no_access: 'Stopped: your role no longer allows it.',
        failing:
            'Stopped: it failed three times in a row. Start it again to try once more.',
    },
    runs: 'Last runs',
    noRuns: 'It has not run yet.',
    runStatus: {
        queued: 'Starting',
        running: 'Running',
        done: 'Done',
        nothing: 'Nothing to report',
        missed: 'Missed',
        skipped: 'Skipped',
        failed: 'Failed',
    },
    credits: '{credits} credits',
    openChat: 'Open in the chat',
    waits: 'A change waits for your approval',
    openSummary: 'Open the summary',
    why: {
        missed: 'Messora was not reachable at that time. It is not made up for.',
        AI_CREDITS_LOW:
            'AI credits are low: the rest is kept for the profiles that answer customers.',
        AI_CREDITS_EXHAUSTED: 'The AI credits are used up.',
        AI_DISABLED: 'AI is switched off for the workspace.',
        ASSISTANT_NOT_CONFIGURED: 'Ora has no AI model at the moment.',
        NOT_IN_PLAN: 'Ora is not in your plan at the moment.',
        READ_ONLY: 'The workspace is read-only.',
        NO_ACCESS: 'Your role no longer allows it.',
        LOST: 'It was interrupted.',
        other: 'Something went wrong.',
    },
    summary: {
        title: 'Summary',
        period: '{from} – {to}',
        comment: 'Ora’s comment',
        counted:
            'The figures are counted by Messora, the comment is AI-written.',
        reasons: 'Why the AI handed over',
        questions: 'What it could not answer',
        asked: '{count} conversation|{count} conversations',
        conversations: 'in {count} conversation|in {count} conversations',
        since: 'longest since {when}',
        close: 'Close',
    },
    items: {
        waiting: 'Customers waiting for an answer',
        unanswered: 'Questions without an answer',
        handovers: 'Conversations handed over',
        team_silent: 'Questions your team did not answer in time',
        ai_replies: 'Answers of the AI',
    },
    personal: {
        title: 'Ora’s settings',
        subtitle:
            'Only you see this page. Nobody else reads it, not even your workspace’s admins.',
        memoryTitle: 'Memory',
        memoryHint:
            'Ora remembers how you like to work across chats, for example “keep answers short”. It asks before it remembers something. Customers’ data, passwords, health and other sensitive data are not kept.',
        memoryLabel: 'Remember my preferences',
        memoryOff:
            'While it is off, nothing is added and nothing below is used.',
        empty: 'Nothing is remembered.',
        add: 'Add a preference',
        placeholder: 'For example: Give me lists as tables',
        edit: 'Correct',
        remove: 'Forget',
        removeAll: 'Forget everything',
        removeAllTitle: 'Forget everything?',
        removeAllBody: 'Everything Ora remembers of you is deleted.',
        removed: 'Forgotten.',
        greetingTitle: 'Greeting',
        greetingHint:
            'When you come back after 30 minutes, Ora names what is open for you: questions from colleagues, changes waiting for your approval, finished files. Each once a day, and nothing when nothing is open.',
        greetingLabel: 'Greet me after a break',
    },
    greeting: {
        title: 'Welcome back',
        question:
            'A colleague is waiting for your answer|{count} colleagues’ questions wait for your answer',
        approval:
            'A change is waiting for your approval|{count} changes are waiting for your approval',
        file: 'A file is ready|{count} files are ready',
        close: 'Close',
        off: 'Do not greet me',
        offDone:
            'Ora no longer greets you. You can switch it on again in Ora’s settings.',
    },
    suggestions: {
        title: 'Suggestions for the AI profiles',
        subtitle:
            'Ora proposes texts from your team’s own replies. Nothing changes until you apply one.',
        link: 'Ora’s suggestions',
        empty: 'There are no suggestions.',
        emptyHint:
            'Switch on “Suggestions for the AI profiles” in Ora’s own work. Ora then looks at the questions the AI could not answer.',
        question: 'Customers asked',
        asked: '{count} conversation|{count} conversations',
        current: 'Now',
        new: 'With the suggestion',
        edit: 'Edit',
        removedText: 'Removed: {text}',
        sources: 'Based on these conversations',
        noSources: 'You may not read the conversations it is based on.',
        openConversation: 'Open the conversation',
        apply: 'Apply',
        applied: 'Applied to “{name}”.',
        dismiss: 'Decline',
        dismissed: 'Declined. The same questions are not suggested again.',
        undo: 'Take back',
        undone: 'The previous instructions are back.',
        cannotUndo:
            'The instructions were changed since, so this cannot be taken back.',
        decided: '{name}, {when}',
        status: {
            open: 'New',
            applied: 'Applied',
            dismissed: 'Declined',
            undone: 'Taken back',
        },
        open: '{count} new|{count} new',
        earlier: 'Earlier',
    },
};

export default routines;
