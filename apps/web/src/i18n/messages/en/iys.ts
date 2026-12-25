const iys = {
    notInstalled: {
        title: 'Install the İYS extension first',
        body: 'İYS is a free extension in the Market. It applies only in Türkiye and only to the phone numbers of customers in Türkiye (+90).',
        open: 'Open İYS in the Market',
    },
    scope: 'İYS checks apply only to marketing templates sent to Turkish (+90) numbers. Other countries and service messages are not affected.',
    requirement: {
        required:
            'The platform requires İYS or recorded consent for marketing to +90 numbers.',
        exempt: 'Your company is exempt from the İYS requirement.',
    },
    settings: {
        title: 'Connection',
        description:
            'Your İYS integrator, your İYS and brand codes and who sends the messages.',
        provider: 'Integrator',
        providers: {
            iletimerkezi: 'İleti Merkezi',
            netgsm: 'NetGSM',
            direct: 'Direct İYS access',
        },
        providerHints: {
            iletimerkezi: 'API key and hash from your İleti Merkezi account.',
            netgsm: 'Your NetGSM user code and password; NetGSM also tells Messora about consent changes.',
            direct: 'Your own İYS API user (for companies with direct access).',
        },
        iysCode: 'İYS code',
        brandCode: 'Brand code',
        credentials: 'Credentials',
        credentialsSet:
            'Saved (ending {hint}). Enter new values to replace them.',
        credentialsSetNoHint: 'Saved. Enter new values to replace them.',
        clearCredentials: 'Remove the saved credentials',
        sender: 'Sender',
        senderKinds: {
            company: 'Company',
            sole_trader: 'Sole trader',
        },
        tradeName: 'Trade name',
        mersis: 'MERSİS number',
        soleTraderName: 'Owner’s name',
        soleTraderId: 'Owner’s identity number (T.C.)',
        soleTraderIdSet: 'Saved; enter it again only to change it.',
        recipientType: 'Recipients',
        recipientTypes: {
            BIREYSEL: 'Individuals (BİREYSEL)',
            TACIR: 'Businesses (TACİR)',
        },
        reportMode: 'Opt-out reports to İYS',
        reportModes: {
            approval: 'After my approval',
            automatic: 'Automatically',
            off: 'Not by Messora',
        },
        reportModeHints: {
            approval:
                'Each opt-out waits for you; it is due three business days after the customer opted out.',
            automatic: 'Opt-outs are sent to İYS as they arrive.',
            off: 'You report opt-outs yourself; Messora still tells you about each one.',
        },
        notify: 'Who is told',
        notifyHint: 'Nobody chosen: owners and admins.',
        saved: 'İYS settings saved',
        test: 'Test the connection',
        testOk: 'The connection works.',
        testFailed: 'The connection did not work: {message}',
        verified: 'Verified {date}',
        notVerified: 'Not tested yet',
        webhook: 'Address for NetGSM',
        webhookHint:
            'Give this address to NetGSM for İYS consent changes. Keep it private.',
        copy: 'Copy',
        copied: 'Copied',
        keywords: 'Opt-out words',
        keywordsBody:
            'Customers stop marketing with your stop words (Settings › Consent and opt-out). Add Turkish phrases such as “istemiyorum” so that Turkish customers are understood.',
        addPhrases: 'Add the suggested Turkish phrases',
        phrasesAdded: 'Phrases added to your stop words',
        openConsent: 'Open consent settings',
        testErrors: {
            not_configured:
                'choose your İYS integrator, enter its credentials and save first.',
            auth: 'the integrator refused the credentials, API access is off, or the İYS brand is not active.',
            rate_limited:
                'the integrator asked to slow down; try again in a minute.',
            invalid:
                'the integrator refused the request; check the İYS and brand codes.',
            other: 'the integrator could not be reached; try again later.',
        },
    },
    field: {
        api_key: 'API key',
        api_hash: 'API hash',
        user_code: 'User code',
        password: 'Password',
        username: 'User name',
        sandbox: 'Test environment (yes/no)',
    },
    reports: {
        title: 'Opt-out reports',
        description:
            'WhatsApp opt-outs of Turkish numbers, to be reported to İYS within three business days.',
        empty: 'No reports yet.',
        all: 'All',
        columns: {
            phone: 'Number',
            consentAt: 'Opted out',
            source: 'Source',
            due: 'Due',
            state: 'State',
        },
        states: {
            awaiting_approval: 'Awaiting approval',
            queued: 'Queued',
            sent: 'Sent',
            failed: 'Failed',
            cancelled: 'Cancelled',
        },
        sources: {
            keyword: 'Keyword',
            manual: 'Changed by a member',
            import: 'Import',
            api: 'API',
            automation: 'Automation',
            meta_user_preferences: 'Stopped in WhatsApp',
        },
        approve: 'Send to İYS',
        approved: 'Queued for İYS',
        cancel: 'Do not send',
        cancelTitle: 'Not report this opt-out?',
        cancelBody: 'Say why. The reason is kept in the audit log.',
        cancelReason: 'Reason',
        cancelled: 'Report cancelled',
        overdue: 'Overdue',
        attempts: '{n} attempts; last error: {error}',
        more: 'Show more',
    },
    templates: {
        title: 'Marketing template checks',
        description:
            'Hints only: what each marketing template seems to lack for İYS. Nothing is blocked.',
        empty: 'No marketing templates.',
        ok: 'Nothing seems missing',
        findings: {
            missing_trade_name: 'Your trade name does not appear',
            missing_mersis: 'Your MERSİS number does not appear',
            missing_opt_out: 'No way to opt out (e.g. “Reply RET to stop”)',
            missing_contact: 'No phone number, address or link to reach you',
        },
    },
    evidence: {
        title: 'Consent evidence',
        description:
            'A CSV of Turkish numbers whose consent, İYS status or report changed in the period (at most 366 days). Credentials are never included.',
        from: 'From',
        to: 'To',
        download: 'Download CSV',
    },
    preflight: {
        title: 'İYS (Turkish numbers)',
        inScope: '{n} Turkish (+90) numbers get this marketing template.',
        unconsented: '{n} of them have no recorded marketing consent.',
        checked:
            'İYS: {ret} refused (skipped), {unknown} without a record (sent with a warning), {unavailable} checked when the campaign starts.',
        consentedOnly: 'Send only to people who consented',
        consentedOnlyHint:
            '{n} Turkish numbers without recorded consent are skipped. Otherwise they get it too.',
        gateNeeded:
            'Starting stops here until you choose: install İYS or send only to people who consented.',
        choose: 'Choose',
        suggested:
            'Your audience has Turkish numbers. The free İYS extension checks them with İYS before sending.',
        findings: 'The template seems to lack:',
    },
    gate: {
        later: 'Not now',
        consentedOnlySet:
            'Only people who consented get this campaign. Start it again.',
    },
    recommend: {
        title: 'Turkish customers? Install İYS (free)',
        body: 'Your contacts include Turkish (+90) numbers. The İYS extension checks marketing consent with İYS and reports opt-outs. It applies only in Türkiye.',
        open: 'Open İYS in the Market',
    },
    openSettings: 'Open İYS settings',
};
export default iys;
