/*
 * Card payments (PayTR), stored cards, automatic renewal, the
 * PayTR admin pages, the exchange rate page and contact tiers.
 */
const cards = {
    pay: {
        button: 'Pay by card',
        title: 'Pay by card',
        description:
            'You pay on PayTR’s secure page; 3-D Secure runs inside it. Messora never sees your card number.',
        amount: 'Amount (tax included)',
        store: 'Save my card for automatic renewals',
        storeHint:
            'Only PayTR’s card token is kept. You can delete the card at any time.',
        continue: 'Continue to payment',
        opening: 'Opening the payment page…',
        test: 'Test mode: no real money is charged.',
        frameTitle: 'PayTR secure payment',
        disabled: 'Card payments are not available yet; pay by bank transfer.',
    },
    result: {
        successTitle: 'Payment received',
        success:
            'Thank you. Proforma {number} is paid; the receipt is on its way to your e-mail.',
        pendingTitle: 'Confirming your payment…',
        pending:
            'PayTR is confirming the payment. This usually takes a few seconds.',
        failedTitle: 'The payment did not go through',
        failed: 'Nothing was charged. You can try again or pay by bank transfer.',
        reason: 'Reason: {reason}',
        back: 'Back to billing',
        notFound: 'This payment was not found.',
        again: 'Back to billing to try again',
    },
    saved: {
        title: 'Saved cards',
        description:
            'Cards stored at PayTR for automatic renewals. Only a token is kept; the default card pays renewals.',
        none: 'No saved card. Pay a proforma by card and choose “Save my card”.',
        expires: 'Expires {month}/{year}',
        default: 'Default',
        makeDefault: 'Make default',
        delete: 'Delete',
        deleteTitle: 'Delete this card?',
        deleteBody:
            'The card is deleted at PayTR too. Without a card, automatic renewal switches off.',
        deleted: 'Card deleted.',
        defaultSet: 'Default card changed.',
    },
    autoRenew: {
        label: 'Automatic renewal',
        hint: 'The default card pays the renewal {days} days before the period ends; failed charges are retried. Turn it off at any time; while it is off, the card is not charged.',
        on: 'Automatic renewal is on.',
        off: 'Automatic renewal is off.',
        needsCard: 'Save a card first.',
    },
    tier: {
        label: 'Contacts',
        range: '{min}–{max} contacts',
        unlimited: '{min}+ contacts',
        extra: '+{price}',
        current: 'Contact tier: {range}',
        pending: 'From the next renewal: {range}',
    },
    quota: {
        title: 'Contacts this period',
        hint: 'Every contact created in the billing period counts, deleted ones too; the count starts again with the next period.',
    },
    admin: {
        nav: {
            paytr: 'Card payments (PayTR)',
            callbacks: 'PayTR callbacks',
            cardPayments: 'Card payments',
        },
        paytr: {
            title: 'Card payments (PayTR)',
            description:
                'PayTR merchant settings. The key and salt are stored sealed and never shown again.',
            enabled: 'Card payments on',
            merchantId: 'Merchant ID',
            merchantKey: 'Merchant key',
            merchantSalt: 'Merchant salt',
            secretSet: 'Saved — enter a new value to replace it',
            secretMissing: 'Not set',
            testMode: 'Test mode',
            testModeHint:
                'PayTR’s test mode: payments are simulated (turn off for live payments).',
            callbackUrl: 'Callback URL (PayTR panel → Settings → Bildirim URL)',
            allowedIps: 'Allowed callback addresses',
            allowedIpsHint:
                'One IP address or CIDR range per line. Empty: any address (the hash is always checked).',
            autoRenewDays:
                'Charge saved cards this many days before the period ends',
            retryDays: 'Retry after (days, comma-separated)',
            saved: 'PayTR settings saved.',
        },
        callbacks: {
            title: 'PayTR callbacks',
            description:
                'Every notification PayTR sent, with the hash check and what processing did. A failed one can be processed again.',
            received: 'Received',
            order: 'Order no.',
            exactOrder: 'Exact order no. (full match)',
            company: 'Company',
            status: 'PayTR status',
            statuses: { success: 'Successful', failed: 'Failed' },
            amount: 'Amount',
            hash: 'Hash',
            hashOk: 'valid',
            hashBad: 'invalid',
            ip: 'Sender',
            outcome: 'Outcome',
            outcomes: {
                processed: 'Processed',
                duplicate: 'Already applied',
                rejected: 'Rejected',
                failed: 'Failed',
                unknown_order: 'Unknown order',
            },
            payload: 'Payload',
            reprocess: 'Process again',
            reprocessed: 'Processed again: {outcome}.',
            all: 'All outcomes',
            empty: 'No PayTR callbacks yet.',
            emptyHint: 'PayTR’s result of each payment appears here.',
        },
        payments: {
            title: 'Card payments',
            description:
                'Payments on PayTR’s page and automatic renewal charges of every company.',
            kind: { checkout: 'Payment page', recurring: 'Automatic renewal' },
            status: { pending: 'Pending', paid: 'Paid', failed: 'Failed' },
            attempt: 'Attempt {n}',
            empty: 'No card payments yet.',
            nextAttempt: 'Next attempt {date}',
            refunded: 'Refunded {amount}',
            refundedLabel: 'Refunded',
            proforma: 'Proforma',
            refund: 'Refund',
            refundTitle: 'Refund through PayTR',
            refundBody:
                'The money goes back to the card. What the payment delivered (period, credits) is not undone: adjust it in the company’s billing.',
            refundAmount: 'Amount ({currency})',
            refundReason: 'Reason',
            refunded_ok: 'Refund sent to PayTR.',
            inquiry: 'Ask PayTR',
            inquiryResult:
                'PayTR: {state} · collected {collected} · refunded {refunded}',
            paidState: 'paid',
            notPaidState: 'not paid',
            all: 'All payments',
            kindLabel: 'Type',
            failedReason: 'Failure reason',
            nextAttemptLabel: 'Next attempt',
        },
        fx: {
            title: 'Exchange rate',
            description:
                'The central bank’s USD → TRY forex buying rate. Sales do not use it directly: TL prices come from the TL price rate in the billing settings, which it can prefill. With the daily rate on, TCMB’s bulletin (today.xml) is fetched every hour.',
            current: 'Current rate',
            updated: 'Updated {date}',
            lastBulletin: 'Last TCMB bulletin: {date}',
            fetchError:
                'Last fetch failed: {error} — the last rate stays in effect.',
            auto: 'Daily TCMB rate',
            rateType: 'TCMB field',
            forexSelling: 'Forex selling (döviz satış)',
            banknoteSelling: 'Banknote selling (efektif satış)',
            fetch: 'Fetch now',
            fetched: 'TCMB bulletin fetched.',
            manual: 'Set the rate by hand',
            manualHint:
                'Recorded at once. With the daily rate on, the next bulletin replaces it.',
            apply: 'Apply',
            applied: 'Rate applied.',
            settingsSaved: 'Exchange rate settings saved.',
            history: 'History',
            historyEmpty: 'No rates yet.',
            day: 'Day',
            currency: 'Currency',
            source: 'Source',
            rate: 'Rate',
            sources: { tcmb: 'TCMB', manual: 'Manual' },
            inEffect: 'applied',
        },
        tiers: {
            title: 'Contact tiers',
            description:
                'Ranges this plan is sold in. A tier’s price is added to the plan’s; its upper end is the company’s contact limit. Leave the list empty for no tiers.',
            key: 'Key',
            max: 'Up to (contacts; 0 = no limit)',
            monthly: 'Monthly (USD)',
            yearly: 'Yearly (USD, empty = 10 months)',
            add: 'Add tier',
            remove: 'Remove',
            save: 'Save tiers',
            saved: 'Contact tiers saved.',
        },
    },
};

export default cards;
