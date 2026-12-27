const account = {
    profile: {
        title: 'Profile',
        description: 'How you appear to your team.',
        personalDetails: 'Personal details',
        name: 'Name',
        role: 'Role',
        timezone: 'Time zone',
        language: 'Language',
        saved: 'Profile saved.',
        email: 'E-mail address',
        emailHint: 'Your sign-in address in every workspace.',
        regional: 'Language and region',
        regionalHint: 'Dates and times across the panel follow these.',
        localTime: 'Your local time: {time}',
        country: 'Your region',
        countryPlaceholder: 'Choose a country',
        countryHint:
            'Suggests your language and time zone and decides which legal notices you see. Billing follows the company’s region.',
        useRegionDefaults: 'Use {language} and {timezone} time too?',
        useRegionDefaultsAction: 'Use them',
        memberSince: 'Member since {date}',
        personalTheme: 'Your colour scheme',
        personalThemeHint: 'Only for you, on this device.',
    },
    emailChange: {
        open: 'Change e-mail address',
        title: 'Change your e-mail address',
        description:
            'You sign in with {current} in every workspace. We send a confirmation link to the new address; the change applies once you open it.',
        newEmail: 'New e-mail address',
        submit: 'Send confirmation link',
        sent: 'Check {email}: open the link there to confirm the change.',
    },
    security: {
        title: 'Security',
        description: 'Password, two-factor authentication and active sessions.',
        signedIn: 'Signed-in devices',
        mfaRequiredTitle: 'Two-factor authentication is required',
        mfaRequiredBody:
            'Your role requires an authenticator app. Set it up below to continue to the panel.',
    },
    password: {
        title: 'Password',
        description: 'Changing it signs you out everywhere else.',
        current: 'Current password',
        new: 'New password',
        newHint: 'At least 12 characters.',
        show: 'Show password',
        hide: 'Hide password',
        strength: {
            weak: 'Weak',
            fair: 'Fair',
            good: 'Good',
            strong: 'Strong',
        },
        submit: 'Change password',
        changed: 'Password changed. Other sessions were signed out.',
    },
    sessions: {
        title: 'Devices and sessions',
        description:
            'The Messora mobile app on your phones and tablets, and the browsers signed in to your account.',
        browsers: 'Browsers',
        thisDevice: 'This device',
        unknownAddress: 'Unknown address',
        lastActive: '{ip} · last active {time}',
        signOut: 'Sign out',
        signOutOthers: 'Sign out all other sessions',
        unknownDevice: 'Unknown device',
        browser: 'Browser',
        browserOn: '{browser} on {os}',
        ended: 'Session ended.',
        othersEnded: 'All other sessions were signed out.',
        signOutOthersTitle: 'Sign out all other sessions?',
        signOutOthersText:
            'You stay signed in here. Every other device has to sign in again. All recognised devices are forgotten.',
    },
    devices: {
        title: 'Mobile app',
        app: 'Messora app {version}',
        platform: {
            android: 'Android',
            ios: 'iOS',
        },
        unnamed: 'Phone or tablet',
        push: 'Notifications on',
        lastActive: 'Last active {time}',
        signOut: 'Sign out',
        confirmTitle: 'Sign out {name}?',
        confirmBody:
            'The app on this device is signed out at once and gets no more notifications. Signing in again needs your password.',
        ended: 'The device was signed out.',
    },
    recognized: {
        title: 'Recognised devices',
        description:
            'While two-factor authentication is off, your password is enough to sign in on these devices. On any other, we e-mail you a code.',
        thisDevice: 'This device',
        app: 'Mobile app',
        lastUsed: 'Last sign-in {time}, recognised until {until}',
        forget: 'Forget',
        forgotten: 'Device forgotten. The next sign-in there asks for a code.',
    },
    twoFactor: {
        title: 'Two-factor authentication',
        description:
            'Sign-in also asks for a code from an authenticator app such as 1Password, Google Authenticator or Aegis.',
        on: 'On',
        off: 'Off',
        qrAlt: 'QR code for your authenticator app',
        scan: 'Scan the QR code, or enter this key manually:',
        code: 'Code from the app',
        turnOn: 'Turn on',
        turnOff: 'Turn off',
        setUpNow: 'Set up now',
        newCodes: 'New recovery codes',
        turnedOff: 'Two-factor authentication was turned off.',
        recoveryIntro:
            'Save these recovery codes somewhere safe. Each works once if you lose your phone.',
        recoveryWarning: 'They will not be shown again.',
        recoveryCopied: 'Recovery codes copied',
        savedThem: 'I saved them',
        enterCode: 'Enter the code the app shows now:',
        newCodesTitle: 'Create new recovery codes?',
        newCodesText:
            'The codes you saved before stop working at once. Save the new ones right away: they are shown only once.',
        turnOffTitle: 'Turn two-factor authentication off?',
        turnOffText:
            'Your password alone will then be enough to sign in. If your company requires two-factor authentication, you have to set it up again at once.',
        recoveryTitle: 'Two-step sign-in is on. Your recovery codes',
    },
    reauth: {
        title: 'Confirm it is you',
        description:
            'This action needs a fresh confirmation. It stays valid for 10 minutes.',
        password: 'Password',
        code: '…or authenticator code',
        confirm: 'Confirm',
    },
    deletion: {
        title: 'Delete account',
        intro: 'Your account is deleted {days} days after you ask. Until then, signing in again cancels the deletion. After that it cannot be undone.',
        cancelled:
            'You signed in again on {date}, so your account deletion was cancelled. Your account stays as it is.',
        whatSessions: 'You are signed out on every device right away.',
        whatErase:
            'After {days} days your profile, sign-in methods, passkeys, devices, notification settings and the API keys you created are erased.',
        whatWorkspaces:
            'Workspaces you share with another owner carry on without you. For a workspace you own alone, you choose: hand it to another member or delete it with your account.',
        whatKept:
            'Invoices and other billing records the law requires are kept without your contact details. Audit records keep only an anonymous ID. Backups are overwritten within {backupDays} days.',
        button: 'Delete my account…',
        notAllowed:
            'Platform administrators cannot delete their account here. Ask another administrator to remove your admin access first.',
        dialogTitle: 'Delete your account?',
        dialogDescription:
            'Confirm with your password. You can cancel within {days} days by signing in again.',
        workspaces: 'Your workspaces',
        workspacesHint: 'Decide what happens to each workspace you own alone.',
        actions: {
            leave: 'Leave',
            transfer: 'Hand over',
            delete: 'Delete the workspace',
        },
        actionHints: {
            leave: 'You leave this workspace; it carries on with its other owners.',
            transfer:
                'The member you choose becomes owner now. This stays if you cancel the deletion.',
            delete: 'Deleted with your account: WhatsApp numbers are disconnected, campaigns and automations stop, the subscription ends and the workspace data is erased.',
        },
        newOwner: 'New owner',
        password: 'Password',
        code: 'Authenticator or recovery code',
        codeHint: 'Two-factor authentication is on for your account.',
        reason: 'Why are you leaving? (optional)',
        confirm:
            'I understand that my account will be deleted permanently in {days} days unless I sign in again before then.',
        confirmWithWorkspaces:
            'I understand that my account and the workspaces {workspaces} will be deleted permanently in {days} days unless I sign in again before then.',
        submit: 'Delete my account',
        wrongPassword: 'The password is incorrect.',
    },
};
export default account;
