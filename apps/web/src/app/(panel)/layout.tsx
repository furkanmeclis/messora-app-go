import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar';
import { ConfirmProvider } from '@/components/confirm';
import { Shortcuts } from '@/components/shortcuts';
import { ContextMenuProvider } from '@/components/context-menu';
import { DisplayPreferences } from '@/components/display-preferences';
import { getAppearance } from '@/lib/server/appearance';
import { requireMe } from '@/lib/server/auth';
import { getCapabilities } from '@/lib/server/auth-context';
import { HelpCenterProvider } from '@/components/help-link';
import { RealtimeProvider } from '@/components/realtime';
import { ReauthProvider } from '@/components/reauth';
import { AppSidebar } from './app-sidebar';
import { api } from '@/lib/server/api';
import type { Campaign, Conversation } from '@/lib/types';
import { Topbar, type RunningCampaign } from './topbar';
import { SetupBanner } from './setup-banner';
import { HideOnHome } from './hide-on-home';
import { SupportBanner } from './support-banner';
import { CreditsBanner } from './credits-banner';
import { BillingBanner } from './billing-banner';
import { AppPrompt } from './app-prompt';
import { prefsFor } from '@/lib/format';
import { myMemberships } from '@/lib/server/memberships';
import { lockOf, locksFor } from '@/lib/feature-gates';
import { AssistantSheet } from '@/components/assistant/assistant-sheet';
import { NAV } from '@/lib/navigation';
import { partnerEnabled } from '@/lib/server/partner';

export default async function PanelLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    const me = await requireMe({ allowMfaPending: true });
    const path = (await headers()).get('x-pathname') ?? '/';
    // Roles with mandatory two-factor authentication must enrol before
    // anything else; the API enforces the same rule.
    if (me.mfa_required && path !== '/account/security') {
        redirect('/account/security?enroll=1');
    }
    // Name, logo and formats are public appearance settings (never fail:
    // getAppearance falls back to defaults).
    // The help center the help menu and empty states link to (the
    // platform's branding.help_url). Without one the API answers the support
    // page, which is not a help center: then nothing links to it.
    const [appearance, caps, partner] = await Promise.all([
        getAppearance(),
        getCapabilities(),
        partnerEnabled(me),
    ]);
    const helpCenter =
        caps.links.help !== caps.links.support ? caps.links.help : '';
    const isOwner = me.user.role.key === 'owner';
    const can = (p: string) => me.permissions.includes(p);
    // Starting values for the live top bar; events keep them current. A
    // failure only means the bar starts empty.
    const [unread, running] = me.mfa_required
        ? [[], []]
        : await Promise.all([
              can('conversations.read') || can('conversations.read_all')
                  ? api<Conversation[]>(
                        '/conversations?status=open&unread=true&limit=100',
                    )
                        .then((r) => r.data.map((c) => c.id))
                        .catch(() => [] as string[])
                  : Promise.resolve([] as string[]),
              can('campaigns.read')
                  ? api<Campaign[]>('/campaigns?status=running&limit=20')
                        .then((r) =>
                            r.data.map((c): RunningCampaign => ({
                                id: c.id,
                                name: c.name,
                                total: Number(c.total_recipients),
                                counts: c.counts as Record<string, number>,
                            })),
                        )
                        .catch(() => [] as RunningCampaign[])
                  : Promise.resolve([] as RunningCampaign[]),
          ]);
    // The person's other workspaces (the switcher); support sessions have none.
    const workspaces =
        me.support || me.mfa_required ? [] : await myMemberships();
    // Channels the role may read; the API checks the same rules again when
    // it issues each subscription token.
    const channels: string[] = [];
    // inbox:all names every conversation, so only read_all gets it; agents
    // follow the unassigned pool, and conversations assigned to them arrive
    // on their personal channel (subscribed server-side).
    if (me.permissions.includes('conversations.read_all')) {
        channels.push('inbox:all');
    } else if (me.permissions.includes('conversations.read')) {
        channels.push('inbox:unassigned');
    }
    if (me.permissions.includes('campaigns.read')) {
        channels.push('campaign:all');
    }
    // A workspace switch at the shared app host keeps this layout mounted
    // (same URL, new session): keyed by workspace and user, the realtime
    // connection and every live counter below start over for the new
    // workspace instead of keeping the previous one's channels and state.
    const features = partner ? ['partner'] : [];
    const identity = `${me.tenant?.id ?? ''}:${me.user.id}`;
    return (
        <RealtimeProvider
            key={identity}
            identity={identity}
            channels={channels}
            enabled={!me.mfa_required}
        >
            <HelpCenterProvider url={helpCenter}>
                <ContextMenuProvider>
                    <SidebarProvider>
                        <AppSidebar
                            user={me.user}
                            permissions={me.permissions}
                            organization={appearance.organization_name}
                            logoVersion={appearance.logo?.version}
                            restricted={me.mfa_required}
                            workspaces={workspaces}
                            features={features}
                            locks={locksFor(
                                me,
                                NAV.map((i) => i.id),
                            )}
                            extensionStates={me.tenant?.plan?.extensions}
                        />
                        <SidebarInset>
                            <Shortcuts
                                permissions={me.permissions}
                                restricted={me.mfa_required}
                                features={features}
                                extensions={me.tenant?.plan?.extensions}
                            />
                            <Topbar
                                userId={me.user.id}
                                permissions={me.permissions}
                                restricted={me.mfa_required}
                                features={features}
                                extensions={me.tenant?.plan?.extensions}
                                initialUnread={unread}
                                initialRunning={running}
                            />
                            <ReauthProvider mfaEnabled={me.user.mfa_enabled}>
                                <ConfirmProvider>
                                    <div className="w-full flex-1 p-4 md:p-6 xl:px-8">
                                        {me.support && (
                                            <SupportBanner
                                                support={me.support}
                                            />
                                        )}
                                        {!me.mfa_required && (
                                            <BillingBanner
                                                plan={me.tenant?.plan}
                                                prefs={prefsFor(
                                                    me.user.timezone,
                                                    me.user.locale,
                                                    appearance.date_format,
                                                    appearance.time_format,
                                                )}
                                            />
                                        )}
                                        {me.tenant?.plan
                                            ?.ai_credits_exhausted &&
                                            !me.mfa_required && (
                                                <CreditsBanner />
                                            )}
                                        {isOwner &&
                                            !me.support &&
                                            !appearance.setup_completed &&
                                            !me.mfa_required && (
                                                // The home has a setup row instead.
                                                <HideOnHome>
                                                    <SetupBanner
                                                        organization={
                                                            appearance.organization_name
                                                        }
                                                    />
                                                </HideOnHome>
                                            )}
                                        <DisplayPreferences
                                            timeZone={me.user.timezone}
                                            locale={me.user.locale}
                                            dateFormat={appearance.date_format}
                                            timeFormat={appearance.time_format}
                                        >
                                            {children}
                                            {!me.mfa_required &&
                                                !me.support && (
                                                    <AppPrompt
                                                        userId={me.user.id}
                                                    />
                                                )}
                                            {!me.mfa_required && (
                                                <AssistantSheet
                                                    userName={me.user.name}
                                                    locked={
                                                        lockOf(
                                                            me,
                                                            'ai-assistant',
                                                        ) !== null
                                                    }
                                                />
                                            )}
                                        </DisplayPreferences>
                                    </div>
                                </ConfirmProvider>
                            </ReauthProvider>
                        </SidebarInset>
                    </SidebarProvider>
                </ContextMenuProvider>
            </HelpCenterProvider>
        </RealtimeProvider>
    );
}
