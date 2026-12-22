const notifications = {
    title: 'Notifications',
    description: 'Everything that happened for you in this workspace.',
    bell: 'Notifications',
    unread: '{count} unread notification|{count} unread notifications',
    tabs: {
        notifications: 'Notifications',
        activity: 'Live activity',
    },
    filter: {
        all: 'All',
        unread: 'Unread',
    },
    markAllRead: 'Mark all as read',
    markRead: 'Mark as read',
    open: 'Open',
    seeAll: 'See all notifications',
    settings: 'Notification settings',
    empty: 'You are all caught up.',
    emptyUnread: 'No unread notifications.',
    loadMore: 'Load more',
    loadFailed: 'Notifications could not be loaded.',
    times: '×{count}',
    groups: {
        today: 'Today',
        yesterday: 'Yesterday',
        earlier: 'Earlier',
    },
    categories: {
        inbox: 'Inbox',
        campaigns: 'Campaigns',
        contacts: 'Contacts',
        automations: 'Automations',
        channels: 'Channels',
        billing: 'Plan and billing',
        support: 'Support',
        security: 'Security',
        approvals: 'Approvals',
    },
    kinds: {
        'conversation.assigned': 'A conversation is assigned to me',
        'conversation.message': 'A new message in my conversation',
        'note.mention': 'Someone mentions me in a note',
        'conversation.handoff': 'A conversation is handed over to me',
        'campaign.finished': 'A campaign finishes',
        'campaign.failed': 'A campaign stops with an error',
        'campaign.resumed':
            'A campaign goes on after WhatsApp is connected again',
        'campaign.not_resumed':
            'A campaign does not go on although WhatsApp is connected again',
        'import.finished': 'A contact import finishes',
        'automation.failed': 'An automation fails',
        'channel.disconnected': 'WhatsApp is disconnected',
        'channel.sync_failed':
            'WhatsApp data from the phone was not transferred',
        'plan.limit_approaching': 'A plan limit is close',
        'plan.limit_reached': 'A plan limit is reached',
        'billing.payment_due': 'A payment is due',
        'billing.payment_failed': 'A payment fails',
        'billing.extension_pause': 'Extensions are about to be paused',
        'support.reply': 'Support replies to my request',
        'security.new_login': 'A new sign-in to my account',
        'approval.requested': 'Someone asks for my approval',
        'approval.decided': 'My approval request is decided',
    },
    channels: {
        in_app: 'In the panel',
        push: 'Browser push',
        mobile_push: 'Mobile app',
        email: 'E-mail',
    },
    locked: 'Always on',
    defaultHint: 'Default: {value}',
    on: 'on',
    off: 'off',
    prefs: {
        title: 'Notifications',
        description:
            'Choose which events reach you, and how: in the panel, as a push notification in your browser or the Messora mobile app, or by e-mail.',
        matrix: 'Events',
        matrixHint:
            'Your choices apply in this workspace only. Anything you leave as it is follows the workspace default.',
        saved: 'Notification settings saved.',
        save: 'Save',
        reset: 'Use workspace defaults',
        digest: {
            title: 'E-mail delivery',
            hint: 'Send each e-mail at once, or gather them into a summary.',
            immediate: 'At once',
            hourly: 'Hourly summary',
            daily: 'Daily summary (08:00)',
            default: 'Workspace default ({value})',
        },
        quiet: {
            title: 'Quiet hours',
            hint: 'No browser or mobile push notifications or immediate e-mails between these times ({timezone}). They wait until the quiet hours end; the panel still shows everything.',
            enable: 'Use quiet hours',
            from: 'From',
            to: 'To',
        },
    },
    mobile: {
        title: 'Mobile app',
        description:
            'Notifications on the phones and tablets where you are signed in to the Messora app.',
        previews: 'Show message previews',
        previewsHint:
            'Off: the lock screen shows only "You have a new notification". On: it shows the title and text, such as the customer\'s message.',
        devices:
            '{count} device receives push notifications.|{count} devices receive push notifications.',
        noDevices:
            'No signed-in device receives push notifications. Sign in to the Messora app and allow notifications.',
        manage: 'Manage devices',
    },
    push: {
        title: 'Push notifications',
        description:
            'Get notified on this device even when Messora is not open. Works in Chrome, Edge, Firefox and Safari (macOS, and iOS when added to the home screen).',
        unavailable: 'Push notifications are not set up for Messora yet.',
        unsupported: 'This browser does not support push notifications.',
        denied: 'Notifications are blocked for this site. Allow them in your browser settings, then try again.',
        enable: 'Turn on for this device',
        disable: 'Turn off for this device',
        enabled: 'Push notifications are on for this device.',
        test: 'Send a test',
        testSent:
            'A test notification was sent to {count} device.|A test notification was sent to {count} devices.',
        testNone: 'No device received the test.',
        devices: 'Devices',
        noDevices: 'No device receives push notifications yet.',
        thisDevice: 'This device',
        remove: 'Remove',
        removed: 'Device removed.',
        lastUsed: 'Last used {time}',
        neverUsed: 'Not used yet',
    },
    workspace: {
        tab: 'Notifications',
        title: 'Default notifications',
        description:
            'What members get when they have not chosen otherwise. Each person can change their own in Account → Notifications.',
        saved: 'Default notifications saved.',
        catalog: 'Messora default',
    },
    admin: {
        title: 'Web push',
        description:
            'The VAPID key pair browsers subscribe with. The private key is stored sealed and never shown.',
        enabled: 'Web push is on',
        subject: 'Contact for push services',
        subjectHint: 'A mailto: address or an https:// URL.',
        publicKey: 'Public key',
        notConfigured: 'No key pair yet: saving creates one.',
        regenerate: 'Create a new key pair',
        regenerateHint:
            'Browsers subscribed with the old key stop receiving notifications until they turn them on again.',
        saved: 'Web push settings saved.',
    },
    mobileAdmin: {
        title: 'Mobile push',
        description:
            "Notifications to the Messora mobile app go through Expo's push service (FCM and APNs). The access token is stored sealed and never shown.",
        enabled: 'Mobile push is on',
        accessToken: 'Expo access token',
        accessTokenHint:
            'Needed when enhanced push security is on for the Expo project (Expo → Project settings → Access tokens).',
        tokenSet: 'An access token is stored.',
        tokenUnset: 'No access token stored.',
        clearToken: 'Remove the access token',
        saved: 'Mobile push settings saved.',
    },
};

export default notifications;
