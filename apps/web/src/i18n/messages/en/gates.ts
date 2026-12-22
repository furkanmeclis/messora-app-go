const gates = {
    locked: 'Not in your plan',
    badge: 'Plan',
    includedIn: 'Included in',
    notSoldYet: 'Coming soon as an add-on pack.',
    upgrade: 'Upgrade plan',
    market: {
        badge: 'Market extension',
        install: 'Install from Market',
        get: 'Get it in the Market',
        resume: 'Resume in the Market',
        open: 'Open in the Market',
        not_installed:
            'This module is a Market extension. Your plan can use it: install it from the Market.',
        not_entitled:
            'This module is a Market extension that your plan does not include. You can get it in the Market.',
        paused: 'This module’s Market extension is paused. Resume it in the Market to use it again.',
        requires_inactive:
            'This module’s Market extension needs another extension that is not active. Check it in the Market.',
    },
    learnMore: 'Learn more',
    close: 'Not now',
    existing:
        'Your plan no longer includes this module. What you set up earlier stays visible: you can review and delete it, but not change or add to it.',
    public_api: {
        title: 'API access',
        body: 'Connect your store, CRM or own software to Messora over a REST API.',
        b1: 'Send messages and templates, manage contacts from your systems',
        b2: 'API keys with scopes and monthly quotas',
        b3: 'An interactive reference for your workspace’s own address',
    },
    webhooks: {
        title: 'Webhooks',
        body: 'Messora tells your systems the moment something happens: signed HTTPS requests to your address.',
        b1: 'Messages, conversations, campaigns and contacts as events',
        b2: 'Signed requests, automatic retries and a delivery log',
        b3: 'Test deliveries and example payloads for every event',
    },
    ai_agents: {
        title: 'AI agents',
        body: 'AI agents answer customers around the clock with your own knowledge and hand over to your team when needed.',
        b1: 'Answers from your knowledge base and rules',
        b2: 'Handover to a person with a summary',
        b3: 'AI steps inside your automations',
    },
    byo_ai_keys: {
        title: 'Your own AI keys',
        body: 'Use your own OpenAI, Anthropic or Gemini keys instead of Messora’s AI credits.',
        b1: 'Billing directly with your AI provider',
        b2: 'Choose the models you prefer',
        b3: 'No AI credit limit for your agents',
    },
    custom_smtp: {
        title: 'Your own e-mail server',
        body: 'Send invitations and notifications from your own domain through your SMTP server.',
        b1: 'E-mails from your own address and domain',
        b2: 'Your server’s delivery and reputation',
        b3: 'A test send before switching over',
    },
    custom_domain: {
        title: 'Your own address',
        body: 'Your team signs in at your own domain or sub-domain.',
        b1: 'Your brand in the address bar',
        b2: 'A certificate set up automatically',
        b3: 'API and API reference at the same address',
    },
    mcp_server: {
        title: 'MCP server',
        body: 'Let AI tools such as Claude, ChatGPT or Cursor work with your Messora workspace.',
        b1: 'One secure address for every AI tool',
        b2: 'Exactly the rights of your role',
        b3: 'Automations, templates and messages from your AI tool',
    },
    ai_assistant: {
        title: 'AI assistant',
        body: 'An assistant inside the panel that prepares campaigns, automations and reports with you.',
        b1: 'Ask in plain language, get it done',
        b2: 'Works with your data and your role’s rights',
        b3: 'Every critical step needs your approval',
    },
};
export default gates;
