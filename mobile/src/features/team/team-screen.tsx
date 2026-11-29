import * as Clipboard from 'expo-clipboard';
import { Check, Mail, ShieldCheck, UserPlus, X } from 'lucide-react-native';
import { useState } from 'react';
import { Alert, View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useCan, useMe } from '@/api/use-api';
import { useLayout } from '@/design/layout';
import { useTheme } from '@/design/theme';
import { formatWhen } from '@/features/notifications/center';
import { useI18n } from '@/i18n/i18n';
import type { MessageKey } from '@/i18n/translate';
import {
    Avatar,
    Badge,
    Banner,
    Button,
    Card,
    Chip,
    EmptyState,
    ErrorState,
    IconButton,
    ListRow,
    LoadingState,
    OfflineBanner,
    Screen,
    Section,
    SegmentedControl,
    Sheet,
    Text,
    TextField,
    useToast,
} from '@/ui';

import {
    EMAIL_RE,
    invitableRoles,
    permissionsByArea,
    useInvitations,
    useInvite,
    useMembers,
    useRevokeInvitation,
    useRoles,
    type Member,
    type RoleKey,
} from './api';

type Tab = 'members' | 'invitations' | 'roles';

/**
 * Team: members with their role, 2FA and last sign-in; pending
 * invitations and the roles' permissions for those who manage the team
 * (the API lists members, invitations and roles only for users.manage).
 */
export function TeamScreen() {
    const { t } = useI18n();
    const can = useCan();
    const manage = can('users.manage');
    const [tab, setTab] = useState<Tab>('members');
    const [inviting, setInviting] = useState(false);
    return (
        <Screen
            testID="team-screen"
            title={t('team.title')}
            actions={
                manage ? (
                    <IconButton
                        testID="team-invite"
                        icon={UserPlus}
                        tone="primary"
                        label={t('team.invite.button')}
                        onPress={() => setInviting(true)}
                    />
                ) : null
            }
        >
            <OfflineBanner />
            {manage ? (
                <View style={{ paddingHorizontal: 16, paddingTop: 8 }}>
                    <SegmentedControl<Tab>
                        label={t('team.title')}
                        value={tab}
                        onChange={setTab}
                        options={[
                            { value: 'members', label: t('team.tabs.members') },
                            {
                                value: 'invitations',
                                label: t('team.tabs.invitations'),
                            },
                            { value: 'roles', label: t('team.tabs.roles') },
                        ]}
                    />
                </View>
            ) : null}
            {!manage ? (
                <OwnCard />
            ) : tab === 'members' ? (
                <Members />
            ) : tab === 'invitations' ? (
                <Invitations onInvite={() => setInviting(true)} />
            ) : (
                <Roles />
            )}
            {manage ? (
                <InviteSheet
                    visible={inviting}
                    onClose={() => setInviting(false)}
                />
            ) : null}
        </Screen>
    );
}

