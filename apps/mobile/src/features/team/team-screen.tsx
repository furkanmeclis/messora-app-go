import { beforeUppercase } from '@/i18n/text';
import * as Clipboard from 'expo-clipboard';
import { Stack } from 'expo-router';
import {
    Check,
    ChevronDown,
    ChevronUp,
    Clock,
    Copy,
    Globe,
    KeyRound,
    Link,
    Mail,
    MailCheck,
    ShieldCheck,
    UserPlus,
    Users,
    X,
} from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useCan, useMe } from '@/api/use-api';
import { useLayout } from '@/design/layout';
import { useTheme } from '@/design/theme';
import { formatWhen } from '@/features/notifications/center';
import { useI18n } from '@/i18n/i18n';
import type { MessageKey } from '@/i18n/translate';
import { OfflineBanner } from '@/ui/error-boundary';
import {
    Avatar,
    Cell,
    ContextMenu,
    GroupBox,
    HeaderButton,
    MAX_FONT_SCALE,
    NativeList,
    NativeSheet,
    ScrollBody,
    Segmented,
    SheetInfo,
    SheetRow,
    SheetSection,
    StateView,
    SwipeCell,
    systemType,
    TextField,
    useFormErrors,
    useToast,
    hasLargeTitle,
} from '@/ui/kit';

import {
    EMAIL_RE,
    invitableRoles,
    permissionsByArea,
    useInvitations,
    useInvite,
    useMembers,
    useRevokeInvitation,
    useRoles,
    type Invitation,
    type Member,
    type RoleKey,
} from './api';

type Tab = 'members' | 'invitations' | 'roles';

/** A small rounded label (a role, a status). */
function Pill({ label, muted }: { label: string; muted?: boolean }) {
    const { colors } = useTheme();
    return (
        <View
            style={{
                paddingHorizontal: 8,
                paddingVertical: 2,
                borderRadius: 10,
                backgroundColor: muted
                    ? colors.surfaceSunken
                    : colors.primarySoft,
            }}
        >
            <Text
                maxFontSizeMultiplier={1.3}
                style={[
                    systemType.caption,
                    {
                        color: muted ? colors.textMuted : colors.onPrimarySoft,
                        fontWeight: '600',
                    },
                ]}
            >
                {label}
            </Text>
        </View>
    );
}

function Note({ children }: { children: ReactNode }) {
    const { colors, spacing } = useTheme();
    return (
        <Text
            maxFontSizeMultiplier={MAX_FONT_SCALE}
            style={[
                systemType.footnote,
                { color: colors.textMuted, paddingHorizontal: spacing.lg },
            ]}
        >
            {children}
        </Text>
    );
}

/**
 * Team: members with their role, 2FA and last sign-in; pending
 * invitations and the roles' permissions for those who manage the team
 * (the API lists members, invitations and roles only for users.manage).
 */
export function TeamScreen() {
    const { t } = useI18n();
    const can = useCan();
    const { spacing } = useTheme();
    const manage = can('users.manage');
    const [tab, setTab] = useState<Tab>('members');
    const [inviting, setInviting] = useState(false);
    const tabs = (
        <View style={{ gap: spacing.sm, paddingTop: spacing.xs }}>
            <OfflineBanner />
            {manage ? (
                <Segmented<Tab>
                    testID="team-tabs"
                    label={t('team.title')}
                    value={tab}
                    onChange={setTab}
                    style={{ marginHorizontal: spacing.lg }}
                    options={[
                        { value: 'members', label: t('team.tabs.members') },
                        {
                            value: 'invitations',
                            label: t('team.tabs.invitations'),
                        },
                        { value: 'roles', label: t('team.tabs.roles') },
                    ]}
                />
            ) : null}
        </View>
    );
    return (
        <View testID="team-screen" style={{ flex: 1 }}>
            <Stack.Screen
                options={{
                    title: t('team.title'),
                    headerLargeTitle: hasLargeTitle(t('team.title')),
                    headerRight: manage
                        ? () => (
                              <HeaderButton
                                  testID="team-invite"
                                  icon={UserPlus}
                                  label={t('team.invite.button')}
                                  onPress={() => setInviting(true)}
                              />
                          )
                        : undefined,
                }}
            />
            {!manage ? (
                <OwnCard header={tabs} />
            ) : tab === 'members' ? (
                <Members header={tabs} />
            ) : tab === 'invitations' ? (
                <Invitations header={tabs} onInvite={() => setInviting(true)} />
            ) : (
                <Roles header={tabs} />
            )}
            {manage ? (
                <InviteSheet
                    visible={inviting}
                    onClose={() => setInviting(false)}
                />
            ) : null}
        </View>
    );
}

