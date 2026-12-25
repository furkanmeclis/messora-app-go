const wizard = {
    title: 'Set up {organization}',
    stepOf: 'Step {current} of {total}',
    stepDone: 'done',
    skip: 'Skip for now',
    finish: 'Finish',
    exit: 'Finish later',
    steps: {
        industry: 'Sector',
        email: 'E-mail',
        whatsapp: 'WhatsApp',
        team: 'Team',
    },
    industry: {
        title: 'Your sector',
        bodyConnected:
            'We send ready-made templates for it to Meta for approval. No customer gets one until you send it. The names, places and products in them are examples.',
        body: 'We add a few ready-made message templates for it. None is sent until you send it.',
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
    email: {
        title: 'Outgoing e-mail',
        body: 'Connect an SMTP server to send invitations and password resets.',
    },
    whatsapp: {
        bodyMeta:
            'Sign in with Facebook, pick your number and enter the code you receive. It takes a few minutes.',
        titleConnected: 'Your WhatsApp number is connected',
        title: 'Connect your WhatsApp number',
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
    team: {
        title: 'Invite your team',
        body: 'The invitation goes by e-mail. You can also finish without adding anyone now.',
        email: 'E-mail address',
        role: 'Role',
        addAnother: 'Add another person',
        invited: '{count} invitation sent|{count} invitations sent',
        linkHint:
            'E-mail is off, so copy each invitation link and send it yourself:',
        inviteAndFinish: 'Invite and finish',
        copyLink: 'Copy link',
    },
};
export default wizard;
