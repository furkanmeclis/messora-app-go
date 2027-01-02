const apiKeys = {
    requiresExtension: 'Requires the {extension} extension',
    title: 'API keys',
    description:
        'Credentials for integrations. Use them as Authorization: Bearer msk_live_….',
    empty: 'No API keys yet',
    emptyHint: 'Create a key to connect another system to Messora.',
    columns: {
        name: 'Name',
        scopes: 'Scopes',
        lastUsed: 'Last used',
        expires: 'Expires',
    },
    base: {
        title: 'Your API address',
        description:
            'Send your requests to this address. A key opens only this workspace; at another company’s address it answers 401.',
        copy: 'Copy base URL',
        copied: 'Base URL copied',
        sample: 'Try a key',
    },
    never: 'Never',
    revoke: 'Revoke',
    revoked: 'API key revoked.',
    revokedMany: '{count} API key revoked.|{count} API keys revoked.',
    revokeManyTitle: 'Revoke {count} API key?|Revoke {count} API keys?',
    create: {
        button: 'Create key',
        title: 'Create an API key',
        description: 'Grant only the scopes the integration needs.',
        copyNow:
            'Copy the key now. For your security it will not be shown again.',
        copyKey: 'Copy key',
        keyCopied: 'Key copied',
        done: 'Done',
        name: 'Name',
        namePlaceholder: 'CRM sync',
        expiresAfter: 'Expires after (days)',
        expiresHint: 'Leave empty for a key that does not expire.',
        scopes: 'Scopes',
        search: 'Search scopes',
        selectedCount:
            '{count} permission selected|{count} permissions selected',
    },
    /** What each permission allows; the same keys as the API's catalogue. */
    permissions: {
        'answer_reviews.decide':
            'See the topics of the answer reviews and decide objections; in the panel only',
        'knowledge.read': 'View the Ora knowledge base',
        'knowledge.answer':
            'See and answer the questions Ora could not; without the right to manage the knowledge base an answer waits for approval',
        'knowledge.manage':
            'Add, refresh and delete sources of the Ora knowledge base',
        'iys.read': 'See İYS settings, opt-out reports and template checks',
        'iys.manage': 'Change İYS settings and approve or cancel İYS reports',
        'ai.manage':
            'Edit Ora profiles and, for the people chosen by the owner, the Ora settings',
        'ai.read': 'View the Ora settings, profiles and credit usage',
        'api_keys.manage': 'Create and revoke API keys',
        'audit.read': 'View the audit log',
        'automations.manage': 'Create, edit and toggle automations',
        'automations.read': 'View automations',
        'campaigns.create': 'Create and edit draft campaigns',
        'campaigns.delete': 'Delete or archive campaigns',
        'campaigns.pause': 'Pause and cancel campaigns',
        'campaigns.read': 'View campaigns and statistics',
        'campaigns.start': 'Start and resume campaigns',
        'channels.manage': 'Connect WhatsApp accounts and change credentials',
        'channels.read': 'View WhatsApp accounts and numbers',
        'contacts.create': 'Create contacts',
        'contacts.delete': 'Delete contacts',
        'contacts.export': 'Export contacts',
        'contacts.import': 'Import contacts from files',
        'contacts.read': 'View contacts, tags and groups',
        'contacts.update': 'Edit contacts, tags, groups and notes',
        'conversations.assign': 'Assign, close and reopen conversations',
        'conversations.read':
            'View conversations assigned to oneself or unassigned',
        'conversations.read_all': 'View every conversation',
        'conversations.reply': 'Send messages in conversations',
        'extensions.manage':
            'Install and remove market extensions in the workspace',
        'library.manage':
            'Edit, share and delete every team file of the library',
        'library.read': 'View and use the media library',
        'library.upload':
            'Upload to the media library and edit one’s own files',
        'messages.send': 'Send messages through the developer API',
        'partner.manage':
            'Create and change sub-customers, grant and adjust credits and set the template credit tariff',
        'partner.read':
            'View the provider’s sub-customers, their credits and the template credit tariff',
        'partner.send':
            'Send notifications for sub-customers and read their status and the templates (nothing else of the Partner API)',
        'privacy.manage':
            'Request an export, anonymization or deletion of the company’s data',
        'search.read':
            'Search the workspace (each type also needs its own read permission)',
        'segments.manage': 'Create, edit and delete segments',
        'segments.read': 'View segments',
        'settings.read': 'View workspace settings',
        'settings.update': 'Change workspace settings',
        'support.manage':
            'Reply to, close and rate every support ticket of the workspace',
        'templates.manage': 'Create, edit, tag, delete and sync templates',
        'templates.read': 'View message templates',
        'users.manage': 'Invite users, change roles and disable accounts',
        'webhooks.manage': 'Manage outgoing webhooks',
        'approvals.manage': 'Decide on approval requests',
        'quick_replies.read': 'View and use the team’s quick replies',
        'quick_replies.manage': 'Create, edit and delete quick replies',
        'departments.read': 'View departments and their members',
        'departments.manage':
            'Create and change departments, members and routing',
        'conversations.transfer': 'Transfer conversations between departments',
        'conversations.route':
            'Answer the routing of a conversation (your own system)',
        'commerce.read': 'View stores and customers’ orders',
        'contact_cards.read':
            'See the customer’s record in a connected system (CRM) beside the conversation',
        'contact_cards.write':
            'Add notes, tasks and appointments to a connected system (CRM) from the conversation',
        'tickets.read': 'View tickets',
        'tickets.manage': 'Create and change tickets',
        templates: {
            create: 'Create templates; without an owner’s or admin’s rights they wait for approval',
        },
    },
    revokeOneTitle: 'Revoke the API key “{name}”?',
    revokeOneText:
        'Every program that uses this key stops working at once. This cannot be undone. Last used: {used}.',
    neverUsed: 'never',
};
export default apiKeys;