function OwnCard({ header }: { header: ReactNode }) {
    const { t } = useI18n();
    const me = useMe();
    const { colors, spacing } = useTheme();
    const user = me.data?.user;
    return (
        <ScrollBody padded={false}>
            {header}
            <View style={{ padding: spacing.lg, gap: spacing.lg }}>
                {user ? (
                    <GroupBox title={t('team.yourRole')}>
                        <View
                            style={{
                                flexDirection: 'row',
                                gap: spacing.md,
                                alignItems: 'center',
                            }}
                        >
                            <Avatar name={user.name} size={48} />
                            <View style={{ flex: 1 }}>
                                <Text
                                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                                    style={[
                                        systemType.bodyStrong,
                                        { color: colors.text },
                                    ]}
                                >
                                    {user.name}
                                </Text>
                                <Text
                                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                                    style={[
                                        systemType.footnote,
                                        { color: colors.textMuted },
                                    ]}
                                >
                                    {user.email}
                                </Text>
                            </View>
                            <Pill label={t(`team.roles.${user.role.key}`)} />
                        </View>
                        <Text
                            maxFontSizeMultiplier={MAX_FONT_SCALE}
                            style={[
                                systemType.footnote,
                                {
                                    color: colors.textMuted,
                                    marginTop: spacing.sm,
                                },
                            ]}
                        >
                            {t(`team.roleSummary.${user.role.key}`)}
                        </Text>
                    </GroupBox>
                ) : null}
                <GroupBox testID="team-hidden" title={t('team.tabs.members')}>
                    <Text
                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                        style={[systemType.subhead, { color: colors.text }]}
                    >
                        {t('team.membersHidden')}
                    </Text>
                </GroupBox>
            </View>
        </ScrollBody>
    );
}

function memberSubtitle(
    m: Member,
    t: ReturnType<typeof useI18n>['t'],
    intl: string,
): string {
    return [
        m.email,
        m.last_login_at
            ? t('team.lastSignIn', { when: formatWhen(m.last_login_at, intl) })
            : t('team.neverSignedIn'),
    ].join(' · ');
}

function Members({ header }: { header: ReactNode }) {
    const { t, intl } = useI18n();
    const { spacing } = useTheme();
    const me = useMe();
    const members = useMembers();
    const [now] = useState(() => Date.now());
    const [open, setOpen] = useState<Member | null>(null);
    return (
        <>
            <NativeList
                testID="team-members"
                query={members}
                data={members.data ?? []}
                keyExtractor={(m) => m.id}
                separatorInset={16 + 40 + 12}
                header={
                    <View
                        style={{ paddingBottom: spacing.sm, gap: spacing.sm }}
                    >
                        {header}
                        <Note>{t('team.activityHint')}</Note>
                    </View>
                }
                empty={{ icon: Users, title: t('team.empty') }}
                renderItem={({ item: m }) => {
                    const name =
                        m.id === me.data?.user.id
                            ? `${m.name} (${t('team.you')})`
                            : m.name;
                    const role =
                        m.status === 'active'
                            ? t(`team.roles.${m.role.key}`)
                            : t('team.status.disabled');
                    return (
                        <Cell
                            testID={`member-${m.id}`}
                            title={name}
                            subtitle={memberSubtitle(m, t, intl)}
                            leading={<Presence member={m} now={now} />}
                            accessories={
                                <Pill
                                    label={role}
                                    muted={m.status !== 'active'}
                                />
                            }
                            onPress={() => setOpen(m)}
                            accessibilityLabel={`${name}, ${role}, ${memberSubtitle(m, t, intl)}`}
                        />
                    );
                }}
            />
            <MemberSheet member={open} onClose={() => setOpen(null)} />
        </>
    );
}

/**
 * An avatar with an activity dot: green when the member signed in within
 * the last day. The API has no live presence; last sign-in is the signal.
 */
function Presence({ member, now }: { member: Member; now: number }) {
    const { colors } = useTheme();
    const recent =
        member.status === 'active' &&
        member.last_login_at != null &&
        now - new Date(member.last_login_at).getTime() < 86_400_000;
    return (
        <View>
            <Avatar name={member.name} size={40} />
            <View
                style={{
                    position: 'absolute',
                    right: -1,
                    bottom: -1,
                    width: 12,
                    height: 12,
                    borderRadius: 6,
                    borderWidth: 2,
                    borderColor: colors.background,
                    backgroundColor: recent
                        ? colors.success
                        : colors.borderStrong,
                }}
            />
        </View>
    );
}

