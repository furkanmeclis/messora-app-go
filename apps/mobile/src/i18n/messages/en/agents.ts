const agents = {
    title: 'AI agents',
    description:
        'How the AI behaves on each WhatsApp number: its instructions, model and handoff.',
    empty: 'No AI agent yet',
    emptyHint:
        'An agent binds the AI to one number. Create one in the web panel.',
    select: 'Select an agent to see its settings.',
    status: { active: 'Active', paused: 'Paused' },
    active: 'Active',
    activeHint: 'Paused agents do not answer or suggest replies.',
    companyDefault: 'Company default',
    systemAI: 'Messora AI',
    noNumber: 'No number',
    number: 'WhatsApp number',
    model: 'Model',
    autoReply: 'Reply automatically',
    autoReplyOn: 'Answers customers on its own',
    autoReplyOff: 'Only suggests replies for the team',
    warnings: {
        disclosure_off:
            'The AI does not say it is an AI. Customers may think they talk to a person.',
        no_number: 'Not bound to a number yet.',
    },
    instructions: 'Instructions',
    instructionsHint:
        'Who the AI is, what it knows about the business, its tone. Platform rules (handoff, disclosure, data collection) are added automatically.',
    instructionsEmpty: 'No instructions yet.',
    editInstructions: 'Edit instructions',
    tokens: '≈ {count} tokens',
    saved: 'Agent saved.',
    handoff: 'Handoff to a person',
    onRequest: 'When the customer asks for a person (always)',
    onLowConfidence: 'When confidence is below {value}',
    onNoAnswer: 'When the AI cannot answer',
    onUnauthorized: 'When an action is not allowed',
    criticalIntents: 'Always for: {intents}',
    takeover: {
        off: 'Stops when a person takes over',
        suggest: 'Keeps suggesting replies after a takeover',
    },
    dataCollection: 'Information collection',
    dataOff: 'Does not collect information',
    dataFields: '{count} field|{count} fields',
    actions: 'Allowed actions',
    actionsNone: 'No actions',
    actionKinds: {
        create_contact: 'Create contacts',
        update_contact_fields: 'Update contact fields',
        add_tag: 'Add tags',
        assign_conversation: 'Assign conversations',
        add_internal_note: 'Add internal notes',
        automation: 'Run an automation',
    },
    disclosure: 'Saying it is an AI',
    disclosureModes: {
        always_first_message: 'In the first message',
        on_question: 'When asked',
        off: 'Never',
    },
    webOnly:
        'The model, handoff, data collection and actions are edited in the web panel.',
    conversation: {
        title: 'AI in this conversation',
        modes: {
            off: 'Off',
            suggest: 'Suggest replies',
            auto_reply: 'Answer automatically',
            awaiting_approval: 'Write replies for approval',
        },
        hints: {
            off: 'No AI in this conversation.',
            suggest: 'The AI drafts replies for the team.',
            auto_reply: 'The AI answers the customer.',
            awaiting_approval:
                'The AI writes replies that a teammate approves before they are sent.',
        },
        changed: 'AI mode changed.',
        unavailable:
            'AI cannot work here: it is off, the number has no active agent, or AI is disabled for the contact.',
    },
};
export default agents;
