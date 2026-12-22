/** The first page of the platform admin panel. */
const adminHome = {
    heading: {
        waiting:
            '{count} thing is waiting for you|{count} things are waiting for you',
        calm: 'Nothing is waiting for you',
    },
    summary: {
        overdueTickets:
            '{count} ticket past its deadline is waiting for a reply.|{count} tickets past their deadline are waiting for a reply.',
        failedCards:
            '{count} failed card payment is waiting for you.|{count} failed card payments are waiting for you.',
        errors: '{count} open error is waiting for you.|{count} open errors are waiting for you.',
    },
    attention: {
        title: 'Needs your attention',
        empty: 'Nothing is waiting',
        emptyHint: 'Payments, tickets, errors and requests show up here.',
        row: '{label}: {count}',
        kind: {
            failed_cards: 'Failed card payments',
            overdue_tickets: 'Tickets past their deadline',
            errors: 'Open errors',
            failed_data_requests: 'Data requests that failed',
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
        title: 'Last {count} days',
        compare: 'Compared with the {count} days before',
        signups: 'New companies',
        revenue: 'Money received',
        messages: 'Messages',
        companies: 'Companies with messages',
    },
    daily: {
        title: 'Daily activity',
        period: 'Last {count} days, compared with the {count} days before',
        revenue: 'Money received',
        messages: 'Messages',
        signups: 'New companies',
        failed: 'Not delivered',
        perDay: {
            revenue: 'Money received per day',
            messages: 'Messages per day',
            signups: 'New companies per day',
        },
        empty: {
            revenue: 'No money received in this period',
            messages: 'No messages in this period',
            signups: 'No new company in this period',
        },
        emptyHint: 'The chart appears with the first entry.',
        counted: 'Messages are counted every 15 minutes.',
    },
    business: {
        inbound: 'Received',
        outbound: 'Sent',
        failed: 'Not delivered',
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