function MemberSheet({
    member,
    onClose,
}: {
    member: Member | null;
    onClose: () => void;
}) {
    const { t, intl } = useI18n();
    const m = member;
    return (
        <NativeSheet
            testID="member-sheet"
            visible={m !== null}
            onClose={onClose}
            title={m?.name}
            subtitle={
                m
                    ? t('team.memberSince', {
                          date: new Intl.DateTimeFormat(intl, {
                              dateStyle: 'medium',
                          }).format(new Date(m.created_at)),
                      })
                    : undefined
            }
        >
            {m ? (
                <>
                    <SheetSection footer={t(`team.roleSummary.${m.role.key}`)}>
                        <SheetInfo
                            icon={Mail}
                            label={t('team.email')}
                            value={m.email}
                        />
                        <SheetInfo
                            icon={ShieldCheck}
                            label={t('team.role')}
                            value={t(`team.roles.${m.role.key}`)}
                        />
                    </SheetSection>
                    <SheetSection>
                        <SheetInfo
                            icon={Clock}
                            label={t('team.activity')}
                            value={
                                m.last_login_at
                                    ? t('team.lastSignIn', {
                                          when: formatWhen(
                                              m.last_login_at,
                                              intl,
                                          ),
                                      })
                                    : t('team.neverSignedIn')
                            }
                        />
                        <SheetInfo
                            icon={KeyRound}
                            label={t('team.twoFactor')}
                            value={
                                m.mfa_enabled
                                    ? t('team.twoFactorOn')
                                    : t('team.twoFactorOff')
                            }
                        />
                        <SheetInfo
                            icon={Globe}
                            label={t('team.timezone')}
                            value={m.timezone}
                        />
                    </SheetSection>
                </>
            ) : null}
        </NativeSheet>
    );
}

function Invitations({
    header,
    onInvite,
}: {
    header: ReactNode;
    onInvite: () => void;
}) {
    const { t, intl } = useI18n();
    const toast = useToast();
    const { colors, spacing } = useTheme();
    const list = useInvitations();
    const revoke = useRevokeInvitation();
    const ask = (i: Invitation) =>
        Alert.alert(
            t('team.invitation.revokeConfirm', { email: i.email }),
            undefined,
            [
                { text: t('common.cancel'), style: 'cancel' },
                {
                    text: t('team.invitation.revoke'),
                    style: 'destructive',
                    onPress: () =>
                        revoke.mutate(i.id, {
                            onSuccess: () =>
                                toast.show(
                                    t('team.invitation.revoked'),
                                    'success',
                                ),
                            onError: (err) =>
                                toast.show(errorMessage(t, err), 'error'),
                        }),
                },
            ],
        );
    return (
        <NativeList
            testID="team-invitations"
            query={list}
            data={list.data ?? []}
            keyExtractor={(i) => i.id}
            header={<View style={{ paddingBottom: spacing.sm }}>{header}</View>}
            empty={{
                icon: Mail,
                title: t('team.invitation.empty'),
                action: { label: t('team.invite.button'), onPress: onInvite },
            }}
            renderItem={({ item: i }) => {
                const subtitle = `${t(`team.roles.${i.role.key}`)} · ${
                    i.status === 'expired'
                        ? t('team.invitation.expired')
                        : t('team.invitation.expires', {
                              when: formatWhen(i.expires_at, intl),
                          })
                }`;
                const label = t('team.invitation.revoke');
                return (
                    <SwipeCell
                        trailing={[
                            {
                                key: 'revoke',
                                label,
                                icon: X,
                                color: colors.danger,
                                onPress: () => ask(i),
                            },
                        ]}
                    >
                        <ContextMenu
                            title={i.email}
                            items={[
                                {
                                    id: 'revoke',
                                    title: label,
                                    icon: 'xmark.circle',
                                    destructive: true,
                                },
                            ]}
                            onSelect={() => ask(i)}
                        >
                            {({ onLongPress }) => (
                                <Cell
                                    testID={`invitation-${i.id}`}
                                    leading={
                                        <Mail
                                            color={colors.primary}
                                            size={22}
                                        />
                                    }
                                    title={i.email}
                                    subtitle={subtitle}
                                    onLongPress={onLongPress}
                                    accessibilityLabel={`${i.email}, ${subtitle}`}
                                    accessibilityActions={[
                                        {
                                            name: 'revoke',
                                            label: `${label}: ${i.email}`,
                                        },
                                    ]}
                                    onAccessibilityAction={() => ask(i)}
                                />
                            )}
                        </ContextMenu>
                    </SwipeCell>
                );
            }}
        />
    );
}

