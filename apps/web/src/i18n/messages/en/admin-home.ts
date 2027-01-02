/** The first page of the platform admin panel. */
const adminHome = {
    heading: {
        waiting:
            '{count} thing is waiting for you|{count} things are waiting for you',
        calm: 'Nothing is waiting for you',
    },
    attention: {
        emptyHint: 'Payments, tickets, errors and requests show up here.',
        row: '{label}: {count}',
        kind: {
            failed_cards: 'Failed card payments',
            overdue_tickets: 'Tickets past their deadline',
            errors: 'Open errors',
            failed_data_requests: 'Data requests that failed',
            workspace_deletions: 'Workspaces due for deletion',
            read_only: 'Read-only companies (unpaid)',
            past_due: 'Companies with a late payment',
            overdue_proformas: 'Overdue proformas',
            data_requests: 'Data requests to approve',
            unmatched_transfers: 'Unmatched bank transfers',
            failed_onboardings: 'Number connections that failed',
            open_tickets: 'Open support tickets',
            plan_requests: 'Plan change requests',
            provider_applications: 'Provider applications',
            pending_invoices: 'Invoices to issue',
            trials_ending: 'Trials ending within 7 days',
            feedback: 'Unread feedback',
            feedback_answers: 'Unread form answers',
            feedback_to_remove: 'Published texts to take off the website',
            my_tickets: 'Open tickets assigned to you',
            mobile_errors: 'Open mobile app errors',
        },
        nextDue: 'First one: {time}',
        lastSeen: 'Last seen: {time}',
    },
    actions: {
        tickets: 'Open tickets',
        errors: 'Open errors',
        payments: 'Open payments',
        subscriptions: 'Open subscriptions',
        review: 'Review',
    },
    figures: {
        signups: 'New companies',
        messages: 'Messages',
        companies: 'Companies with messages',
    },
    daily: {
        failed: 'Not delivered',
        empty: {
            revenue: 'No money received in this period',
            messages: 'No messages in this period',
            signups: 'No new company in this period',
        },
        counted: 'Messages are counted every 15 minutes.',
    },
    business: {
        inbound: 'Received',
        outbound: 'Sent',
        failed: 'Not delivered',
    },
    setup: {
        title: 'The set-up is not complete',
        ai_key: {
            title: 'The default Ora key is missing',
            hint: 'Ora does not work for any company until the key is set.',
        },
        alert_recipients: {
            title: 'Nobody receives alerts',
            hint: 'No one gets an e-mail when something fails.',
        },
        backup_check: {
            title: 'Backups are not checked',
            hint: 'It is not known when the last backup was made.',
        },
        backup_overdue: {
            title: 'The backup is overdue',
            hint: 'The last backup is older than it should be.',
        },
        company_details: {
            title: 'The company details are incomplete',
            hint: 'Proformas are issued without complete seller details.',
        },
    },
    system: {
        ok: 'Everything works',
        problem: 'Problem: {names}',
        unknown: 'The system state could not be read',
        failedJobs: 'Failed jobs: {count}',
        version: 'Version {version}',
    },
    recent: {
        title: 'What happened recently',
        empty: 'Nothing happened yet',
        kind: {
            company_created: 'New company',
            payment: 'Payment received',
            card_failed: 'Card payment failed',
            ticket: 'Support ticket',
            plan_request: 'Plan change request',
            data_request: 'Data request',
            provider_application: 'Provider application',
            number_connected: 'Number connected',
        },
    },
};

export default adminHome;
