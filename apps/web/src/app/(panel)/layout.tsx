import { cookies, headers } from 'next/headers';
import { HardRedirect } from '@/components/hard-redirect';
import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar';
import { ConfirmProvider } from '@/components/confirm';
import { OrderConsentProvider } from '@/components/order-consent';
import { ActionGuard } from '@/components/action-guard';
import { FocusKeeper, SkipLink } from '@/components/focus-keeper';
import { Shortcuts } from '@/components/shortcuts';
import { ContextMenuProvider } from '@/components/context-menu';
import { DisplayPreferences } from '@/components/display-preferences';
import { SUPPORT_CHANNEL } from '@/lib/realtime-sync';
import { api } from '@/lib/server/api';
import { getAppearance } from '@/lib/server/appearance';
import { requireMe } from '@/lib/server/auth';
import { getCapabilities } from '@/lib/server/auth-context';
import { HelpCenterProvider } from '@/components/help-link';
import { RealtimeProvider } from '@/components/realtime';
import { MemberProvider } from '@/components/member';
import { ReauthProvider } from '@/components/reauth';
import { TabIdentity } from '@/components/tab-identity';
import { UnsavedGuard } from '@/components/unsaved-guard';
import { AppSidebar } from './app-sidebar';
import { Topbar } from './topbar';
import { SetupBanner } from './setup-banner';
import { HideOnHome } from './hide-on-home';
import { SupportBanner } from './support-banner';
import { CreditsBanner } from './credits-banner';
import { BillingBanner } from './billing-banner';
import { AppPrompt } from './app-prompt';
import { PasskeyOffer } from '@/components/passkey-offer';
import { PASSKEY_OFFER_COOKIE } from '@/lib/auth/passkey-offer';
import type { Schemas } from '@/lib/types';
import { prefsFor } from '@/lib/format';
import { myMemberships } from '@/lib/server/memberships';
import { lockOf, locksFor } from '@/lib/feature-gates';
import { AssistantSheet } from '@/components/assistant/assistant-sheet';
import { ColleagueQuestions } from '@/components/colleague-questions/colleague-questions';
import { OraGreeting } from '@/components/routines/greeting';
import { TeamQuestions } from '@/components/team-questions/team-questions';
import { Feedback } from '@/components/support/feedback';
import { FeedbackEngine } from '@/components/feedback/engine';
import { NAV } from '@/lib/navigation';
import { partnerEnabled } from '@/lib/server/partner';
import { reviewsShown } from '@/lib/answer-reviews';
import { answerReviewState } from '@/lib/server/answer-reviews';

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
        return <HardRedirect to="/account/security?enroll=1" />;
    }
    // Name, logo and formats are public appearance settings (never fail:
    // getAppearance falls back to defaults).
    // The help center the help menu and empty states link to (the
    // platform's branding.help_url). Without one the API answers the support
    // page, which is not a help center: then nothing links to it.
    const [appearance, caps, partner, reviews] = await Promise.all([
        getAppearance(),
        getCapabilities(),
        partnerEnabled(me),
        answerReviewState(me),
    ]);
    const helpCenter =
        caps.links.help !== caps.links.support ? caps.links.help : '';
    const isOwner = me.user.role.key === 'owner';
    // Without a number nothing works: only then the setup asks on every
    // page. The rest waits on the home's first steps.
    const needsSetup =
        isOwner &&
        !me.support &&
        !me.mfa_required &&
        !appearance.setup_completed &&
        (await api<unknown[]>('/channels/phone-numbers').then(
            (r) => r.data.length === 0,
            () => false,
        ));
    // The person's other workspaces (the switcher); support sessions have none.
    const workspaces =
        me.support || me.mfa_required ? [] : await myMemberships();
    // Just signed in with a password: offer a passkey, unless there is one.
    const offerPasskey =
        !!(await cookies()).get(PASSKEY_OFFER_COOKIE) &&
        caps.passkeys === true &&
        !me.support &&
        !me.mfa_required &&
        (await api<Schemas['Passkey'][]>('/me/passkeys').then(
            (r) => r.data.length === 0,
            () => false,
        ));
    // Channels the role may read; the API checks the same rules again when
    // it issues each subscription token.
    // Every member sees the workspace's support tickets.
    const channels: string[] = [SUPPORT_CHANNEL];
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
    if (reviewsShown(reviews)) features.push('answer-reviews');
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
                    <TabIdentity identity={identity} />
                    <SkipLink />
                    <FocusKeeper />
                    <ActionGuard identity={identity} />
                    <SidebarProvider
                        // As the person left it (ui/sidebar.tsx keeps it).
                        defaultOpen={
                            (await cookies()).get('sidebar_state')?.value !==
                            'false'
                        }
                    >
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
                                oraOff={
                                    lockOf(me, 'ai-assistant') !== null ||
                                    !!me.tenant?.plan?.ai_credits_exhausted ||
                                    !!me.support
                                }
                            />
                            <MemberProvider id={me.user.id}>
                                <ReauthProvider
                                    mfaEnabled={me.user.mfa_enabled}
                                >
                                    <ConfirmProvider>
                                        <div
                                            id="page"
                                            tabIndex={-1}
                                            className="w-full flex-1 p-4 outline-none md:p-6 xl:px-8"
                                        >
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
                                            {needsSetup && (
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
                                                dateFormat={
                                                    appearance.date_format
                                                }
                                                timeFormat={
                                                    appearance.time_format
                                                }
                                            >
                                                <OrderConsentProvider>
                                                    <UnsavedGuard>
                                                        {children}
                                                    </UnsavedGuard>
                                                </OrderConsentProvider>
                                                {offerPasskey ? (
                                                    <PasskeyOffer
                                                        userId={me.user.id}
                                                    />
                                                ) : (
                                                    !me.mfa_required &&
                                                    !me.support && (
                                                        <AppPrompt
                                                            userId={me.user.id}
                                                        />
                                                    )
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
                                                {!me.mfa_required &&
                                                    !me.support &&
                                                    me.permissions.includes(
                                                        'conversations.reply',
                                                    ) && <TeamQuestions />}
                                                {!me.mfa_required &&
                                                    !me.support && (
                                                        <ColleagueQuestions />
                                                    )}
                                                {!me.mfa_required &&
                                                    !me.support && (
                                                        <OraGreeting
                                                            userId={me.user.id}
                                                            name={me.user.name}
                                                        />
                                                    )}
                                                {!me.mfa_required && (
                                                    <Feedback />
                                                )}
                                                {!me.mfa_required &&
                                                    !me.support && (
                                                        <FeedbackEngine
                                                            userId={me.user.id}
                                                        />
                                                    )}
                                            </DisplayPreferences>
                                        </div>
                                    </ConfirmProvider>
                                </ReauthProvider>
                            </MemberProvider>
                        </SidebarInset>
                    </SidebarProvider>
                </ContextMenuProvider>
            </HelpCenterProvider>
        </RealtimeProvider>
    );
}