function Roles({ header }: { header: ReactNode }) {
    const { locale, t } = useI18n();
    /** A message of a key the API sends, else the API's own text. */
    const label = (key: string, fallback: string) => {
        const s = t(key as MessageKey);
        return s === key ? fallback : s;
    };
    const roles = useRoles();
    const { split } = useLayout();
    const { spacing, colors } = useTheme();
    const [open, setOpen] = useState<RoleKey | null>(null);
    let body: ReactNode;
    if (roles.isPending) body = <StateView kind="loading" />;
    else if (roles.isError)
        body = (
            <StateView
                kind="error"
                body={errorMessage(t, roles.error)}
                onRetry={() => void roles.refetch()}
            />
        );
    else {
        const total = roles.data.permissions.length;
        body = (
            <View
                style={{
                    padding: spacing.lg,
                    gap: spacing.lg,
                    flexDirection: split ? 'row' : 'column',
                    flexWrap: 'wrap',
                }}
            >
                {[...roles.data.roles]
                    .sort((a, b) => a.rank - b.rank)
                    .map((r) => {
                        const expanded = open === r.key;
                        const Chevron = expanded ? ChevronUp : ChevronDown;
                        return (
                            <GroupBox
                                key={r.key}
                                testID={`role-${r.key}`}
                                padded={false}
                                style={
                                    split
                                        ? { flexBasis: '48%', flexGrow: 1 }
                                        : undefined
                                }
                            >
                                <Pressable
                                    testID={`role-toggle-${r.key}`}
                                    role="button"
                                    accessibilityLabel={r.name}
                                    accessibilityState={{ expanded }}
                                    onPress={() =>
                                        setOpen(expanded ? null : r.key)
                                    }
                                    style={{
                                        padding: spacing.lg,
                                        gap: spacing.xs,
                                    }}
                                >
                                    <View
                                        style={{
                                            flexDirection: 'row',
                                            alignItems: 'center',
                                            gap: spacing.sm,
                                        }}
                                    >
                                        <ShieldCheck
                                            color={colors.primary}
                                            size={20}
                                        />
                                        <Text
                                            maxFontSizeMultiplier={
                                                MAX_FONT_SCALE
                                            }
                                            style={[
                                                systemType.headline,
                                                { color: colors.text, flex: 1 },
                                            ]}
                                        >
                                            {r.name}
                                        </Text>
                                        <Pill
                                            muted
                                            label={t('team.permissionCount', {
                                                count: r.permissions.length,
                                                total,
                                            })}
                                        />
                                        <Chevron
                                            color={colors.textMuted}
                                            size={18}
                                        />
                                    </View>
                                    <Text
                                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                                        style={[
                                            systemType.footnote,
                                            { color: colors.textMuted },
                                        ]}
                                    >
                                        {t(
                                            `team.roleSummary.${r.key}` as MessageKey,
                                        )}
                                    </Text>
                                </Pressable>
                                {expanded ? (
                                    <View
                                        style={{
                                            paddingHorizontal: spacing.lg,
                                            paddingBottom: spacing.lg,
                                            gap: spacing.md,
                                        }}
                                    >
                                        {permissionsByArea(
                                            roles.data.permissions,
                                            r.permissions,
                                        ).map((g) => (
                                            <View
                                                key={g.area}
                                                style={{ gap: 4 }}
                                            >
                                                <Text
                                                    maxFontSizeMultiplier={
                                                        MAX_FONT_SCALE
                                                    }
                                                    style={[
                                                        systemType.caption,
                                                        {
                                                            color: colors.textMuted,
                                                            textTransform:
                                                                'uppercase',
                                                        },
                                                    ]}
                                                >
                                                    {beforeUppercase(
                                                        label(
                                                            `team.areas.${g.area}`,
                                                            g.area,
                                                        ),
                                                        locale,
                                                    )}
                                                </Text>
                                                {g.items.map((p) => (
                                                    <View
                                                        key={p.key}
                                                        accessible
                                                        accessibilityLabel={`${label(`team.permissions.${p.key.replace('.', '_')}`, p.description)}: ${p.on ? t('common.yes') : t('common.no')}`}
                                                        style={{
                                                            flexDirection:
                                                                'row',
                                                            gap: spacing.sm,
                                                            alignItems:
                                                                'center',
                                                        }}
                                                    >
                                                        {p.on ? (
                                                            <Check
                                                                color={
                                                                    colors.success
                                                                }
                                                                size={16}
                                                            />
                                                        ) : (
                                                            <X
                                                                color={
                                                                    colors.textMuted
                                                                }
                                                                size={16}
                                                            />
                                                        )}
                                                        <Text
                                                            maxFontSizeMultiplier={
                                                                MAX_FONT_SCALE
                                                            }
                                                            style={[
                                                                systemType.footnote,
                                                                {
                                                                    flex: 1,
                                                                    color: p.on
                                                                        ? colors.text
                                                                        : colors.textMuted,
                                                                },
                                                            ]}
                                                        >
                                                            {label(
                                                                `team.permissions.${p.key.replace('.', '_')}`,
                                                                p.description,
                                                            ) || p.key}
                                                        </Text>
                                                    </View>
                                                ))}
                                            </View>
                                        ))}
                                    </View>
                                ) : null}
                            </GroupBox>
                        );
                    })}
            </View>
        );
    }
    return (
        <ScrollBody
            padded={false}
            onRefresh={() => void roles.refetch()}
            refreshing={roles.isRefetching}
        >
            {header}
            {body}
        </ScrollBody>
    );
}

