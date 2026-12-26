const channels = {
    title: 'Channels',
    description: 'Your connected WhatsApp accounts and phone numbers.',
    loading: 'Loading',
    accounts: {
        title: 'WhatsApp accounts',
        description: 'The WhatsApp Business accounts your numbers belong to.',
        label: 'WhatsApp accounts',
        empty: 'No WhatsApp account connected',
        emptyManage:
            'Connect a WhatsApp Business account to send messages, templates and campaigns.',
        emptyAsk:
            'Ask an administrator to connect a WhatsApp Business account.',
        statuses: {
            active: 'Active',
            error: 'Error',
            disabled: 'Disabled',
            disconnected: 'Disconnected',
        },
        disconnected: {
            reconnect: 'Reconnect',
            reconnectHint:
                'Choose the same WhatsApp Business account and number in Meta’s window. Waiting replies are sent and paused campaigns go on where they stopped.',
            reconnectManaged: 'Connect again',
            reconnectManagedHint:
                'Messora connected this number for you, so Meta’s window does not open. Waiting replies are sent and paused campaigns go on where they stopped.',
            reconnectOwnHint:
                'Enter a new access token. Waiting replies are sent and paused campaigns go on where they stopped.',
            since: 'Nothing has been sent since {when}. Inbox replies are waiting and campaigns are paused.',
            reasons: {
                partner_removed:
                    'The connection was removed in the WhatsApp Business app or in Business Manager.',
                app_uninstalled:
                    'Messora’s app was removed from the WhatsApp Business account.',
                offboarded:
                    'WhatsApp ended this number’s connection. This can happen when the WhatsApp Business app is not opened for a long time or moves to another phone.',
                token_lost: 'Meta no longer accepts the account’s access.',
            },
        },
        noAppSecret: 'No app secret',
        wabaId: 'WABA ID',
        appId: 'App ID',
        lastSynced: 'Last synced',
        connected: 'Connected',
        sync: 'Sync',
        synced: 'Synced {numbers} phone number(s) and {templates} template(s).',
        enable: 'Enable',
        disable: 'Disable',
        lastErrorHint: 'Until the connection works again, sends fail at once.',
        viewTemplates: 'View templates',
    },
    connect: {
        open: 'Connect account',
        title: 'Connect a WhatsApp Business account',
        description:
            'Use a permanent system-user token with the whatsapp_business_messaging and whatsapp_business_management permissions. Messora checks it with Meta before saving anything.',
        name: 'Name',
        namePlaceholder: 'Main brand',
        wabaId: 'WhatsApp Business Account ID',
        digitsOnly: 'Digits only',
        wabaIdHint:
            'Digits only, from Meta Business Suite → WhatsApp accounts.',
        accessToken: 'Access token',
        accessTokenHint: 'Stored encrypted; it is never displayed again.',
        appId: 'App ID',
        appIdHint: 'Your Meta app: App settings → Basic.',
        appSecret: 'App secret',
        appSecretHint:
            'Same page as the App ID. It verifies the signature of every webhook your app sends; stored encrypted, never shown again.',
        submit: 'Connect',
        done: 'Account connected. Phone numbers and templates were imported.',
    },
    edit: {
        open: 'Edit / replace token',
        title: 'Edit {name}',
        description:
            'Leave a secret empty to keep the current one. A new token is checked with Meta first.',
        nameHint: 'This name shows only in Messora.',
        name: 'Name',
        accessToken: 'New access token',
        accessTokenHint:
            'Checked with Meta first (validity, permissions, expiry). A working token reactivates the account immediately.',
        appIdHint:
            "With the App ID and secret, Messora can read the token's expiry and turn short-lived user tokens into 60-day tokens.",
        appSecret: 'New app secret',
        secretConfigured: 'An app secret is configured.',
        noSecret: 'No app secret yet: webhooks are rejected until you add one.',
        disabled: 'Account disabled.',
        enabled: 'Account enabled.',
        credentialsUpdated: 'Credentials updated.',
        updated: 'Account updated.',
    },
    token: {
        permanent: 'Permanent token',
        until: 'Valid until {date}',
        expired: 'Token expired',
        unknown: 'Token not checked',
        systemUser: 'System User token',
        type: '{type} token',
        checkedAt: 'Checked {date}',
        neverChecked: 'Never checked',
        check: 'Check connection',
        checkOk: 'The connection works.',
        checkFailed: 'Meta refused the token; see the account.',
        replace: 'Replace token',
        code: 'Code {code}',
        metaSays: 'Meta says: {text}',
        problemHint:
            'Nothing can be sent from this account until its connection is renewed. Queued messages fail for this reason.',
    },
    guide: {
        title: 'Get a token that never expires',
        why: 'Tokens copied from the App Dashboard or Graph Explorer expire within hours or days, and the account then stops sending. A System User token does not expire.',
        step1: 'Open Meta Business Settings → Users → System users and add a system user with the Admin role.',
        step2: 'Assign assets: your WhatsApp account (Full control) and your Meta app.',
        step3: 'Click "Generate new token", choose your app and set Token expiration to "Never".',
        step4: 'Tick the permissions whatsapp_business_messaging and whatsapp_business_management.',
        step5: 'Copy the token and paste it here. Messora checks it with Meta before saving.',
        open: 'Open System users in Business Settings',
    },
    disconnect: {
        open: 'Disconnect',
        title: 'Disconnect {name}?',
        blockedTitle: 'This account cannot be removed',
        description:
            'Its phone numbers and templates are removed from Messora. Accounts with message history cannot be removed; disable them instead.',
        blockedDescription:
            '{reason} Conversations and delivery history refer to its numbers, so it stays; a disabled account sends nothing and can be enabled again later.',
        disableInstead: 'Disable instead',
        confirm: 'Disconnect',
        done: 'Account disconnected.',
    },
    phoneApp: {
        title: 'Numbers also used on the phone',
        description:
            'These numbers are also open in the WhatsApp Business app on the phone. Messages written on either side show both on the phone and in the inbox.',
        limit: 'At most {mps} messages per second are sent. Meta sets this limit.',
        contacts: 'Phone address book',
        history: 'Chat history',
        counts: '{messages} messages and {contacts} new contacts transferred.',
        contactStates: {
            pending: 'not accepted by Meta yet, tried again automatically',
            requested: 'requested; contacts that arrive show under Contacts',
            transferred_earlier: 'requested earlier, not requested again',
            requested_elsewhere:
                'requested through another connection, does not arrive in Messora',
            failed: 'not transferred, the time is over',
        },
        historyStates: {
            pending: 'not accepted by Meta yet, tried again automatically',
            waiting: 'waiting for Meta to send it from the phone',
            nothing: 'nothing arrived from the phone',
            running: 'coming in, {progress}%',
            done: 'transferred',
            declined: 'not shared on the phone',
            transferred_earlier: 'requested earlier, not requested again',
            requested_elsewhere:
                'requested through another connection, does not arrive in Messora',
            failed: 'not transferred, the time is over',
        },
        historyHints: {
            running:
                'Meta recommends keeping the app open on the phone during the transfer.',
            nothing:
                'No earlier chats have arrived so far. Meta sends nothing when the phone has none. If they arrive later, they show up here.',
            declined:
                'To share it after all, disconnect in the app on the phone and connect the number again; the history is then requested once more.',
            failed: 'Earlier chats did not arrive. New messages and what you write on the phone keep arriving.',
        },
        help: {
            title: 'Good to know when you also use the phone',
            devices:
                'When you connect, Meta unlinks the computers and tablets linked to the phone; link them again from the phone afterwards. WhatsApp for Windows and Wear OS are not supported.',
            open: 'If the app on the phone is not used for about 14 days, Meta may end the connection.',
            notSynced:
                'Group chats and voice and video calls stay on the phone only.',
            turnedOff:
                'In one-to-one chats, disappearing messages, view once and live location are turned off. Broadcast lists cannot be used; the existing ones can only be read.',
            media: 'Photos and files arrive only for the last 14 days before connecting. Open older ones in WhatsApp on the phone.',
            disconnect:
                'To remove the connection, open Settings → Account → Business Platform in the app on the phone and disconnect.',
            gap: 'The chat history is transferred once. If you disconnect and connect the number again, messages sent and received on the phone in between are not imported into Messora; you find them in WhatsApp on the phone.',
        },
    },
    capacity: {
        title: 'Send capacity per number',
        description:
            'Numbers with campaigns sending or waiting: the current rate against Meta’s ceiling, the share left for campaigns, and the messaging limit.',
        line: '{rate} of {ceiling} msg/s · campaigns get {capacity}',
        limit: 'Messaging limit {used}/{limit} in 24 h',
        noLimit: 'No messaging limit',
    },
    numbers: {
        title: 'Phone numbers',
        description:
            'The default number sends whenever a request or campaign names no sender.',
        empty: 'No phone numbers yet. They are imported when an account is connected or synced.',
        number: 'Number',
        verifiedName: 'Verified name',
        account: 'Account',
        quality: 'Quality',
        messagingLimit: 'Messaging limit',
        throughput: 'Throughput: {level}',
        throughputs: { STANDARD: 'standard', HIGH: 'high' },
        perDay: '{count} person in 24 hours|{count} people in 24 hours',
        unlimited: 'Unlimited',
        limitAssumed:
            'Meta has not reported the messaging limit yet. Until it does, campaigns go to at most {count} people a day.',
        throughputMps: 'Throughput',
        coexistence: 'Also on the phone',
        capWarning:
            'This number is also used in the WhatsApp Business app, so Meta allows at most {mps} messages per second. Large campaigns take longer.',
        perSecond: '{mps} msg/s',

        nameStatus: {
            PENDING_REVIEW: 'Display name in review',
            DECLINED: 'Display name rejected',
            EXPIRED: 'Display name expired',
        },
        newNameStatus: {
            PENDING_REVIEW: 'New name in review',
            DECLINED: 'New name rejected',
        },
        nameProblem: {
            pending_review:
                'Meta is still reviewing the number’s display name. Until it is approved, Meta refuses most messages, so wait with this campaign. WhatsApp Manager shows the status under Account tools, Phone numbers.',
            declined:
                'Meta has rejected the number’s display name and refuses its messages. Change the name in WhatsApp Manager under Account tools, Phone numbers.',
            expired:
                'The approval of the number’s display name has expired and Meta refuses its messages. Submit the name again in WhatsApp Manager under Account tools, Phone numbers.',
        },
        signalsChecked: 'Checked with Meta {when}',
        default: 'Default',
        setDefault: 'Set default',
        defaultChanged: 'Default number changed.',
        notificationMode: 'Notification mode',
        notificationOnly: 'Notifications only',
        notificationOffLabel: 'Inbox',
        notificationOn: 'Notification mode is on.',
        notificationOff:
            'Notification mode is off; the inbox shows this number again.',
        notificationConfirmTitle: 'Use {number} for notifications only?',
        notificationConfirmBody:
            'Its conversations leave the inbox, and the AI, automations and auto-replies stop answering on it. Replies are still stored and reach your webhooks (reply.received); a stop word such as STOP or İPTAL opts the recipient out.',
        notificationConfirm: 'Turn on',
        qualities: {
            unknown: 'Unknown',
            high: 'High',
            medium: 'Medium',
            low: 'Low',
        },
    },
    webhook: {
        title: 'Webhook setup',
        description:
            'Enter these values in the Meta App dashboard under WhatsApp → Configuration. The callback URL must be reachable over public HTTPS.',
        signatureOff: 'Signature verification is off',
        signatureOffHint:
            'No account has an App secret, so every webhook from Meta is rejected: no incoming messages and no delivery updates. Add the App secret to an account (Edit / replace token).',
        callbackUrl: 'Callback URL',
        verifyToken: 'Verify token',
        copyCallbackUrl: 'Copy callback url',
        copyVerifyToken: 'Copy verify token',
        copied: '{label} copied',
        copyFailed: 'Copying is not allowed here; select the text instead.',
        fields: 'Subscribe to these fields',
    },
    meta: {
        tab: 'WhatsApp / Meta',
        title: 'WhatsApp / Meta connection',
        unavailable: {
            title: 'New connections are off right now',
            body: 'Your connected numbers keep working. Write to our support team to connect a new one.',
            support: 'Contact support',
        },
        description:
            "Connect your company's own Meta app. Messora uses only your credentials: Meta's webhooks reach your own address and are verified with your App secret.",
        method: {
            title: 'Connection method',
            ownApp: 'Your own Meta app',
            ownAppHint:
                'Create a Meta app, add WhatsApp and enter its App ID, App secret and a System User token here. Full control; available now.',
            techProvider: 'Messora Tech Provider',
            soon: 'Coming soon',
            techProviderHint:
                'Connect with Meta in a few clicks, without creating an app. Available once Meta approves Messora as a Tech Provider.',
            techProviderHintOn:
                "Connect with Meta in a few clicks through Messora's Meta app, without creating an app.",
        },
        steps: {
            title: 'Connect your own Meta app',
            description: 'Follow the steps in order.',
            app: {
                title: 'Create a Meta app',
                body: 'At Meta for Developers → My Apps → Create app, choose the Business type and add the WhatsApp product. Under App settings → Basic you find the App ID and the App secret.',
                link: 'Open Meta for Developers',
            },
            token: {
                title: 'Create a System User token',
                body: 'In Business Settings → System users add an admin system user, assign it your app and your WhatsApp account, and generate a token that never expires with whatsapp_business_messaging and whatsapp_business_management.',
            },
            account: {
                title: 'Enter the credentials',
                body: 'App ID, App secret, the System User token and your WhatsApp Business Account ID. Messora checks them with Meta before saving; secrets are stored encrypted and never shown again.',
                connect: 'Connect account',
                another: 'Connect another account',
                manage: 'Replace credentials and manage numbers under Channels.',
            },
            webhook: {
                title: 'Set the webhook in your app',
                body: 'In your app open WhatsApp → Configuration → Webhook → Edit, paste the callback URL and the verify token below and click "Verify and save". Then subscribe to these fields:',
            },
            test: {
                title: 'Test the connection',
                body: "Messora checks the token, the phone numbers and your app's webhook subscription on the WhatsApp account (and subscribes it when it is missing), then shows whether webhooks arrive.",
            },
        },
        hostUrl: 'Alternative address',
        hostUrlHint:
            "Your workspace's own address accepts the same webhooks, for existing set-ups. Prefer the callback URL above: it does not change with your domain.",
        rotate: {
            open: 'New address',
            title: 'Create a new webhook address?',
            description:
                'Use this if the address leaked. Enter the new callback URL in your Meta app; the old one keeps working for the period you choose.',
            grace: 'The old address keeps working',
            graceNone: 'Stops at once',
            graceDay: 'for 24 hours',
            grace3: 'for 3 days',
            graceWeek: 'for 7 days',
            confirm: 'Create new address',
            done: 'New webhook address created. Enter it in your Meta app.',
            previousUntil: 'The previous address still works until {date}.',
        },
        verify: {
            open: 'New verify token',
            title: 'Replace the verify token?',
            description:
                'Meta asks for it only when the callback URL is verified. The old token stops working at once; enter the new one when you verify again.',
            confirm: 'Replace',
            done: 'Verify token replaced.',
        },
        health: {
            title: 'Connection health',
            description: 'What Messora sees of the webhooks your app sends.',
            lastWebhook: 'Last webhook',
            never: 'None yet',
            signatureFailures: 'Rejected signatures',
            lastAt: 'last {date}',
            mismatches: 'Events for accounts not connected',
            noSecret:
                'No account has an App secret yet, so every webhook from Meta is rejected.',
            signatureHint:
                'Recent webhooks had a wrong signature. Check that the App secret belongs to the app whose webhook points here.',
            mismatchHint:
                'Your app sent events for WhatsApp account {waba}, which is not connected here; they were dropped. Connect that account or unsubscribe it in your app.',
            tokens: 'Access tokens',
        },
        test: {
            button: 'Test connection',
            ok: 'The connection works.',
            failed: 'The test found a problem.',
            none: 'Connect an account first; the test runs per account.',
            keys: {
                app_secret: 'App credentials',
                token: 'Access token',
                phone_numbers: 'Phone numbers',
                subscription: 'Webhook subscription',
                webhook_target: 'Webhook address',
                webhook: 'Webhooks received',
                inbound: 'Customer messages',
            },
            codes: {
                app_secret_missing:
                    "No App secret is stored, so this account's webhooks are rejected. Add it with Edit / replace token.",
                app_id_missing:
                    'No App ID is stored; the token cannot be checked with your app and media templates cannot be created.',
                app_ok: 'App ID and App secret are stored.',
                token_invalid: 'Meta refused the token: {detail}',
                token_unchecked:
                    "Meta did not report the token's expiry. Check that App ID and App secret belong to the same app, or use a System User token.",
                token_other_app:
                    'The token belongs to app {token_app}, not to App ID {app_id}. Use a System User token of the same app.',
                token_expires:
                    'The token expires on {expires_at}. Replace it with a System User token that never expires.',
                token_ok: 'Valid and never expires.',
                numbers_error:
                    'Meta refused to list the phone numbers: {detail}',
                numbers_none:
                    'The WhatsApp account has no phone number yet; add one in WhatsApp Manager.',
                numbers_ok: '{count} phone number(s) found.',
                subscription_error:
                    'The webhook subscription could not be read or created: {detail}',
                subscribed_now:
                    "Your app was not subscribed to the account's webhooks; Messora subscribed it now.",
                subscribed: "Your app is subscribed to the account's webhooks.",
                not_subscribed:
                    "Your app is still not subscribed to the account's webhooks.",
                webhook_none:
                    'No webhook has arrived yet. Check the callback URL, the verify token and the subscribed fields in your app; the first event comes with the next message or status.',
                webhook_unknown: 'The webhook health could not be read.',
                webhook_signature:
                    'Webhooks arrive, but the latest one ({at}) had a wrong signature. Check the App secret.',
                webhook_ok: 'The last webhook arrived {at}.',
                target_ok:
                    "Meta sends the numbers' message webhooks to Messora.",
                target_waba_elsewhere:
                    "The WhatsApp account sends your app's message webhooks to {url} (an alternate callback URL), not to Messora. Remove the override or point it at Messora's callback URL.",
                target_number_elsewhere:
                    "Meta sends the message webhooks of {number} to {url} (the number's alternate callback URL), not to Messora. Remove the override or point it at Messora's callback URL.",
                target_app_elsewhere:
                    "Your app's callback URL is {url}, not Messora's. Enter Messora's callback URL in the app (WhatsApp → Configuration).",
                target_unchecked:
                    "Meta did not say where it sends the numbers' webhooks ({detail}); skipped.",
                target_unreported:
                    "Meta did not report where it sends the numbers' webhooks; skipped.",
                inbound_none:
                    'Meta reports your messages from {number} as delivered, but no customer message has ever arrived (checked over {days} days). If customers write to this number, Meta may route their messages to another business or app: open Meta Business Settings → Accounts → WhatsApp accounts → the account → the number → Conversation routing and choose your Messora app.',
                inbound_silent:
                    'Meta reports your messages from {number} as delivered, but no customer message has arrived for {days} days (the last one {at}). If customers write to this number, Meta may route their messages to another business or app: open Meta Business Settings → Accounts → WhatsApp accounts → the account → the number → Conversation routing and choose your Messora app.',
                inbound_ok: "Customers' messages arrive; the last one {at}.",
                inbound_quiet:
                    "Too few messages in the last {days} days to tell whether customers' messages arrive.",
                inbound_unknown:
                    "The numbers' recent messages could not be read; skipped.",
            },
        },
        explain: {
            where: 'Where to fix it',
            details: 'Details',
            code: "Meta's code",
            raw: "Meta's own text",
            trace: 'Trace ID (for support)',
        },
        tp: {
            numberTitle: 'Is this number in use in WhatsApp on a phone?',
            numberBody:
                'You must delete its account in the app before you connect. The number then stops working in the app, and WhatsApp erases its chats and their backup. Export the chats you need first, or use a second number: any line that can receive an SMS or a call will do, a landline too.',
            more: 'Fees, permissions and PIN',
            connectAnother: 'Connect another number',
            askSupport: 'Write to our support team',
            successNumber: 'Messages sent to {phone} now arrive in your inbox.',
            paymentMethodLink: 'Open WhatsApp Manager',
            title: 'Connect with Meta',
            description:
                'Connect your WhatsApp number in Meta’s own window: sign in with Facebook, choose your business and number, and enter the code you receive.',
            permissionsTitle: 'What you grant Messora',
            scopes: {
                whatsapp_business_management:
                    'manage the WhatsApp Business Account you choose: numbers, templates, settings and webhooks',
                whatsapp_business_messaging:
                    'send and receive messages on its numbers',
                business_management:
                    'read the business portfolio you choose in the window, limited to the assets you share',
            },
            revoke: "You can remove Messora's access at any time: here with Disconnect, or in Meta Business Settings → Integrations.",
            billingTitle: 'Meta bills you for messages',
            billingHint:
                'WhatsApp conversation and message fees are charged by Meta to your own WhatsApp Business Account, not by Messora, even when you connect through Messora. In Meta’s window or right after it, add your own payment method in WhatsApp Manager (Add payment method): without one, Meta does not deliver paid messages such as marketing and utility templates.',
            pinTitle: 'Two-step verification PIN',
            pinHint:
                'Meta registers the number with a 6-digit PIN. If the number already has one, enter it.',
            pinAuto: 'Let Messora choose one (shown once afterwards)',
            pinOwn: 'Use my own PIN',
            pinLabel: '6-digit PIN',
            pinInvalid: 'The PIN is 6 digits.',
            pinShown:
                'The PIN of your number. You need it if you ever move the number elsewhere, and it is shown only now: please write it down.',
            pinCopy: 'Copy PIN',
            pinCopied: 'PIN copied',
            connect: 'Connect with Meta',
            sdkLoading: "Loading Meta's window…",
            sdkFailed:
                "Meta's window could not be loaded. Make sure the browser does not block facebook.com and try again.",
            popupOpen: "Finish the steps in Meta's window…",
            cancelledByUser:
                'Meta’s window was closed and nothing was connected. You can try again at any time. Stuck somewhere?',
            noNumber: 'No phone number was chosen in Meta’s window.',
            metaError: 'Meta reported an error: {message}',
            coexistence:
                'Numbers that stay on the WhatsApp Business app (coexistence) are not supported yet; choose a number for the Cloud API.',
            kindTitle: 'How will the number be used?',
            kindCloud: 'Only in Messora',
            kindCloudHint:
                'A new number, or one you take out of WhatsApp on your phone.',
            kindApp: 'On the phone and in Messora',
            kindAppHint:
                'The number stays in the WhatsApp Business app on your phone.',
            app: {
                once: 'Your contacts and the last 6 months of chats are transferred to Messora once. Keep the WhatsApp Business app open on your phone until the transfer is done.',
                speed: 'This number sends at most 20 messages per second. Meta sets this limit.',
                devices:
                    'Linked computers and tablets are signed out of WhatsApp; you can link them again from the phone afterwards.',
                controller:
                    'Your business is the data controller for your contacts and chats. Messora processes them on your behalf, as the data processor.',
                dpa: 'Data processing agreement',
                confirm:
                    'I have informed my customers and have a legal basis for transferring my contacts and the last 6 months of my chat history',
                confirmFirst:
                    'This account’s number is also used on the phone. To connect it again, first choose “On the phone and in Messora” above and tick the confirmation.',
                chooseFirst:
                    'A number in the WhatsApp Business app was chosen in Meta’s window. Nothing was connected. To connect it, choose “On the phone and in Messora” above and try again.',
                region: 'Meta does not yet let numbers from this country be connected while they stay in the WhatsApp Business app. You can choose to use the number only in Messora.',
                update: 'The WhatsApp Business app on your phone is out of date. Update it and try again.',
                disconnect:
                    'This number stays in the WhatsApp Business app on your phone. Removing the connection at Meta is done there: in the app, open Settings → Account → Business Platform and disconnect.',
                elsewhereHint:
                    'To transfer it, disconnect the old connection in the app on your phone (Settings → Account → Business Platform), then connect the number here again.',
                reconnectOnly:
                    'A new number that stays on the phone cannot be connected right now. With this choice you can only connect again a number you had connected this way, from its account below.',
                leftConfirm:
                    'This number is no longer used in the WhatsApp Business app',
                cancelTitle: 'Cancel the connection?',
                cancelBody:
                    'The data on the phone has been requested for Messora, and Meta takes that request only once. If you cancel now, data on its way may be lost and cannot be requested again for this number. To finish the connection, do not cancel: use Retry or connect the number again.',
                syncTitle: 'Transfer from the phone',
                contacts: 'Contacts',
                history: 'Chat history',
                states: {
                    pending:
                        'not accepted by Meta yet, tried again automatically',
                    requested: 'requested, coming from the phone',
                    transferred_earlier:
                        'already requested, not requested again; it may still be arriving',
                    requested_elsewhere:
                        'Meta says it was already requested through another connection; it will not arrive in Messora',
                    failed: 'not transferred, the time is over',
                },
            },
            running: 'Connecting…',
            steps: {
                exchange: 'Check what Meta granted',
                claim: 'Reserve the account for this workspace',
                subscribe: "Receive the account's webhooks",
                register: 'Register the number',
                sync_contacts: 'Request the contacts from the phone',
                sync_history: 'Request the chat history from the phone',
                finish: 'Activate the account',
            },
            success: '{name} is connected.',
            paymentMethod:
                'To send message templates, add your payment method in WhatsApp Manager; Meta bills these fees, not Messora.',
            failed: 'Connecting stopped at "{step}".',
            retry: 'Try again',
            retryWithMeta: 'Connect with Meta again',
            cancel: 'Abandon',
            cancelled: 'The unfinished connection was abandoned.',
            unfinished: 'Unfinished connections',
            accountsTitle: "Accounts connected through Messora's Meta app",
            disconnect: 'Disconnect',
            disconnectTitle: 'Disconnect {name} from Messora?',
            disconnectBody:
                "Messora's app stops receiving this account's events and nothing is sent from it any more. Conversations and history stay. You can connect it again with Meta.",
            disconnected: "Disconnected from Messora's Meta app.",
            errors: {
                code_required:
                    "The code from Meta's window was used or has expired (it lives five minutes). Connect with Meta again.",
                code_invalid:
                    'Meta did not accept the code from its window. Connect with Meta again.',
                token_check_failed:
                    'Meta could not confirm what was granted. Try again in a moment.',
                token_invalid:
                    'Meta says the access it granted is no longer valid. Connect with Meta again.',
                token_other_app: 'The access belongs to another Meta app.',
                waba_not_granted:
                    "Meta's window did not share this WhatsApp Business Account with Messora. Connect again and select it.",
                phone_not_in_waba:
                    'The number does not belong to the chosen WhatsApp Business Account.',
                phone_ambiguous:
                    'The chosen WhatsApp Business Account has more than one number and Meta does not say which one was chosen. Connect with Meta again and create a new account for this number, or choose one with a single number.',
                reconnect_other_number:
                    'A number that this account does not have was chosen in Meta’s window. Nothing was changed. Connect again and choose the disconnected number.',
                coexistence_required:
                    'This number is used in the WhatsApp Business app on a phone. Nothing was changed. Connect again with “On the phone and in Messora” above.',
                coexistence_disabled:
                    'New numbers that stay on the phone cannot be connected in this workspace yet. In Meta’s window, choose the number you had connected before.',
                system_token_invalid:
                    'Messora’s access to Meta does not work right now. Write to our support team.',
                system_token_no_access:
                    'Messora has no access to this WhatsApp Business account. Write to our support team.',
                takeover_unconfirmed:
                    'The number is in the WhatsApp Business app on a phone and was left alone. If it should leave the app, write to our support team.',
                left_app_unconfirmed:
                    'This number was connected together with the app on the phone before, and Meta does not say whether it still is there. If it is no longer used there, confirm it and retry.',
                number_check_failed:
                    'Meta did not say whether the number is used in the app on a phone, so it was left alone. Try again in a few minutes.',
                number_limit:
                    'Your plan does not allow more numbers. Upgrade it or disconnect a number you no longer use.',
                waba_in_use:
                    'This WhatsApp Business Account is connected to another Messora workspace.',
                waba_connected_own_app:
                    'This WhatsApp Business Account is connected with your own Meta app. Disable that account under Channels (its history is kept), then try again.',
                subscribe_failed:
                    "Messora's app could not subscribe to the account's webhooks. Try again.",
                register_failed:
                    'Meta did not register the number. If it already has a two-step verification PIN, enter that PIN and try again.',
                finish_failed:
                    'The account could not be read from Meta. Try again.',
                number_in_use:
                    'This number belongs to another connected account.',
                internal: 'Messora could not finish this step. Try again.',
            },
        },
    },
};
export default channels;