function OwnCard() {
    const { t } = useI18n();
    const me = useMe();
    const { spacing } = useTheme();
    const user = me.data?.user;
    return (
        <View style={{ padding: spacing.lg, gap: spacing.lg }}>
            {user ? (
                <Card>
                    <View
                        style={{
                            flexDirection: 'row',
                            gap: spacing.md,
                            alignItems: 'center',
                        }}
                    >
                        <Avatar name={user.name} size={48} />
                        <View style={{ flex: 1 }}>
                            <Text variant="bodyStrong">{user.name}</Text>
                            <Text variant="caption" color="textMuted">
                                {user.email}
                            </Text>
                        </View>
                        <Badge tone="primary" label={user.role.name} />
                    </View>
                    <Text variant="caption" color="textMuted">
                        {t(`team.roleSummary.${user.role.key}`)}
                    </Text>
                </Card>
            ) : null}
            <Banner
                testID="team-hidden"
                title={t('team.tabs.members')}
                body={t('team.membersHidden')}
            />
        </View>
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

function Members() {
    const { t, intl } = useI18n();
    const me = useMe();
    const members = useMembers();
    const [now] = useState(() => Date.now());
    const [open, setOpen] = useState<Member | null>(null);
    if (members.isPending) return <LoadingState />;
    if (members.isError)
        return (
            <ErrorState
                body={errorMessage(t, members.error)}
                onRetry={() => void members.refetch()}
            />
        );
    if (members.data.length === 0)
        return <EmptyState title={t('team.empty')} />;
    return (
        <>
            <Section>
                {members.data.map((m) => (
                    <ListRow
                        key={m.id}
                        testID={`member-${m.id}`}
                        title={
                            m.id === me.data?.user.id
                                ? `${m.name} (${t('team.you')})`
                                : m.name
                        }
                        subtitle={memberSubtitle(m, t, intl)}
                        leading={<Presence member={m} now={now} />}
                        trailing={
                            <Badge
                                tone={
                                    m.status === 'active'
                                        ? 'primary'
                                        : 'neutral'
                                }
                                label={
                                    m.status === 'active'
                                        ? m.role.name
                                        : t('team.status.disabled')
                                }
                            />
                        }
                        onPress={() => setOpen(m)}
                    />
                ))}
            </Section>
            <Text
                variant="caption"
                color="textMuted"
                style={{ paddingHorizontal: 20, paddingTop: 8 }}
            >
                {t('team.activityHint')}
            </Text>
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
                    borderColor: colors.surface,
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
    const { spacing } = useTheme();
    const m = member;
    return (
        <Sheet visible={m !== null} onClose={onClose} title={m?.name}>
            {m ? (
                <View testID="member-sheet" style={{ gap: spacing.md }}>
                    <Row label={t('team.email')} value={m.email} />
                    <Row label={t('team.role')} value={m.role.name} />
                    <Text variant="caption" color="textMuted">
                        {t(`team.roleSummary.${m.role.key}`)}
                    </Text>
                    <Row
                        label={t('team.activity')}
                        value={
                            m.last_login_at
                                ? t('team.lastSignIn', {
                                      when: formatWhen(m.last_login_at, intl),
                                  })
                                : t('team.neverSignedIn')
                        }
                    />
                    <Row
                        label="2FA"
                        value={
                            m.mfa_enabled
                                ? t('team.twoFactorOn')
                                : t('team.twoFactorOff')
                        }
                    />
                    <Row label={t('team.timezone')} value={m.timezone} />
                    <Text variant="caption" color="textMuted">
                        {t('team.memberSince', {
                            date: new Intl.DateTimeFormat(intl, {
                                dateStyle: 'medium',
                            }).format(new Date(m.created_at)),
                        })}
                    </Text>
                </View>
            ) : null}
        </Sheet>
    );
}

function Row({ label, value }: { label: string; value: string }) {
    const { spacing } = useTheme();
    return (
        <View
            accessible
            style={{ flexDirection: 'row', gap: spacing.md, minHeight: 24 }}
        >
            <Text color="textMuted" style={{ width: 110 }}>
                {label}
            </Text>
            <Text style={{ flex: 1 }}>{value}</Text>
        </View>
    );
}

function Invitations({ onInvite }: { onInvite: () => void }) {
    const { t, intl } = useI18n();
    const toast = useToast();
    const list = useInvitations();
    const revoke = useRevokeInvitation();
    if (list.isPending) return <LoadingState />;
    if (list.isError)
        return (
            <ErrorState
                body={errorMessage(t, list.error)}
                onRetry={() => void list.refetch()}
            />
        );
    if (list.data.length === 0)
        return (
            <EmptyState
                icon={Mail}
                title={t('team.invitation.empty')}
                action={
                    <Button
                        label={t('team.invite.button')}
                        icon={UserPlus}
                        onPress={onInvite}
                    />
                }
            />
        );
    const ask = (id: string, email: string) =>
        Alert.alert(t('team.invitation.revokeConfirm', { email }), undefined, [
            { text: t('common.cancel'), style: 'cancel' },
            {
                text: t('team.invitation.revoke'),
                style: 'destructive',
                onPress: () =>
                    revoke.mutate(id, {
                        onSuccess: () =>
                            toast.show(t('team.invitation.revoked'), 'success'),
                        onError: (err) =>
                            toast.show(errorMessage(t, err), 'error'),
                    }),
            },
        ]);
    return (
        <Section>
            {list.data.map((i) => (
                <ListRow
                    key={i.id}
                    testID={`invitation-${i.id}`}
                    title={i.email}
                    subtitle={`${i.role.name} · ${
                        i.status === 'expired'
                            ? t('team.invitation.expired')
                            : t('team.invitation.expires', {
                                  when: formatWhen(i.expires_at, intl),
                              })
                    }`}
                    trailing={
                        <IconButton
                            testID={`revoke-${i.id}`}
                            icon={X}
                            tone="danger"
                            label={`${t('team.invitation.revoke')}: ${i.email}`}
                            onPress={() => ask(i.id, i.email)}
                        />
                    }
                />
            ))}
        </Section>
    );
}

function Roles() {
    const { t } = useI18n();
    const roles = useRoles();
    const { split } = useLayout();
    const { spacing, colors } = useTheme();
    const [open, setOpen] = useState<RoleKey | null>(null);
    if (roles.isPending) return <LoadingState />;
    if (roles.isError)
        return (
            <ErrorState
                body={errorMessage(t, roles.error)}
                onRetry={() => void roles.refetch()}
            />
        );
    const total = roles.data.permissions.length;
    return (
        <View
            style={{
                padding: spacing.lg,
                gap: spacing.md,
                flexDirection: split ? 'row' : 'column',
                flexWrap: 'wrap',
            }}
        >
            {[...roles.data.roles]
                .sort((a, b) => a.rank - b.rank)
                .map((r) => {
                    const expanded = open === r.key;
                    return (
                        <Card
                            key={r.key}
                            testID={`role-${r.key}`}
                            style={
                                split
                                    ? { flexBasis: '48%', flexGrow: 1 }
                                    : undefined
                            }
                        >
                            <View
                                style={{
                                    flexDirection: 'row',
                                    alignItems: 'center',
                                    gap: spacing.sm,
                                }}
                            >
                                <ShieldCheck color={colors.primary} size={20} />
                                <Text variant="heading" style={{ flex: 1 }}>
                                    {r.name}
                                </Text>
                                <Badge
                                    label={t('team.permissionCount', {
                                        count: r.permissions.length,
                                        total,
                                    })}
                                />
                            </View>
                            <Text variant="caption" color="textMuted">
                                {t(`team.roleSummary.${r.key}` as MessageKey)}
                            </Text>
                            <Button
                                variant="ghost"
                                label={t(
                                    expanded ? 'common.close' : 'common.open',
                                )}
                                onPress={() => setOpen(expanded ? null : r.key)}
                            />
                            {expanded
                                ? permissionsByArea(
                                      roles.data.permissions,
                                      r.permissions,
                                  ).map((g) => (
                                      <View key={g.area} style={{ gap: 4 }}>
                                          <Text
                                              variant="overline"
                                              color="textMuted"
                                          >
                                              {g.area}
                                          </Text>
                                          {g.items.map((p) => (
                                              <View
                                                  key={p.key}
                                                  accessible
                                                  accessibilityLabel={`${p.description}: ${p.on ? t('common.yes') : t('common.no')}`}
                                                  style={{
                                                      flexDirection: 'row',
                                                      gap: spacing.sm,
                                                      alignItems: 'center',
                                                  }}
                                              >
                                                  {p.on ? (
                                                      <Check
                                                          color={colors.success}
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
                                                      variant="caption"
                                                      color={
                                                          p.on
                                                              ? 'text'
                                                              : 'textMuted'
                                                      }
                                                      style={{ flex: 1 }}
                                                  >
                                                      {p.description || p.key}
                                                  </Text>
                                              </View>
                                          ))}
                                      </View>
                                  ))
                                : null}
                        </Card>
                    );
                })}
        </View>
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
    const toast = useToast();
    const me = useMe();
    const invite = useInvite();
    const { spacing } = useTheme();
    const [email, setEmail] = useState('');
    const [role, setRole] = useState<RoleKey>('agent');
    const [touched, setTouched] = useState(false);
    const roles = invitableRoles(me.data?.user.role.key);
    const valid = EMAIL_RE.test(email.trim());
    const done = invite.data;
    const close = () => {
        onClose();
        setEmail('');
        setTouched(false);
        invite.reset();
    };
    return (
        <Sheet visible={visible} onClose={close} title={t('team.invite.title')}>
            {done ? (
                <View testID="invite-done" style={{ gap: spacing.md }}>
                    <Text>
                        {done.email_sent
                            ? t('team.invite.emailed', {
                                  email: done.invitation.email,
                              })
                            : t('team.invite.noEmail', {
                                  email: done.invitation.email,
                              })}
                    </Text>
                    <Text variant="caption" selectable>
                        {done.accept_url}
                    </Text>
                    <Button
                        variant="secondary"
                        label={t('team.invite.copyLink')}
                        onPress={() =>
                            void Clipboard.setStringAsync(done.accept_url).then(
                                () => toast.show(t('team.invite.linkCopied')),
                            )
                        }
                    />
                    <Button label={t('common.done')} onPress={close} />
                </View>
            ) : (
                <View style={{ gap: spacing.md }}>
                    <Text color="textMuted">{t('team.invite.body')}</Text>
                    <TextField
                        testID="invite-email"
                        label={t('team.invite.email')}
                        value={email}
                        onChangeText={setEmail}
                        onBlur={() => setTouched(true)}
                        autoCapitalize="none"
                        autoComplete="email"
                        keyboardType="email-address"
                        error={
                            touched && !valid
                                ? t('team.invite.emailInvalid')
                                : undefined
                        }
                    />
                    <Text variant="label">{t('team.invite.role')}</Text>
                    <View
                        role="radiogroup"
                        style={{
                            flexDirection: 'row',
                            flexWrap: 'wrap',
                            gap: spacing.sm,
                        }}
                    >
                        {roles.map((r) => (
                            <Chip
                                key={r}
                                testID={`invite-role-${r}`}
                                label={t(`team.roles.${r}` as MessageKey)}
                                selected={role === r}
                                onPress={() => setRole(r)}
                            />
                        ))}
                    </View>
                    <Text variant="caption" color="textMuted">
                        {t(`team.roleSummary.${role}`)}
                    </Text>
                    <Button
                        testID="invite-send"
                        label={t('team.invite.send')}
                        loading={invite.isPending}
                        disabled={!valid}
                        onPress={() =>
                            invite.mutate(
                                { email: email.trim(), role },
                                {
                                    onError: (err) =>
                                        toast.show(
                                            errorMessage(t, err),
                                            'error',
                                        ),
                                },
                            )
                        }
                    />
                </View>
            )}
        </Sheet>
    );
}
