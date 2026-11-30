const errors = {
    generic: 'Something went wrong. Try again.',
    network: 'No connection. Check your internet and try again.',
    INVALID_CREDENTIALS: 'The e-mail address or password is not right.',
    ACCOUNT_LOCKED:
        'Too many attempts. Your account is locked for a while; try again later.',
    RATE_LIMITED: 'Too many requests. Wait a moment and try again.',
    ACCOUNT_DISABLED: 'Your access to this workspace was turned off.',
    TENANT_SUSPENDED: 'This workspace is suspended.',
    MFA_INVALID: 'That code did not work. Check it and try again.',
    MFA_EXPIRED: 'This sign-in took too long. Start again.',
    MFA_SETUP_REQUIRED:
        'Your role requires two-factor authentication. Set it up in the web panel first, then sign in here.',
    EMAIL_NOT_VERIFIED:
        'Verify your e-mail address first (see the message we sent you).',
    PASSWORD_RESET_REQUIRED:
        'Your password must be changed. Reset it from the web panel, then sign in.',
    OAUTH_NO_ACCOUNT:
        'No Messora account uses this Google address. Ask your workspace for an invitation.',
    OAUTH_EMAIL_UNVERIFIED: 'Google has not verified this e-mail address.',
    OAUTH_ACCOUNT_UNVERIFIED: 'Verify your Messora e-mail address first.',
    OAUTH_NONCE_INVALID: 'This sign-in attempt expired. Start again.',
    REFRESH_INVALID: 'Your session has ended. Sign in again.',
    SESSION_INVALID: 'Your session has ended. Sign in again.',
    FORBIDDEN: 'Your role does not allow this.',
    INSUFFICIENT_ROLE: 'Your role does not allow this.',
    MOBILE_NOT_AVAILABLE: 'This is not available in the app yet.',
    NOT_FOUND: 'It no longer exists.',
    CONTACT_EXISTS: 'A contact with this phone number already exists.',
    CONTACT_OPTED_OUT:
        'This contact has opted out of messages. They must message you first.',
    INVALID_TRANSITION: 'That changed in the meantime. Refresh and try again.',
    NO_PHONE_NUMBER: 'Connect a WhatsApp number in the web panel first.',
    META_UNREACHABLE: 'WhatsApp is not answering right now. Try again shortly.',
    VALIDATION_FAILED: 'Check the highlighted fields.',
    contactLimit:
        'Your workspace has reached its contact limit ({used} of {limit}). Ask a workspace owner to make room before adding new people.',
    contactLimitShort: 'The workspace has reached its contact limit.',
    planLimit: 'Your workspace has reached a limit of its plan.',
    featureLocked: 'This is not part of your workspace’s plan.',
};
export default errors;
