const errors = {
    IYS_EXTENSION_REQUIRED:
        'Marketing templates to Turkish (+90) numbers need the İYS extension or recorded consent.',
    IYS_REFUSED: 'İYS shows that this number refused marketing messages.',
    IYS_UNAVAILABLE: 'İYS could not be reached. Try again shortly.',
    generic: 'Something went wrong. Try again.',
    secureStorage:
        "Messora couldn't save your sign-in on this device. Unlock it and try again.",
    network: 'No connection. Check your internet and try again.',
    INVALID_CREDENTIALS: 'The e-mail address or password is not right.',
    ACCOUNT_LOCKED:
        'Too many attempts. Your account is locked for a while; try again later.',
    RATE_LIMITED: 'Too many requests. Wait a moment and try again.',
    ACCOUNT_DELETION_OPEN: 'Your account is already scheduled for deletion.',
    PLATFORM_ADMIN:
        'Platform administrators cannot delete their own account. Remove the admin access first.',
    MEMBER_UNAVAILABLE:
        'The chosen member can no longer become owner. Reload and choose again.',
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
        'No Messora account uses this address. Ask your workspace for an invitation.',
    OAUTH_RELAY_NO_ACCOUNT:
        'Apple hides your e-mail address, so Messora cannot find your account. Sign in with the address you were invited with, then link Apple in the web panel under Account → Security.',
    OAUTH_EMAIL_UNVERIFIED:
        'This e-mail address is not verified at the provider.',
    OAUTH_ACCOUNT_UNVERIFIED: 'Verify your Messora e-mail address first.',
    OAUTH_NONCE_INVALID: 'This sign-in attempt expired. Start again.',
    REFRESH_INVALID: 'Your session has ended. Sign in again.',
    SESSION_INVALID: 'Your session has ended. Sign in again.',
    FORBIDDEN: 'Your role does not allow this.',
    INSUFFICIENT_ROLE: 'Your role does not allow this.',
    MOBILE_NOT_AVAILABLE: 'This is not available in the app yet.',
    NOT_FOUND: 'It no longer exists.',
    CONTACT_EXISTS: 'A contact with this phone number already exists.',
    CONTACT_IN_TRASH:
        'This phone number belongs to a deleted contact. Restore that contact from the trash or delete it for good first.',
    AUTO_REPLIES_OFF:
        'Recognition of automatic replies is off for this number.',
    NOT_AN_AUTO_REPLY:
        'This message cannot be an automatic reply: answers to buttons and lists, reactions, media, quoted replies and opt-outs never are.',
    NOT_WAITING: 'Nobody is waiting for a reply in this conversation.',
    channel_disconnected:
        'The WhatsApp account is disconnected. Connect it again first.',
    CONTACT_OPTED_OUT:
        'This contact has opted out of messages. They must message you first.',
    CONTACT_NOT_REACHABLE:
        'This person hides their phone number and cannot be reached from this WhatsApp number yet. Wait until they write to it, or send from the number they wrote to.',
    TEMPLATE_NOT_EDITABLE:
        'Only approved, rejected and paused templates can be edited.',
    TEMPLATE_IN_CAMPAIGN:
        'A scheduled, running or paused campaign uses this template.',
    TEMPLATE_EDIT_LIMIT:
        'Meta allows one edit of an approved template in 24 hours and 10 in 30 days. Try again later.',
    TEMPLATE_TAG_EXISTS: 'There is already a tag with this name.',
    TOO_MANY_TAGS: 'There are too many tags. Delete one you no longer need.',
    TEMPLATE_NEEDS_PHONE:
        'One-time code templates can only be sent to a phone number, and this person hides theirs. Use another type of template.',
    INVALID_TRANSITION: 'That changed in the meantime. Refresh and try again.',
    NO_PHONE_NUMBER: 'Connect a WhatsApp number in the web panel first.',
    META_UNREACHABLE: 'WhatsApp is not answering right now. Try again shortly.',
    AI_CREDITS_EXHAUSTED: 'This month’s Ora credits are used up.',
    AI_DISABLED:
        'Ora is turned off for the company. Turn it on in Settings → Ora.',
    AI_RATE_LIMITED:
        'The AI provider is rate limiting requests. Try again shortly.',
    ASSISTANT_NOT_PENDING: 'This action was already decided.',
    CAMPAIGN_ACTIVE: 'The campaign is running. Pause it first.',
    CAMPAIGN_FINISHED: 'A finished campaign cannot be changed.',
    CAMPAIGN_APPROVED:
        'The campaign was already scheduled or started. Changing it needs the right to start campaigns.',
    CAMPAIGN_CHANGED:
        'Somebody else changed this campaign while you were looking at it. Reload the page and check it again; nothing was sent.',
    TEMPLATE_CATEGORY_CHANGED:
        'Meta changed the template’s category. Check the new category and the estimated cost and confirm again; nothing was sent.',
    TEMPLATE_CATEGORY_UNVERIFIED:
        'The template’s category cannot be read from Meta right now, so sending did not start. Try again in a moment.',
    CAMPAIGN_STARTED: 'The campaign has already started.',
    EXPORTS_UNAVAILABLE: 'Exports are not available.',
    EXPORT_NOT_READY: 'The export is not ready or its link has expired.',
    EXPORT_TOO_LARGE:
        'The export is too large for a direct download; create it as a report.',
    LAST_DATE_PASSED:
        'The campaign’s last date is before it would go on. Change the plan for later tries first.',
    OFFER_EXPIRED:
        'The offer has ended. Choose a running offer or create a new one.',
    ACCOUNT_EXISTS: 'This WhatsApp account is already connected.',
    ACCOUNT_HAS_CAMPAIGNS:
        'This account still has campaigns. Delete or move them first.',
    ACCOUNT_HAS_MESSAGES:
        'This account has message history and cannot be removed.',
    NUMBER_OWNED_ELSEWHERE: 'This number belongs to another account.',
    PLATFORM_WRITE_DENIED:
        "Only the platform admin can change Messora's Tech Provider settings.",
    TOO_MANY_DRAFTS: 'Delete some template drafts first (at most 200).',
    GROUP_EXISTS: 'A group with this name already exists.',
    IMPORT_FINISHED: 'This import has already finished.',
    IMPORT_STARTED: 'This import has already started.',
    SEGMENT_EXISTS: 'A segment with this name already exists.',
    TAG_EXISTS: 'A tag with this name already exists.',
    DRAFT_DECIDED: 'Someone already decided on this draft.',
    MEDIA_NOT_STORED: 'This file is no longer stored.',
    EMAIL_TAKEN: 'An account with this e-mail already exists. Sign in instead.',
    EMAIL_ALREADY_VERIFIED: 'This e-mail address is already verified.',
    EMAIL_NOT_CONFIGURED: 'E-mail is not configured.',
    INVITATION_EXISTS: 'This person already has a pending invitation.',
    LAST_OWNER: 'The workspace needs at least one owner.',
    MFA_ALREADY_ENABLED: 'Two-factor authentication is already on.',
    MFA_NOT_ENABLED: 'Two-factor authentication is not on.',
    MFA_NOT_STARTED: 'Start the two-factor set-up first.',
    MFA_REQUIRED_BY_POLICY: 'Your role requires two-factor authentication.',
    OAUTH_ALREADY_LINKED:
        'An account of this provider is already linked. Unlink it first.',
    OAUTH_IDENTITY_TAKEN:
        'This account is already linked to another Messora account.',
    PASSKEY_EXISTS: 'This passkey is already registered.',
    PASSKEY_LIMIT: 'You have reached the passkey limit. Remove one first.',
    SCOPE_NOT_ALLOWED: 'This API key scope is not allowed.',
    SELF_MODIFICATION: 'You cannot change your own role or status.',
    USER_EXISTS: 'A user with this e-mail address already exists.',
    MAIL_UNAVAILABLE: 'E-mail settings are not available.',
    STORAGE_UNAVAILABLE: 'File storage is not available.',
    SUPPORT_TICKET_MERGED:
        'This ticket was merged into another one; continue there.',
    SUPPORT_TICKET_NOT_RESOLVED:
        'A ticket can be rated once it is resolved or closed.',
    DELIVERY_IN_PROGRESS: 'A delivery is in progress. Try again shortly.',
    ASSET_IN_USE:
        'This file is still used by campaigns, automations or offers.',
    VALIDATION_FAILED: 'Check the highlighted fields.',
    /** Other validation errors and conflicts: the API's own English text. */
    rejected: '{message}',
    conflict: '{message}',
    contactLimit:
        'Your workspace has reached its contact limit ({used} of {limit}). Ask a workspace owner to make room before adding new people.',
    contactLimitShort: 'The workspace has reached its contact limit.',
    planLimit: 'Your workspace has reached a limit of its plan.',
    featureLocked: 'This is not part of your workspace’s plan.',
    EXTENSION_NOT_ACTIVE: 'This extension is not active in your workspace.',
    EXTENSION_NOT_OFFERED:
        'This extension is not part of your workspace’s plan.',
    EXTENSION_REQUIRES: 'Install the extensions this one needs first.',
    EXTENSION_PURCHASE_REQUIRED:
        'This extension is not part of your workspace’s plan.',
    EXTENSION_HAS_DEPENDENTS:
        'Other installed extensions need this one; remove them first.',
    extensionNotInstalled:
        'This extension is not installed. An admin can install it in the web panel’s Market.',
    extensionNotEntitled:
        'This extension is not part of your workspace’s plan.',
    extensionPaused:
        'This extension is paused. An admin can resume it in the web panel.',
    extensionRequiresInactive:
        'This extension needs another extension that is not active.',
    ANSWER_WARNINGS:
        'The answer seems to hold a price, a date or personal data. Check it and confirm.',
    ANSWER_WAITING:
        'An answer to this question is waiting for approval. It has to be decided first.',
    ANSWER_DECIDED: 'This answer was decided already.',
    QUESTION_CLOSED: 'This question is closed. Open it again first.',
    CONVERSATION_READ_ONLY:
        'You can read this conversation but not act on it: it was transferred to another department.',
    DEPARTMENTS_MODE_OFF: 'Finish the departments setup first.',
    CONVERSATION_TAKEN: 'Somebody has this conversation already.',
    PASSWORD_SIGN_IN_REQUIRED:
        'Sign in with your password first to set up two-factor sign-in again.',
    EMAIL_CODE_INVALID:
        'The code is incorrect. Enter the latest code from the e-mail.',
    EMAIL_CODE_EXPIRED: 'The code expired. Ask for a new one.',
    EMAIL_SIGN_IN_EXPIRED: 'The sign-in attempt ended. Sign in again.',
    EMAIL_CODE_COOLDOWN:
        'We just sent a code. Wait a moment before asking for another.',
    EMAIL_CODE_LIMIT:
        'Too many codes were requested. Try again later or sign in another way.',
    PASSKEYS_UNAVAILABLE:
        'Passkeys are not available at this address. Sign in with your password.',
    PASSKEY_INVALID:
        'This passkey could not be verified. Try again, or sign in with your password.',
    REAUTH_REQUIRED: 'Confirm your password to continue.',
    passkey: {
        none: 'There is no passkey for Messora on this phone. Sign in with your password, then add one in Settings › Security.',
        exists: 'This passkey is already registered.',
        unsupported:
            'This phone cannot save passkeys right now. Turn on the screen lock and a password manager, then try again.',
        failed: 'The passkey could not be used. Try again, or sign in with your password.',
    },
    LABEL_LIMIT: 'A workspace has at most 500 campaign labels.',
    LABEL_EXISTS: 'Another label already has this name.',
    COMPARE_TOO_SLOW:
        'This comparison takes too long. Try again in a moment, or choose fewer campaigns or a shorter period.',
    COMPARE_TOO_LARGE:
        'More than 500 campaigns carry these labels. Choose a shorter period.',
    COMPARE_EMPTY: 'None of the chosen campaigns has started yet.',
    TEAM_QUESTION_CLOSED: 'This question is settled already.',
    TEAM_QUESTION_CLAIMED: 'A colleague is on this question.',
    TEAM_QUESTION_NOT_CLAIMED: 'Take the question first.',
    TEAM_QUESTION_EXTENDED: 'The time was extended once already.',
    TEAM_QUESTION_NOT_ANSWERED: 'Answer the question first.',
    CUSTOMER_WROTE_AGAIN:
        'The customer wrote again in the meantime. Nothing was sent.',
    CONVERSATION_CLOSED: 'The conversation is closed.',
    ANSWER_REVIEWS_UNAVAILABLE: 'The answer reviews are not available yet.',
    ANSWER_REVIEWS_REGION:
        'In your region Messora has to allow this for your company first.',
    ANSWER_REVIEW_OBJECTED: 'You disagreed with this review already.',
    ANSWER_REVIEW_DECIDED: 'Somebody decided this objection already.',
    ANSWER_REVIEW_OWN: 'Somebody else decides about your own review.',
    COLLEAGUE_TAKES_NO_QUESTIONS:
        'This colleague does not take questions through Ora.',
    COLLEAGUE_CANNOT_SEE_CUSTOMER:
        'This colleague may not see the customer. Only your question can go to them.',
    COLLEAGUE_QUESTIONS_FULL:
        'Too many of your questions wait. Take one back first.',
    COLLEAGUE_QUESTION_CLOSED: 'This question no longer waits for an answer.',
    COLLEAGUE_NOBODY_NAMED: 'Your colleague named nobody else.',
    NOT_THE_MEMBERS_WORDS:
        'A question to a colleague goes in your own words only.',
    ROUTINE_NOT_ALLOWED: 'Your role does not allow this.',
    ROUTINE_EXISTS:
        'You have this already. Change it instead of adding another.',
    ROUTINES_FULL: 'You can have ten tasks at most. Delete one first.',
    ROUTINE_RUNNING: 'This is running already.',
    MEMORY_OFF: 'The memory is off. You can switch it on in Ora settings.',
    MEMORY_FULL: 'Fifty preferences are kept at most. Delete one first.',
    MEMORY_SENSITIVE:
        'This is not kept: customers’ data, passwords, personal numbers and sensitive data such as health do not go into the memory.',
    SUGGESTION_DECIDED: 'Somebody decided about this suggestion already.',
    AI_PROFILE_CHANGED:
        'The Ora profile’s text changed meanwhile. Look at the suggestion again.',
};
export default errors;
