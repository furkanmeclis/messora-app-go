const team = {
    title: 'Team',
    tabs: { members: 'Members', invitations: 'Invitations', roles: 'Roles' },
    you: 'You',
    yourRole: 'Your role',
    membersHidden:
        'The member list is visible to people who manage the team. Ask an admin if you need it.',
    empty: 'No members yet.',
    status: { active: 'Active', disabled: 'Disabled' },
    twoFactorOn: '2FA on',
    twoFactorOff: '2FA off',
    lastSignIn: 'Last sign-in {when}',
    neverSignedIn: 'Never signed in',
    activity: 'Activity',
    activityHint:
        'Messora shows when each member last signed in; live presence is not tracked.',
    email: 'E-mail',
    role: 'Role',
    timezone: 'Time zone',
    memberSince: 'Member since {date}',
    roles: {
        owner: 'Owner',
        admin: 'Admin',
        manager: 'Manager',
        agent: 'Agent',
    },
    roleSummary: {
        owner: 'Everything, including the theme and other owners.',
        admin: 'Runs the workspace: users, channels, settings and every feature.',
        manager:
            'Runs messaging: contacts, campaigns, templates and automations.',
        agent: 'Answers customers in the inbox.',
    },
    permissionCount: '{count} of {total} permissions',
    invite: {
        button: 'Invite',
        title: 'Invite a member',
        body: 'They receive a link to create their account. Invitations expire after 7 days.',
        email: 'E-mail',
        emailInvalid: 'Enter a valid e-mail address.',
        role: 'Role',
        send: 'Send invitation',
        emailed:
            'We e-mailed an invitation to {email}. You can also share this link:',
        noEmail:
            'E-mail is not configured. Share this link with {email}; it is shown only once:',
        copyLink: 'Copy link',
        linkCopied: 'Link copied',
    },
    invitation: {
        empty: 'No pending invitations.',
        expires: 'Expires {when}',
        expired: 'Expired',
        revoke: 'Revoke',
        revokeConfirm: 'Revoke the invitation for {email}?',
        revoked: 'Invitation revoked',
    },
};
export default team;
