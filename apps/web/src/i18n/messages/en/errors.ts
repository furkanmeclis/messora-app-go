/** Messages for API error codes. */
const errors = {
    ENTRY_NOT_RETRYABLE: 'This entry cannot be tried again.',
    WORKSPACE_ADDRESS_MISSING:
        'The workspace has no address, so the connection cannot be made.',
    ACCOUNT_DELETION_OPEN: 'Your account is already scheduled for deletion.',
    LAST_PLATFORM_ADMIN: 'The platform needs at least one active admin.',
    PLATFORM_ADMIN:
        'Platform administrators cannot delete their own account. Remove the admin access first.',
    MEMBER_UNAVAILABLE:
        'The chosen member can no longer become owner. Reload and choose again.',
    ACCOUNT_DISABLED: 'This account is disabled.',
    ACCOUNT_EXISTS: 'This WhatsApp account is already connected.',
    ACCOUNT_HAS_CAMPAIGNS:
        'This account still has campaigns. Delete or move them first.',
    ACCOUNT_HAS_MESSAGES:
        'This account has message history and cannot be removed.',
    ACCOUNT_LOCKED: 'Too many failed attempts. Try again later.',
    API_KEY_INVALID: 'The API key is invalid.',
    CAMPAIGN_ACTIVE: 'The campaign is running. Pause it first.',
    CAMPAIGN_APPROVED:
        'The campaign was already scheduled or started. Changing it needs the right to start campaigns.',
    CAMPAIGN_CHANGED:
        'Somebody else changed this campaign while you were looking at it. Reload the page and check it again; nothing was sent.',
    TEMPLATE_CATEGORY_CHANGED:
        'Meta changed the template’s category. Check the new category and the estimated cost and confirm again; nothing was sent.',
    TEMPLATE_CATEGORY_UNVERIFIED:
        'The template’s category cannot be read from Meta right now, so sending did not start. Try again in a moment.',
    CAMPAIGN_STARTED: 'The campaign has already started.',
    CAPTCHA_FAILED: 'Could not verify that you are human. Please try again.',
    CHANNEL_FORBIDDEN: 'You cannot use this channel.',
    CONFLICT: 'This conflicts with the current state. Reload and try again.',
    CONTACT_EXISTS: 'A contact with this phone number already exists.',
    CONTACT_IN_TRASH:
        'This phone number belongs to a deleted contact. Restore that contact from the trash or delete it for good first.',
    AUTO_REPLIES_OFF:
        'Recognition of automatic replies is off for this number.',
    NOT_AN_AUTO_REPLY:
        'This message cannot be an automatic reply: answers to buttons and lists, reactions, media, quoted replies and opt-outs never are.',
    AUTO_REPLIES_NOT_APPLIED:
        'Automatic replies count as campaign replies. Turn the effect on first.',
    NOT_WAITING: 'Nobody is waiting for a reply in this conversation.',
    CONTACT_NOT_REACHABLE:
        'This person hides their phone number and cannot be reached from this WhatsApp number yet. Wait until they write to it, or send from the number they wrote to.',
    CREDIT_EXPIRY_REQUIRED: 'Credits need an expiry date in the future.',
    DATA_REQUEST_OPEN: 'You already have an open data request of this kind.',
    DELIVERY_IN_PROGRESS: 'A delivery is in progress. Try again shortly.',
    EMAIL_NOT_CONFIGURED: 'E-mail is not configured.',
    FORBIDDEN: 'You do not have permission to do this.',
    GROUP_EXISTS: 'A group with this name already exists.',
    IDEMPOTENCY_IN_PROGRESS: 'The same request is still being processed.',
    IDEMPOTENCY_KEY_REUSED:
        'This request was already sent with different content.',
    IMPORT_FINISHED: 'This import has already finished.',
    IMPORT_STARTED: 'This import has already started.',
    INSUFFICIENT_CREDITS: 'The customer does not have enough credits.',
    INSUFFICIENT_ROLE: 'Your role does not allow this.',
    INTERNAL_ERROR: 'Something went wrong on the server. Try again.',
    INVALID_CREDENTIALS: 'The e-mail address or password is wrong.',
    INVALID_TRANSITION: 'This action is not possible in the current state.',
    INVITATION_EXISTS: 'This person already has a pending invitation.',
    INVITATION_INVALID: 'This invitation is invalid or has expired.',
    LAST_OWNER: 'The workspace needs at least one owner.',
    MAIL_UNAVAILABLE: 'E-mail settings are not available.',
    MEDIA_NOT_STORED: 'This file is no longer stored.',
    META_DRY_RUN: 'Requests to Meta are disabled on this server (dry run).',
    META_UNREACHABLE: 'Meta could not be reached. Try again.',
    METHOD_NOT_ALLOWED: 'This action is not supported.',
    MFA_ALREADY_ENABLED: 'Two-factor authentication is already on.',
    EMAIL_CODE_INVALID:
        'The code is incorrect. Enter the latest code from the e-mail.',
    EMAIL_CODE_EXPIRED: 'The code expired. Ask for a new one.',
    EMAIL_SIGN_IN_EXPIRED: 'The sign-in attempt ended. Sign in again.',
    EMAIL_CODE_COOLDOWN:
        'We just sent a code. Wait a moment before asking for another.',
    EMAIL_CODE_LIMIT:
        'Too many codes were requested. Try again later or sign in another way.',
    SIGN_IN_TO_CONTINUE: 'You joined the workspace. Sign in to continue.',
    UPDATE_REQUIRED: 'Update the app to sign in on this device.',
    MFA_EXPIRED: 'The sign-in step expired. Sign in again.',
    MFA_INVALID: 'The code is wrong or has expired.',
    MFA_NOT_ENABLED: 'Two-factor authentication is not on.',
    MFA_NOT_STARTED: 'Start the two-factor set-up first.',
    MFA_REQUIRED_BY_POLICY: 'Your role requires two-factor authentication.',
    MFA_SETUP_REQUIRED: 'Set up two-factor authentication to continue.',
    ASSET_IN_USE:
        'This file is still used by campaigns, automations or offers.',
    LIBRARY_ASSET_DELETED: 'The library file of this message was deleted.',
    NOT_FOUND: 'Not found. It may have been deleted.',
    NO_PHONE_NUMBER: 'Connect a WhatsApp number first.',
    NUMBER_OWNED_ELSEWHERE: 'This number belongs to another account.',
    OWNER_ONLY: 'Only the owner can do this.',
    PAYLOAD_TOO_LARGE: 'The file or request is too large.',
    SOURCE_MAP_TOO_LARGE: 'The source map is too large (at most 64 MB).',
    PARTNER_APPLICATION_DECIDED:
        'This application was already decided. Reload the page.',
    PARTNER_CUSTOMER_SUSPENDED:
        'This customer is suspended and cannot send messages.',
    PARTNER_DAILY_LIMIT:
        'This customer reached its daily message limit. Try again tomorrow.',
    PARTNER_NOT_ENABLED:
        'The provider programme is not enabled for this workspace.',
    PARTNER_RESERVATION_SETTLED:
        'These credits were already charged or refunded.',
    PLATFORM_ADMIN_ACCOUNT_DISABLED:
        'This account is disabled. Enable it first.',
    PLATFORM_ADMIN_EXISTS: 'This account is already a platform admin.',
    PLATFORM_ADMIN_NO_ACCOUNT:
        'No account uses this address. The person signs up first, then you add them here.',
    CONTACT_OPTED_OUT: 'This contact opted out of these messages.',
    MARKETING_STOPPED:
        'The customer stopped your marketing messages in WhatsApp.',
    CONTACT_UNDELIVERABLE:
        'Meta could not deliver to this number. Nothing is sent until the customer writes again.',
    OPT_OUT_REQUESTED:
        'The customer asked to stop receiving messages. Confirm or clear the request first.',
    CONSENT_UNKNOWN:
        'This contact’s marketing consent is unknown. Marketing goes only to people with recorded consent, unless unknown consent is deliberately included and the consent settings allow it.',
    CAMPAIGN_TEST_LIMIT:
        'You can send at most 20 test messages an hour. Try again later.',
    BLOCKED_BY_CONSENT: 'Blocked by the contact’s consent.',
    RATE_LIMITED: 'Too many requests. Wait a moment and try again.',
    RECIPIENT_OPTED_OUT: 'The recipient opted out of this customer’s messages.',
    REAUTH_REQUIRED: 'Confirm your password to continue.',
    RESET_TOKEN_INVALID: 'This reset link is invalid or has expired.',
    SCOPE_NOT_ALLOWED: 'This API key scope is not allowed.',
    SEGMENT_EXISTS: 'A segment with this name already exists.',
    SELF_MODIFICATION: 'You cannot change your own role or status.',
    SERVICE_UNAVAILABLE: 'The service is temporarily unavailable.',
    SESSION_INVALID: 'Your session has ended. Sign in again.',
    SETTING_MANAGED_BY_ENV:
        'This setting is managed by an environment variable.',
    SETUP_COMPLETE: 'Setup is already complete.',
    SETUP_TOKEN_INVALID: 'The setup token is invalid or has expired.',
    SMTP_MANAGED_BY_ENV: 'E-mail is configured by environment variables.',
    LABEL_LIMIT: 'A workspace has at most 500 campaign labels.',
    LABEL_EXISTS: 'Another label already has this name.',
    COMPARE_TOO_SLOW:
        'This comparison takes too long. Try again in a moment, or choose fewer campaigns or a shorter period.',
    COMPARE_TOO_LARGE:
        'More than 500 campaigns carry these labels. Choose a shorter period.',
    COMPARE_EMPTY: 'None of the chosen campaigns has started yet.',
    TAG_EXISTS: 'A tag with this name already exists.',
    UNAUTHORIZED: 'Sign in to continue.',
    USER_EXISTS: 'A user with this e-mail address already exists.',
    EMAIL_TAKEN: 'An account with this e-mail already exists. Sign in instead.',
    SLUG_TAKEN: 'This panel address is already in use.',
    SLUG_RESERVED: 'This panel address is reserved. Try another.',
    SIGNUP_DISABLED: 'Sign-ups are closed right now.',
    VERIFICATION_TOKEN_EXPIRED: 'This verification link has expired.',
    VERIFICATION_TOKEN_INVALID:
        'This verification link is invalid or was already used.',
    EMAIL_ALREADY_VERIFIED: 'This e-mail address is already verified.',
    VALIDATION_ERROR: 'Check the highlighted fields: {detail}',
    WEBHOOK_LIMIT: 'The webhook limit has been reached.',
    PLAN_LIMIT_REACHED: 'You have reached the limit of your plan.',
    FEATURE_NOT_IN_PLAN: 'Your plan does not include this feature.',
    PLAN_UNAVAILABLE:
        "The workspace's plan cannot be read right now. Try again in a moment.",
    TEMPLATE_NEEDS_PHONE:
        'One-time code templates can only be sent to a phone number, and this person hides theirs. Use another type of template.',
    TENANT_HOST_NOT_IN_PLAN:
        'This address is for workspaces on the Enterprise plan. Use the shared address instead.',
    PLAN_REQUEST_OPEN: 'A plan change request is already open.',
    AI_CREDITS_EXHAUSTED: 'This month’s AI credits are used up.',
    SUBSCRIPTION_ENDING:
        'The subscription is cancelled. Take the cancellation back before you change the plan.',
    CONTRACT_CONSENT_REQUIRED:
        'Read and accept the distance sales agreement and the pre-contract information form first.',
    CONTRACT_TEXT_CHANGED:
        'The contracts changed since they were shown. Please read and accept them again.',
    CONTRACT_CONSENT_PERSON_ONLY:
        'Only a member of the company, signed in to the panel, can accept the contracts and order.',
    SUBSCRIPTION_OWNER_ONLY:
        'Only an owner of the workspace can cancel the subscription or take that back.',
    SUBSCRIPTION_NOT_RUNNING: 'There is no running subscription to cancel.',
    SUBSCRIPTION_NOT_ENDING: 'There is no cancellation to take back.',
    CARD_CHARGE_RUNNING:
        'A card payment is being processed. Try again in a few minutes.',
    CONTACT_EXPORT_OPEN: 'This person’s export is already being prepared.',
    TWO_FACTOR_RESET_NOT_ALLOWED:
        'You do not have the permission to reset two-factor sign-in.',
    MFA_CODE_REQUIRED:
        'Enter the code from your authenticator app, or a recovery code.',
    PASSWORD_SIGN_IN_REQUIRED:
        'Sign in with your password first to set up two-factor sign-in again.',
    TWO_FACTOR_RESET_NEW_ADDRESS:
        'The account’s e-mail address was changed in the last 14 days; two-factor sign-in cannot be reset now.',
    TWO_FACTOR_RESET_MAIL_FAILED:
        'Two-factor sign-in was reset, but the e-mail could not be sent. Require a new password to send the link again.',
    TWO_FACTOR_RESET_ADMIN:
        'The two-factor sign-in of a platform admin cannot be reset here.',
    NO_ACTIVE_WORKSPACE: 'The person has no active workspace to sign in to.',
    SUBSCRIPTION_READ_ONLY:
        'The workspace is read-only until its subscription is paid: reading and exports work, sending and creating do not.',
    TRY_RATE_REQUIRED:
        'TL prices cannot be quoted yet. Please try again shortly.',
    TRY_RATE_IN_EFFECT:
        'This rate has taken effect and stays in the history. Set a new rate instead.',
    TCMB_RATE_MISSING:
        'No TCMB bulletin is stored yet. Type the rate or fetch TCMB’s rates first.',
    REGION_LOCKED:
        'The region decides billing and this company already has billing documents; ask Messora support to change it.',
    BILLING_COUNTRY_MISMATCH:
        "The invoice country must be the company's region. Change the region in Settings › Language and time first.",
    BILLING_PROFILE_REQUIRED: 'Enter the invoice details first.',
    CURRENCY_MISMATCH:
        'The transfer and the proforma are in different currencies. Match it to the company: it is kept as credit in its own currency.',
    NO_TRY_CREDIT: 'This company has no lira credit.',
    TAX_RATE_OVERLAP:
        'Another rate of this country, or another default, is in effect on some of these days. End that one first.',
    TAX_RATE_REQUIRED:
        'No tax rate is in effect. Nothing can be sold without a default rate.',
    BILLING_NOT_CONFIGURED: 'Payments are not set up yet.',
    PLAN_NOT_SELF_SERVE:
        'This plan is priced per offer; ask Messora for an offer.',
    RENEWAL_DUE: 'Pay the open renewal first; then change the plan.',
    CODE_NOT_FOUND: 'There is no such code. Check the spelling.',
    CODE_INACTIVE: 'This code is no longer valid.',
    CODE_NOT_STARTED: 'This code is not valid yet.',
    CODE_EXPIRED: 'This code has expired.',
    CODE_LIMIT_REACHED: 'This code has been used up.',
    CODE_ALREADY_USED: 'This workspace has already used this code.',
    CODE_NOT_APPLICABLE:
        'This code does not apply here (plan, billing cycle, first purchase or trial rules).',
    CODE_NOT_STACKABLE:
        'A discount is already in effect for this workspace; discounts do not combine.',
    CODE_EXISTS: 'This code exists already.',
    REDEMPTION_RELEASED: 'This redemption is released already.',
    PROFORMA_OPEN:
        'A proforma with a payment on it is open; pay it in full first.',
    PROFORMA_NOT_OPEN:
        'Only an open proforma with nothing paid can be cancelled.',
    INVOICE_PDF_PENDING: 'The official invoice PDF is not attached yet.',
    TRANSFER_NOT_UNMATCHED: 'This transfer is matched or ignored already.',
    PERIOD_ENDING:
        'The period ends today; choose the plan for the next period.',
    QUOTA_EXCEEDED: 'The monthly API quota of this workspace is used up.',
    AI_UNAVAILABLE: 'The AI is not available here: {detail}',
    DRAFT_DECIDED: 'Someone already decided on this draft.',
    AI_DISABLED:
        'AI is turned off for the company. Turn it on in Settings → AI.',
    AI_NOT_CONFIGURED:
        'Messora AI cannot answer at the moment. Try again later; if it lasts, write to support.',
    AI_RATE_LIMITED:
        'The AI provider is rate limiting requests. Try again shortly.',
    AI_QUOTA_EXCEEDED:
        'The AI provider account has no credit or reached its spend limit.',
    AI_AUTH_FAILED: 'The AI provider rejected the API key.',
    AI_PROVIDER_UNAVAILABLE:
        'The AI provider is unavailable or overloaded. Try again shortly.',
    AI_BAD_REQUEST: 'The AI provider rejected the request: {detail}',
    AI_REFUSED: 'The model declined to answer.',
    AI_INVALID_OUTPUT: 'The model’s answer did not match the expected format.',
    AI_PROVIDER_ERROR: 'The AI provider request failed: {detail}',
    NETWORK: 'The server could not be reached. Check your connection.',
    TECH_PROVIDER_DISABLED:
        "Connecting through Messora's Meta app is not available.",
    OWN_META_APP_DISABLED:
        'WhatsApp accounts are connected through Messora; use Connect with Meta.',
    AI_SETTINGS_NOT_EDITOR:
        'Only the owner and the people they chose can change the AI settings.',
    AI_SETTINGS_OWNER_ONLY:
        'Only the owner chooses who can change these settings.',
    ONBOARDING_RUNNING:
        'This account is being connected already; wait a moment.',
    ONBOARDING_FINISHED: 'This connection has finished; start a new one.',
    TECH_PROVIDER_OFF:
        'Complete the Tech Provider settings and turn them on first.',
    SYSTEM_TOKEN_MISSING:
        'No system user token is stored in the Tech Provider settings.',
    SYSTEM_TOKEN_INVALID:
        'Meta does not accept the system user token: it is invalid, belongs to another app, or lacks whatsapp_business_management or whatsapp_business_messaging.',
    SYSTEM_TOKEN_IN_USE:
        'Connected WhatsApp accounts use this token. Replace it with a new one, or disconnect those accounts first.',
    WABA_NOT_REACHABLE:
        'The system user has no access to this WhatsApp account. Assign the account to it in Meta Business Settings.',
    PHONE_NOT_IN_WABA:
        'This number does not belong to the chosen WhatsApp account.',
    WABA_IN_USE: 'This WhatsApp account is connected to another workspace.',
    NUMBER_IN_USE:
        'A number of this account is connected to another workspace.',
    WABA_CONNECTED_OWN_APP:
        'This WhatsApp account is connected with the company’s own Meta app; disable that account first.',
    NUMBER_ALREADY_CONNECTED:
        'This number is connected to this company already.',
    TAKEOVER_CONFIRMATION_REQUIRED:
        'The number is in use elsewhere. Confirm that it moves to Messora.',
    NUMBER_MANAGED_BY_MESSORA:
        'Messora connected this number for you; Meta’s window is not needed.',
    NOT_MANAGED_BY_MESSORA: 'Connect this account again with Meta.',
    MANAGED_BY_MESSORA:
        "This account is connected through Messora's Meta app; Messora manages its credentials.",
    TECH_PROVIDER_DISCONNECTED:
        'This account was disconnected from Messora; connect it again with Meta.',
    WABA_CONNECTED_TECH_PROVIDER:
        "This WhatsApp Business Account is connected through Messora's Meta app; disconnect it there first.",
    NOT_TECH_PROVIDER: 'This account is connected with your own Meta app.',
    PLATFORM_WRITE_DENIED:
        "Only the platform admin can change Messora's Tech Provider settings.",
    GOOGLE_ADS_CONVERSIONS_OFF:
        'Google Ads conversions are switched off. Turn them on under Platform settings → Google to download the files.',
    GOOGLE_NOT_CONFIGURED:
        'This Google service is not connected; add it under Platform settings → Google.',
    GOOGLE_KEY_INVALID: 'The service account’s key cannot be used: {detail}',
    GOOGLE_AUTH_FAILED:
        'Google refused the service account’s key. It may have been deleted or disabled; add a new key.',
    GOOGLE_ACCESS_DENIED:
        'The service account has no access there. Give its address access in the Google product.',
    GOOGLE_API_DISABLED:
        'The API is switched off in the service account’s Google Cloud project: {detail}',
    GOOGLE_NOT_FOUND:
        'Google does not know this id, or the service account cannot see it. Check the connection settings.',
    GOOGLE_QUOTA: 'Google’s request limit is reached. Try again later.',
    GOOGLE_REJECTED: 'Google refused the request: {detail}',
    GOOGLE_UNAVAILABLE: 'Google did not answer. Try again in a moment.',
    GOOGLE_WORKSPACE_GONE:
        'This workspace no longer exists. Read the container again.',
    GOOGLE_TAG_EXISTS: 'The workspace already has this tag: {detail}',
    GOOGLE_CHANGES_OUTDATED:
        'The workspace changed since you opened the page. Check the changes again before publishing.',
    GOOGLE_NOTHING_TO_PUBLISH: 'The workspace has no changes to publish.',
    GOOGLE_TAG_CONFLICTS:
        'The workspace conflicts with a newer version. Solve the conflicts in Tag Manager first.',
    GOOGLE_COMPILER_ERROR:
        'Tag Manager could not build the container. Open it there to see which tag is wrong.',
    GOOGLE_VERSION_NOT_PUBLISHED:
        'The version was created but not published. Publish it in Tag Manager under Versions. {detail}',
    ACCESS_TOKEN_EXPIRED: 'Your session has ended. Sign in again.',
    API_UNREACHABLE: 'The Messora API is not reachable. Try again in a moment.',
    AI_BUDGET_EXCEEDED: 'The workspace’s monthly AI budget is used up.',
    ASSISTANT_TOO_MANY_FILES:
        'Too many files wait to be sent. Send or remove some first.',
    ASSISTANT_FILE_READING: 'A file is still being read. Wait a moment.',
    ASSISTANT_FILE_NOT_READY:
        'The file is not ready, or its download has expired.',
    ASSISTANT_BUSY: 'Ora is still answering in this chat.',
    ASSISTANT_NOT_CONFIGURED: 'Ora has no AI model yet.',
    ASSISTANT_QUESTION_CLOSED: 'This question no longer takes an answer.',
    ASSISTANT_NOT_PENDING: 'This action was already decided.',
    ASSISTANT_RATE_LIMITED: 'Too many questions in a minute. Wait a moment.',
    ASSISTANT_SUPPORT_SESSION: 'Ora is not available in support sessions.',
    BATCH_FAILED: 'Unique codes could not be generated. Try another prefix.',
    BOOTSTRAP_COMPLETE: 'The platform already has an admin.',
    BOOTSTRAP_TOKEN_INVALID:
        'This link is invalid or has expired. Create a new one with `messora admin create`.',
    CALLBACK_NOT_VERIFIED:
        'This callback’s hash did not match; it cannot be processed.',
    CAMPAIGN_FINISHED: 'A finished campaign cannot be changed.',
    CARD_CHECKOUT_FAILED:
        'PayTR did not open the payment page. Try again or pay by bank transfer.',
    CARD_DELETE_FAILED: 'PayTR did not delete the card. Try again later.',
    CARD_PAYMENTS_DISABLED: 'Card payments are not available.',
    CARD_PAYMENT_NOT_PAID: 'Only a paid card payment can be refunded.',
    CARD_REFUND_FAILED: 'PayTR refused the refund: {detail}',
    CREDITS_UNAVAILABLE: 'AI credits are not available.',
    DATA_REQUEST_DECIDED: 'The request is no longer waiting for a decision.',
    DATA_REQUEST_NOT_CANCELLABLE: 'The request can no longer be cancelled.',
    DECLARATIONS_CHANGED: 'The declarations changed. Read them again.',
    DOMAIN_NOT_VERIFIED: 'Verify the domain first.',
    DOMAIN_REQUIRED: 'The first company’s main address cannot be removed.',
    COMPANY_ACTIVE: 'The company is active. Suspend it first.',
    PURGE_REFUSED: 'This cannot be purged.',
    DELETION_NOT_DUE:
        'The workspace runs again, or its deletion date has not come.',
    PURGE_RUNNING: 'A purge of this is already running.',
    DOMAIN_TAKEN: 'This domain is already in use.',
    EMAIL_CHANGE_INVALID: 'This confirmation link is invalid or has expired.',
    EMAIL_NOT_VERIFIED:
        'Confirm your e-mail address first: open the link we sent you, or request a new one.',
    EXPORTS_UNAVAILABLE: 'Exports are not available.',
    EXPORT_NOT_READY: 'The export is not ready or its link has expired.',
    EXPORT_TOO_LARGE:
        'The export is too large for a direct download; create it as a report.',
    FEEDBACK_LISTING_EXISTS: 'Your company is on the customer list already.',
    FEEDBACK_NOT_PUBLISHED: 'This text was never published.',
    FEEDBACK_OFF: 'This form is not offered at the moment.',
    FEEDBACK_PERMISSION_ENDED:
        'The permission was taken back; this text may not be published.',
    FEEDBACK_SET_CHANGED:
        'Somebody else changed these texts in the meantime. Reload the page.',
    FEEDBACK_CONVERTED: 'This feedback is already a ticket.',
    HANDOFF_INVALID:
        'This sign-in link is invalid or has expired. Sign in again.',
    META_API_ERROR: 'Meta rejected the request: {detail}',
    MOBILE_PUSH_UNAVAILABLE: 'Mobile push cannot be configured here.',
    NO_BASE_DOMAIN: 'Workspace addresses are not set up (TENANT_BASE_DOMAIN).',
    NO_SAVED_CARD: 'There is no saved card.',
    OAUTH_ACCOUNT_UNVERIFIED:
        'Confirm your Messora e-mail address first (sign in with your password), then link this account.',
    OAUTH_ALREADY_LINKED:
        'An account of this provider is already linked. Unlink it first.',
    OAUTH_EMAIL_UNVERIFIED:
        'The provider has no verified e-mail address for this account. Verify it there first.',
    OAUTH_FAILED: 'The provider did not confirm the sign-in. Try again.',
    OAUTH_IDENTITY_TAKEN:
        'This account is already linked to another Messora account.',
    OAUTH_NONCE_INVALID: 'This sign-in attempt expired. Start again.',
    OAUTH_NO_ACCOUNT:
        'There is no Messora account for this address. Sign in with your password, or ask for an invitation.',
    APPLE_NOTIFICATION_INVALID: 'Apple’s notification could not be verified.',
    OAUTH_RELAY_NO_ACCOUNT:
        'Apple hides your e-mail address, so Messora cannot find the account or invitation it belongs to. Sign in with the address you were invited with, then link Apple under Account → Security.',
    OAUTH_PROVIDER_DISABLED: 'This sign-in method is not available.',
    OAUTH_STATE_INVALID:
        'This sign-in attempt expired or was already used. Start again.',
    LAST_DATE_PASSED:
        'The campaign’s last date is before it would go on. Change the plan for later tries first.',
    OFFER_EXPIRED:
        'The offer has ended. Choose a running offer or create a new one.',
    QUICK_REPLY_SHORTCUT_TAKEN:
        'Another quick reply already uses this shortcut.',
    ONBOARDING_CODE_REQUIRED:
        'The code exchange failed: the company must connect with Meta again from its panel.',
    channel_disconnected:
        'The WhatsApp account is disconnected. Connect it again first.',
    COEXISTENCE_DISABLED:
        'Connecting a number that stays in the WhatsApp Business app is not available in this workspace yet.',
    RECONNECT_OTHER_NUMBER:
        'A number that this account does not have was chosen in Meta’s window. Nothing was changed; try again and choose the disconnected number.',
    RECONNECT_OTHER_WABA:
        'Another WhatsApp Business account was chosen in Meta’s window. Nothing was changed; try again and choose the same account. To add the other account, use Connect with Meta.',
    OUTSIDE_SERVICE_WINDOW:
        'The customer has not written to this number in the last 24 hours; only approved templates can be sent.',
    PARTNERS_UNAVAILABLE: 'Approvals are not available.',
    PASSKEYS_UNAVAILABLE:
        'Passkeys are not available at this address. Sign in with your password.',
    PASSKEY_EXISTS: 'This passkey is already registered.',
    PASSKEY_INVALID:
        'This passkey could not be verified. Try again, or sign in with your password.',
    PASSKEY_LIMIT: 'You have reached the passkey limit. Remove one first.',
    PASSWORD_RESET_REQUIRED:
        'Choose a new password with “Forgot password” to continue.',
    PAYTR_UNAVAILABLE: 'PayTR did not answer. Try again later.',
    PLAN_EXISTS: 'A plan with this key already exists.',
    TEMPLATE_EXISTS: 'A template with this name already exists.',
    TEMPLATE_NOT_EDITABLE:
        'Only approved, rejected and paused templates can be edited.',
    TEMPLATE_IN_CAMPAIGN:
        'A scheduled, running or paused campaign uses this template.',
    TEMPLATE_EDIT_LIMIT:
        'Meta allows one edit of an approved template in 24 hours and 10 in 30 days.',
    TEMPLATE_TAG_EXISTS: 'Another template tag has this name.',
    TOO_MANY_TAGS: 'Delete some template tags first (at most 200).',
    PRICE_CHECK_CHANGED:
        'This price changed since you opened the page. Look at it again.',
    PRICE_HELD: 'This price is unusual and needs its own confirmation.',
    PLAN_REQUEST_CLOSED: 'The request is already closed.',
    PROVIDER_EXISTS:
        'Messora already has a key for this provider; edit it instead.',
    REFERRAL_DECIDED:
        'This referral was already decided; revoke a counting one instead.',
    REFERRAL_NOT_IN_REVIEW:
        'Only a referral waiting for review can be approved.',
    REFERRAL_NOT_QUALIFIED: 'Only a referral that counts can be revoked.',
    REWARD_REVOKED: 'This reward was already revoked.',
    SEALER_UNAVAILABLE: 'Secrets cannot be stored.',
    STORAGE_UNAVAILABLE: 'File storage is not available.',
    SUPPORT_ACCESS_UNAVAILABLE: 'Support access is not available.',
    SUPPORT_READ_ONLY: 'This support session is read-only.',
    SUPPORT_SESSION: 'This is not possible in a support session.',
    SUPPORT_SESSION_NOT_ALLOWED: 'This is not possible in a support session.',
    SUPPORT_TICKET_MERGED:
        'This ticket was merged into another one; continue there.',
    SUPPORT_TICKET_NOT_RESOLVED:
        'A ticket can be rated once it is resolved or closed.',
    TENANT_NOT_ACTIVE: 'The company is not active.',
    TENANT_NOT_FOUND: 'There is no Messora workspace at this address.',
    TENANT_NOT_SUSPENDED: 'The company is not suspended.',
    TENANT_SUSPENDED: 'This workspace is suspended.',
    PRIVACY_DECLARATION_CHANGED:
        'The privacy declaration changed; read it again before installing.',
    ALREADY_INSTALLING:
        'The extension is being installed; try again in a moment.',
    NOT_INSTALLED: 'Install the extension first.',
    CONNECTIONS_UNAVAILABLE:
        'Connections are not available on this installation.',
    CONNECTION_EXISTS: 'This address is connected already.',
    SINGLE_CONNECTION:
        'This extension connects one account; remove the current one first.',
    STORE_NOT_CONNECTED:
        'The store’s connection is not active. Check the connection first.',
    CONNECTION_PENDING:
        'The connection is waiting for approval on the other service.',
    TOO_MANY_DRAFTS: 'Delete some template drafts first (at most 200).',
    UNEXPECTED_RESPONSE: 'The server sent an unexpected answer. Try again.',
    WEB_PUSH_DISABLED: 'Web push is not available.',
    WEB_PUSH_UNAVAILABLE: 'Web push cannot be configured here.',
    EXTENSION_NOT_ACTIVE: 'This extension is not active in your workspace.',
    EXTENSION_NOT_OFFERED: 'Your plan does not offer this extension.',
    EXTENSION_REQUIRES: 'Install the extensions this one needs first.',
    EXTENSION_NEEDS_PERIOD:
        'Pay the plan first; extensions are bought for a paid period.',
    EXTENSION_NOT_PURCHASABLE:
        'Your plan does not sell this extension: it includes it, does not offer it, or it is free.',
    EXTENSION_TRIAL_USED: 'This workspace has tried this extension already.',
    EXTENSION_NO_TRIAL: 'This extension has no free trial.',
    EXTENSION_NOT_PRICED: 'This extension has no price yet; ask Messora.',
    EXTENSION_OWNED:
        'The workspace has this extension already, or it waits for the first plan proforma.',
    EXTENSION_NOT_SUBSCRIBED:
        'The workspace has no bought subscription of this extension.',
    EXTENSION_PURCHASE_REQUIRED:
        'This extension is sold on your plan; buy it in the Market first.',
    EXTENSION_HAS_DEPENDENTS:
        'Other installed extensions need this one; remove them first.',
    REQUESTER_GONE: 'The member who asked can no longer act in the workspace.',
    DEPARTMENT_LEAD_NOT_ALLOWED:
        'Department leads cannot change this; an owner or admin can.',
    DEPARTMENT_LAST_LEAD: 'A department keeps at least one lead.',
    DEPARTMENT_CODE_TAKEN: 'Another department already uses this code.',
    DEPARTMENT_IS_DEFAULT:
        'The default department cannot be archived; make another one the default first.',
    DEPARTMENT_HAS_OPEN_CONVERSATIONS:
        'The department still has open conversations; transfer or close them first.',
    DEPARTMENT_ARCHIVED: 'This department is archived; restore it first.',
    DEPARTMENT_DEFAULT_REQUIRED:
        'Choose a default department before finishing the setup.',
    CONVERSATION_READ_ONLY:
        'You can read this conversation but not act on it: it was transferred to another department.',
    ROUTING_NOT_PENDING:
        'The conversation is not waiting for routing any more.',
    DEPARTMENTS_MODE_OFF: 'Finish the departments setup first.',
    CONVERSATION_TAKEN: 'Somebody has this conversation already.',
    DEPARTMENT_IN_USE:
        'The department has held conversations or tickets; archive it instead.',
    IYS_EXTENSION_REQUIRED:
        'Marketing templates to Turkish (+90) numbers need the İYS extension or recorded marketing consent. Install İYS (free) or send only to people who consented.',
    KNOWLEDGE_READING: 'This source is being read already.',
    IYS_REFUSED: 'İYS shows that this number refused marketing messages (RET).',
    IYS_UNAVAILABLE:
        'İYS could not be reached, so the marketing message was not sent. Try again shortly.',
    IYS_NOT_CONFIGURED:
        'Choose your İYS integrator and enter its credentials first.',
    IYS_NOT_EXEMPT: 'This company is not exempt from the İYS requirement.',
    IYS_REPORT_STATE: 'This İYS report can no longer be changed.',
    AUTOMATION_CHANGED:
        'This automation was changed by someone else or in another tab while you were editing. Your changes were not saved; reload the page and make them again.',
    number_in_use: 'This number is open to another ClickFix connection.',
    CONNECT_REQUEST_EXPIRED:
        'This connect request has expired. Start again in ClickFix.',
    CONNECT_INVALID_CLIENT: 'This app is not registered with Messora.',
    CONNECT_INVALID_REDIRECT_URI:
        'The return address is not the registered one. Nothing was connected.',
    CONNECT_INVALID_REQUEST:
        'The connect request is incomplete. Start again in ClickFix.',
    CONNECT_CLIENT_NOT_ALLOWED:
        'This test app works in Messora’s test workspaces only.',
    CONNECTION_ENDPOINT_EXISTS:
        'This connection has its webhook endpoints already.',
    CONNECTION_NOT_ACTIVE: 'The connection is not active yet.',
    CONNECTION_NOT_ALLOWED: 'This is not available to a connection.',
    NOT_A_CONNECTION: 'This API key does not belong to a connection.',
    AUTOMATIC_REPLIES_NOT_OWNED:
        'Messora does not send the automatic replies of this number. You can change that in the settings of the ClickFix connection.',
    AUTOMATIC_REPLIES_PAUSED:
        'The automatic replies of this conversation are paused.',
    NUMBER_NOT_CONNECTED: 'The conversation’s number is not open to ClickFix.',
    SENDER_REQUIRED: 'It does not say who wrote the message.',
    CONVERSATION_ADVANCED:
        'Somebody else has written to the customer in the meantime. Your message was not sent.',
    ANSWER_WARNINGS:
        'The answer seems to hold a price, a date or personal data. Check it and confirm.',
    ANSWER_WAITING:
        'An answer to this question is waiting for approval. It has to be decided first.',
    ANSWER_DECIDED: 'This answer was decided already.',
    QUESTION_CLOSED: 'This question is closed. Open it again first.',
    TEAM_QUESTION_CLOSED: 'This question is settled already.',
    TEAM_QUESTION_CLAIMED: 'A colleague is on this question.',
    TEAM_QUESTION_NOT_CLAIMED: 'Take the question first.',
    TEAM_QUESTION_EXTENDED: 'The time was extended once already.',
    TEAM_QUESTION_NOT_ANSWERED: 'Answer the question first.',
    CUSTOMER_WROTE_AGAIN:
        'The customer wrote again in the meantime. Nothing was sent.',
    CONVERSATION_CLOSED: 'The conversation is closed.',
    ANSWER_REVIEWS_UNAVAILABLE: 'The answer reviews are not available yet.',
    ANSWER_REVIEWS_REGION: 'In your region Messora has to allow this first.',
    ANSWER_REVIEW_OBJECTED: 'You objected to this review already.',
    ANSWER_REVIEW_DECIDED: 'Somebody decided this objection already.',
    ANSWER_REVIEW_OWN: 'Somebody else decides about your own review.',
    ROUTINE_NOT_ALLOWED: 'Your role does not allow this.',
    ROUTINE_EXISTS:
        'You have this already. Change it instead of adding another.',
    ROUTINES_FULL: 'You have ten jobs. Delete one first.',
    ROUTINE_RUNNING: 'This is running already.',
    MEMORY_OFF: 'The memory is off. You can switch it on in Ora’s settings.',
    MEMORY_FULL: 'Fifty things are remembered. Delete one first.',
    MEMORY_SENSITIVE:
        'This is not remembered: customers’ data, passwords, numbers and addresses that name a person, health and other sensitive data are not kept.',
    SUGGESTION_DECIDED: 'This suggestion was decided already.',
    AI_PROFILE_CHANGED:
        'The AI profile’s instructions changed meanwhile. Look at the suggestion again.',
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
};
export default errors;
