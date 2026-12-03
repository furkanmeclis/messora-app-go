/** Notification providers (the Partner API): the platform admin's queue. */
const partners = {
    admin: {
        nav: 'Providers',
        title: 'Providers',
        description:
            'Applications to the provider programme from the website: review them, open the provider’s workspace with a plan that includes the Partner API, or reject them with a reason.',
        search: 'Search company, contact, e-mail or reference',
        all: 'All',
        empty: 'No applications.',
        emptyHint:
            'Applications sent from the provider programme page on the website appear here.',
        columns: {
            company: 'Company',
            contact: 'Contact',
            volume: 'Monthly messages',
            status: 'Status',
            received: 'Received',
            workspace: 'Workspace',
        },
        detail: {
            reference: 'Reference',
            company: 'Company',
            contact: 'Contact',
            email: 'E-mail',
            phone: 'Phone',
            website: 'Website',
            volume: 'Monthly messages',
            locale: 'Language',
            received: 'Received',
            sourcePage: 'Form page',
            ip: 'IP address',
            useCase: 'Use case',
            consents: 'Accepted consents',
            attribution: 'Source',
            decision: 'Decision',
            workspace: 'Workspace',
            workspaceMode: 'Opened as',
            plan: 'Plan',
            decidedBy: 'Decided by',
            decidedAt: 'Decided at',
            reason: 'Reason',
            timeline: 'Timeline',
            open: 'Open application',
        },
        locales: { tr: 'Turkish', en: 'English' },
        modes: {
            new: 'New workspace',
            existing: 'Existing workspace',
        },
        approve: {
            button: 'Approve',
            title: 'Approve this application?',
            description:
                'The provider gets a workspace with the chosen plan and the applicant is e-mailed.',
            plan: 'Plan',
            planHint:
                'Only active plans that include the provider programme and the public API.',
            planPlaceholder: 'Choose a plan',
            noPlan: 'No plan includes the provider programme',
            noPlanHint:
                'Switch the “Provider programme (Partner API)” and “Public API” features on in a plan first.',
            openPlans: 'Open plans',
            workspace: 'Workspace',
            name: 'Workspace name',
            nameHint:
                'Leave empty to use the company name. The applicant is invited as its owner.',
            existing: 'Workspace the applicant owns',
            existingPlaceholder: 'Choose a workspace',
            noExisting:
                'No account with this e-mail address owns an active workspace.',
            existingHint:
                'Its plan is replaced with the chosen one; nothing else changes.',
            note: 'Internal note (optional)',
            noteHint: 'Kept in the timeline; not sent to the applicant.',
            done: 'The application was approved.',
            doneDescription:
                'The workspace is open. Its owner joins with the invitation link below.',
            invitation: 'Owner invitation link',
            invitationHint:
                'Shown only once. The invitation was also e-mailed to the applicant.',
            close: 'Done',
        },
        reject: {
            button: 'Reject',
            title: 'Reject this application?',
            description:
                'The reason is e-mailed to the applicant as you write it: use their language ({language}). They can apply again later.',
            reason: 'Reason',
            done: 'The application was rejected.',
        },
    },
    statuses: {
        pending: 'Waiting',
        approved: 'Approved',
        rejected: 'Rejected',
    },
    volumes: {
        lt_10k: 'Under 10,000',
        '10k_50k': '10,000–50,000',
        '50k_250k': '50,000–250,000',
        '250k_1m': '250,000–1 million',
        gt_1m: 'Over 1 million',
    },
    mailStages: {
        received: 'Application received e-mail',
        approved: 'Approval e-mail',
        rejected: 'Rejection e-mail',
    },
    events: {
        received: 'Application received',
        approved: 'Approved',
        rejected: 'Rejected',
        workspace_created: 'Workspace opened',
        owner_invited: 'Owner invited',
        plan_assigned: 'Plan assigned',
        email_sent: 'E-mail sent',
        email_failed: 'E-mail could not be sent',
    },
    actors: {
        applicant: 'Applicant',
        admin: 'Platform admin',
        system: 'System',
    },
};
export default partners;
