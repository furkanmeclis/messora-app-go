const dashboard = {
    title: 'Overview',
    greeting: {
        morning: 'Good morning, {name}',
        afternoon: 'Good afternoon, {name}',
        evening: 'Good evening, {name}',
    },
    greetingPlain: {
        morning: 'Good morning',
        afternoon: 'Good afternoon',
        evening: 'Good evening',
    },
    heading: {
        waiting:
            '{greeting}. {count} thing is waiting for you|{greeting}. {count} things are waiting for you',
        calm: '{greeting}. Nothing is waiting for you',
    },
    summary: {
        campaign: '“{name}” is at {percent}%.',
        aiOnly: 'In the last 7 days the AI answered {count} conversation on its own.|In the last 7 days the AI answered {count} conversations on its own.',
        waiting: '{name} has been waiting for {age}.',
    },
    figures: {
        title: 'Last 7 days',
        compare: 'Compared with the 7 days before',
        inbound: 'Incoming messages',
        firstResponse: 'First response time',
        readRate: 'Campaign read rate',
        aiOnly: 'Answered by the AI alone',
        closed: 'Closed conversations',
        points: '{points} pts',
        faster: '{percent} faster',
        slower: '{percent} slower',
        same: 'No change',
    },
    live: {
        connected: 'Up to date, live',
        connecting: 'Connecting…',
        disconnected: 'Offline, refreshing every few seconds',
    },
    unavailable: 'The overview could not be loaded',
    nothingToShow:
        'Your role has no operations to follow. Ask an admin for access to campaigns or conversations.',
    protect: {
        title: 'Protect your account',
        body: 'Turn on two-step verification, so a stolen password is not enough.',
    },
    alerts: {
        failedJobs:
            '{count} background job ran out of retries.|{count} background jobs ran out of retries.',
        accountStatus: {
            error: 'The WhatsApp account has a problem',
            disabled: 'The WhatsApp account is switched off',
            disconnected: 'WhatsApp is disconnected',
            active: 'The WhatsApp account is active',
        },
        tokenExpires: 'The access token expires on {date}',
        budget: 'The monthly AI budget is used up; AI replies are paused.',
        accountCheck: 'Check the WhatsApp account',
        failedJobsWhere: 'See them in the web panel',
    },
    campaigns: {
        title: 'Campaigns',
        all: 'All campaigns',
        progress: '{percent}% · {done} of {total}',
        rate: '{rate}/s',
        eta: '{time} left',
        spam: '{count} message hit Meta’s sending limit (131048)|{count} messages hit Meta’s sending limit (131048)',
        pause: 'Pause',
        pausing: 'Pausing…',
        paused: 'Campaign paused',
        scheduledFor: 'Starts {at}',
        status: {
            draft: 'Draft',
            scheduled: 'Scheduled',
            preparing: 'Preparing',
            running: 'Sending',
            paused: 'Paused',
            paused_limit: 'Waiting for the messaging limit',
            completed: 'Completed',
            cancelled: 'Cancelled',
            failed: 'Failed',
        },
        counts: {
            read: 'Read',
            delivered: 'Delivered',
            sent: 'Sent',
            unknown: 'Unknown',
            failed: 'Failed',
            skipped: 'Skipped',
        },
    },
    shortcuts: 'Shortcuts',
    units: { s: 's', m: 'min', h: 'h', d: 'd' },
    showAll: 'Show all ({count})',
    showFewer: 'Show fewer',
    times: '{count} times',
    news: 'From Meta, last 7 days',
    attention: {
        title: 'Needs attention',
        calm: 'Everything is in order',
        calmBody: 'Problems and waiting customers appear here by themselves.',
        awaiting:
            '{count} customer is waiting for a person|{count} customers are waiting for a person',
        failedRuns:
            '{count} automation run failed in the last 24 hours|{count} automation runs failed in the last 24 hours',
        unassigned:
            '{count} conversation has nobody assigned|{count} conversations have nobody assigned',
        longest: 'The longest has waited {age}',
        campaignPaused: 'Campaign “{name}” is paused',
        campaignsFailed:
            '{count} campaign failed today|{count} campaigns failed today',
        setup: 'Finish setting up your workspace',
        setupWhere: 'Continue in the web panel',
    },
};
export default dashboard;
