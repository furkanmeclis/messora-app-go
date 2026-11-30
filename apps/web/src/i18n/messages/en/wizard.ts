const wizard = {
    title: 'Set up {organization}',
    welcome: 'Welcome to Messora',
    welcomeBody:
        'A few steps and your workspace is ready. Every step can be skipped and changed later in Settings.',
    start: 'Start',
    stepOf: 'Step {current} of {total}',
    exit: 'Finish later',
    saveAndContinue: 'Save and continue',
    steps: {
        organization: 'Organisation',
        industry: 'Sector',
        language: 'Language',
        region: 'Date and time',
        email: 'E-mail',
        whatsapp: 'WhatsApp',
        security: 'Security',
        team: 'Team',
    },
    industry: {
        title: 'Your sector',
        body: 'Pick your sector: we suggest example templates, automations and tips for it.',
    },
    whatsappMethod: {
        techProvider: 'Connect with Meta (recommended)',
        techProviderHint:
            'Sign in with Facebook and pick or create your WhatsApp Business account: no tokens to copy.',
        ownApp: 'My own Meta app',
        ownAppHint:
            'Use the app, system user and token you set up in Meta yourself.',
        inProgress: 'A connection with Meta is in progress: {name}.',
    },
    organization: {
        title: 'Your organisation',
        body: 'The name and logo appear in the panel and on the sign-in page.',
    },
    language: {
        title: 'Language',
        body: 'The panel language for you and the default for your team.',
    },
    region: {
        title: 'Date and time',
        body: 'How dates and times appear across the panel.',
    },
    email: {
        title: 'Outgoing e-mail',
        body: 'Connect an SMTP server to send invitations and password resets.',
    },
    whatsapp: {
        title: 'Connect WhatsApp',
        body: 'Add your WhatsApp Business account from Meta. You need the WABA ID and a permanent access token.',
        connected: '{name} is connected.',
        openChannels: 'Connect an account',
        later: 'You can connect accounts at any time from Channels.',
        name: 'Account name',
        namePlaceholder: 'Acme WhatsApp',
        wabaId: 'WhatsApp Business Account ID',
        appId: 'App ID',
        accessToken: 'Permanent access token',
        appSecret: 'App secret',
        appSecretHint:
            'Verifies the signature of every webhook your app sends. Required.',
        connect: 'Connect',
        connecting: 'Connecting…',
        guide: 'Where do I find these?',
    },
    security: {
        title: 'Two-factor authentication',
        body: 'Choose which roles must protect their sign-in with an authenticator app.',
        recommendation: 'Recommended for owners and admins.',
    },
    team: {
        title: 'Invite your team',
        body: 'Invite people now or later from Users.',
        email: 'E-mail address',
        role: 'Role',
        addAnother: 'Add another person',
        invite: 'Send invitations',
        invited: '{count} invitation sent|{count} invitations sent',
        linkHint:
            'E-mail is off, so copy each invitation link and send it yourself:',
        sentByEmail: 'Invitation e-mailed',
        failed: 'Not sent',
        copyLink: 'Copy link',
    },
    done: {
        title: 'All set',
        body: 'Your workspace is ready. Here is what to do next:',
        next: {
            import: 'Import your contacts',
            template: 'Sync your message templates',
            automation: 'Create a welcome automation',
            guide: 'See suggestions for your sector',
        },
        open: 'Open the panel',
    },
};
export default wizard;