function InviteSheet({
    visible,
    onClose,
}: {
    visible: boolean;
    onClose: () => void;
}) {
    const { t } = useI18n();
    const me = useMe();
    const invite = useInvite();
    const errors = useFormErrors<'email'>();
    const [email, setEmail] = useState('');
    const [role, setRole] = useState<RoleKey>('agent');
    const [copied, setCopied] = useState(false);
    const roles = invitableRoles(me.data?.user.role.key);
    const invalid = !EMAIL_RE.test(email.trim());
    const done = invite.data;
    const close = () => {
        onClose();
        setEmail('');
        setCopied(false);
        errors.clear();
        invite.reset();
    };
    const send = () => {
        if (!errors.check({ email: invalid && t('team.invite.emailInvalid') }))
            return;
        invite.mutate({ email: email.trim(), role });
    };
    if (done)
        return (
            <NativeSheet
                visible={visible}
                onClose={close}
                title={t('team.invite.title')}
                size="full"
                icon={MailCheck}
                subtitle={t(
                    done.email_sent
                        ? 'team.invite.emailed'
                        : 'team.invite.noEmail',
                    { email: done.invitation.email },
                )}
                action={{
                    testID: 'invite-close',
                    label: t('common.done'),
                    onPress: close,
                }}
                testID="invite-done"
            >
                <SheetSection>
                    <SheetInfo
                        icon={Link}
                        label={t('team.invite.link')}
                        value={done.accept_url}
                        mono
                    />
                    <SheetRow
                        testID="invite-copy"
                        icon={copied ? Check : Copy}
                        title={t(
                            copied
                                ? 'team.invite.linkCopied'
                                : 'team.invite.copyLink',
                        )}
                        onPress={() =>
                            void Clipboard.setStringAsync(done.accept_url).then(
                                () => setCopied(true),
                            )
                        }
                    />
                </SheetSection>
            </NativeSheet>
        );
    return (
        <NativeSheet
            visible={visible}
            onClose={close}
            title={t('team.invite.title')}
            size="full"
            subtitle={t('team.invite.body')}
            error={invite.isError ? errorMessage(t, invite.error) : null}
            action={{
                testID: 'invite-send',
                label: t('common.send'),
                loading: invite.isPending,
                onPress: send,
            }}
        >
            <TextField
                testID="invite-email"
                label={t('team.invite.email')}
                icon={Mail}
                value={email}
                onChangeText={setEmail}
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="email"
                keyboardType="email-address"
                {...errors.field('email')}
            />
            <SheetSection title={t('team.invite.role')}>
                {roles.map((r) => (
                    <SheetRow
                        key={r}
                        testID={`invite-role-${r}`}
                        title={t(`team.roles.${r}` as MessageKey)}
                        subtitle={t(`team.roleSummary.${r}`)}
                        checked={role === r}
                        onPress={() => setRole(r)}
                    />
                ))}
            </SheetSection>
        </NativeSheet>
    );
}
