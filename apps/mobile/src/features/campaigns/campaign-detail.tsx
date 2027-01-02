import { Stack, useRouter } from 'expo-router';
import {
    BarChart3,
    CalendarClock,
    CalendarPlus,
    ChevronDown,
    CirclePause,
    CirclePlay,
    Ellipsis,
    Hash,
    KeyRound,
    LayoutTemplate,
    Megaphone,
    Play,
    Radio,
    Trash2,
    TriangleAlert,
    UsersRound,
    XCircle,
    type LucideIcon,
} from 'lucide-react-native';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useApi, useCan } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import { useCampaignAnalytics } from '@/features/analytics/api';
import { libraryAssetUrl, useAuthHeaders } from '@/features/inbox/media';
import { useTemplateList } from '@/features/templates/api';
import { languageName } from '@/features/templates/languages';
import {
    shapeOf,
    valuesFromParams,
    type SampleContact,
} from '@/features/templates/params';
import { TemplatePreviewBubble } from '@/features/templates/preview';
import { messageView } from '@/features/templates/slots';
import { contactAddress, contactLabel } from '@/features/contacts/label';
import { useI18n } from '@/i18n/i18n';
import { useRealtimeState } from '@/realtime/realtime';
import { useTimeZone } from '@/ui/date';
import {
    ActionMenu,
    ErrorNotice,
    GroupBox,
    MAX_FONT_SCALE,
    ScrollBody,
    SheetButton,
    SheetInfo,
    SheetRow,
    SheetSection,
    StateView,
    systemType,
} from '@/ui/kit';

import {
    useAudienceSample,
    useCampaign,
    useCampaignRecipient,
    useCampaignsLive,
    useFailedRecipients,
    usePhoneNumbers,
} from './api';
import { useAudienceName } from './audience-name';
import { ButtonResults } from './buttons';
import { useCampaignControls } from './controls';
import { ProtectionNotice, SendingHealth } from './health';
import { failureReason, unreachedHint, unreachedLabel } from './failures';
import {
    count,
    formatEta,
    isActive,
    pausedReason,
    percent,
    progressOf,
    resendText,
    STATUS_ICON,
    statusText,
    resultsOf,
    statusTone,
    type Campaign,
    type CampaignAction,
} from './model';
import { changeText } from './category';
import { Notice, StatusPill } from './pills';
import { ResendPlanBlock } from './resend-plan-parts';
import { suggestedStart } from './schedule';
import { CampaignLabelsSheet, LabelsRow } from './labels';
import { useCampaignLabels } from './labels-api';
import { AmountRow, ProgressBar, ResultRows } from './results';

export function NoCampaignSelected() {
    const { t } = useI18n();
    return (
        <StateView
            kind="empty"
            icon={Megaphone}
            title={t('campaigns.selectOne')}
        />
    );
}

/**
 * A campaign: where it stands with what can be done now, its results with
 * their shares, the message as a recipient got it, who was not reached and
 * why, and its details. On phones (`header`) its name and the menu are in
 * the native header; beside the list the name stands above the status.
 */
export function CampaignDetail({
    id,
    onDeleted,
    header,
}: {
    id: string;
    onDeleted?: () => void;
    header?: boolean;
}) {
    const { t } = useI18n();
    const q = useCampaign(id);
    useCampaignsLive(id);
    const c = q.data;
    if (!c) {
        if (q.isError)
            return (
                <StateView
                    kind="error"
                    body={errorMessage(t, q.error)}
                    onRetry={() => void q.refetch()}
                />
            );
        return <StateView kind="loading" />;
    }
    return <Loaded campaign={c} onDeleted={onDeleted} header={header} />;
}

function Loaded({
    campaign: c,
    onDeleted,
    header,
}: {
    campaign: Campaign;
    onDeleted?: () => void;
    header?: boolean;
}) {
    const { t } = useI18n();
    const { colors } = useTheme();
    const router = useRouter();
    const controls = useCampaignControls(c, onDeleted);
    const results = resultsOf([c]);
    const started = c.status !== 'draft' && c.status !== 'scheduled';
    return (
        <>
            {header ? (
                <Stack.Screen
                    options={{
                        title: c.name,
                        headerRight: controls.menu.length
                            ? () => (
                                  <ActionMenu
                                      testID="campaign-menu"
                                      label={t('campaigns.more')}
                                      title={c.name}
                                      items={controls.menu}
                                      onSelect={controls.select}
                                  >
                                      <Ellipsis
                                          color={colors.primary}
                                          size={22}
                                      />
                                  </ActionMenu>
                              )
                            : undefined,
                    }}
                />
            ) : null}
            {controls.sheet}
            <View testID="campaign-detail" style={{ flex: 1 }}>
                <ScrollBody grouped>
                    <StatusCard
                        campaign={c}
                        controls={controls}
                        showName={!header}
                    />
                    <Labels campaign={c} />
                    {started && results.sent + results.failed > 0 ? (
                        <>
                            <GroupBox
                                testID="campaign-results"
                                title={t('campaigns.results')}
                            >
                                <ResultRows results={results} />
                            </GroupBox>
                            <SheetSection>
                                <SheetRow
                                    testID="campaign-analytics"
                                    icon={BarChart3}
                                    title={t('campaigns.showAnalytics')}
                                    subtitle={t('campaigns.analyticsHint')}
                                    chevron
                                    onPress={() =>
                                        router.push(
                                            `/analytics?campaign=${c.id}` as never,
                                        )
                                    }
                                />
                            </SheetSection>
                        </>
                    ) : null}
                    {started ? <ButtonResults campaign={c} /> : null}
                    {started ? <SendingHealth campaign={c} /> : null}
                    {started ? <NotReached campaign={c} /> : null}
                    <Message campaign={c} started={started} />
                    <Facts campaign={c} />
                    {controls.actions.includes('delete') ? (
                        <SheetSection>
                            <SheetRow
                                testID="campaign-delete"
                                icon={Trash2}
                                destructive
                                title={t('campaigns.deleteCampaign')}
                                disabled={controls.busy}
                                onPress={() => controls.ask('delete')}
                            />
                        </SheetSection>
                    ) : null}
                </ScrollBody>
            </View>
        </>
    );
}

/** Its labels, and the sheet that changes them, whatever its status. */
function Labels({ campaign: c }: { campaign: Campaign }) {
    const { t } = useI18n();
    const can = useCan();
    const { supported } = useCampaignLabels();
    const [open, setOpen] = useState(false);
    const edit = supported && can('campaigns.create');
    if (!edit && !c.labels?.length) return null;
    return (
        <>
            <SheetSection title={t('compare.x.labels')}>
                <LabelsRow
                    labels={c.labels}
                    onPress={edit ? () => setOpen(true) : undefined}
                />
            </SheetSection>
            {open ? (
                <CampaignLabelsSheet
                    campaign={c}
                    onClose={() => setOpen(false)}
                />
            ) : null}
        </>
    );
}

const ACTION_ICON: Record<Exclude<CampaignAction, 'delete'>, LucideIcon> = {
    start: Play,
    pause: CirclePause,
    resume: CirclePlay,
    cancel: XCircle,
};

/** Where it stands, in words and as a bar, and what can be done now. */
function StatusCard({
    campaign: c,
    controls,
    showName,
}: {
    campaign: Campaign;
    controls: ReturnType<typeof useCampaignControls>;
    showName: boolean;
}) {
    const { t, intl } = useI18n();
    const { colors, spacing } = useTheme();
    const tz = useTimeZone();
    const rt = useRealtimeState();
    const p = progressOf(c);
    const eta = formatEta(c.eta_seconds, {
        h: t('campaigns.units.h'),
        min: t('campaigns.units.min'),
        s: t('campaigns.units.s'),
    });
    const over = ['completed', 'cancelled', 'failed'].includes(c.status);
    const lines: string[] = [];
    if (c.status === 'draft') lines.push(t('campaigns.draftHint'));
    const suggested = suggestedStart(c);
    if (suggested)
        lines.push(
            t(
                suggested.passed
                    ? 'campaigns.suggested.passed'
                    : 'campaigns.suggested.at',
                { date: tz.format(suggested.at) },
            ),
        );
    if (c.status === 'scheduled' && c.scheduled_at)
        lines.push(
            t('campaigns.scheduledFor', {
                when: `${tz.format(c.scheduled_at)} · ${tz.label(c.scheduled_at)}`,
            }),
        );
    if (c.status === 'paused' || c.status === 'paused_limit') {
        // Campaign protection says why in a notice of its own.
        if (c.paused_reason && c.paused_reason !== 'spam_protection')
            lines.push(pausedReason(t, c.paused_reason));
        if (c.category_change)
            lines.push(changeText(t, c.category_change, intl));
        if (c.resume_at)
            lines.push(
                t('campaigns.resumesAt', { when: tz.format(c.resume_at) }),
            );
    }
    if (c.end_reason === 'ended_while_disconnected')
        lines.push(t('campaigns.endedDisconnected'));
    if (c.end_reason === 'offer_ended') lines.push(t('campaigns.endedOffer'));
    if (c.end_reason === 'last_date_passed')
        lines.push(t('campaigns.endedLastDate'));
    if (over && c.finished_at)
        lines.push(t('campaigns.endedOn', { when: tz.format(c.finished_at) }));
    // With only later tries left there is no rate and no time left to tell.
    if (isActive(c.status) && !p.resendsOnly) {
        if (eta) lines.push(t('campaigns.eta', { time: eta }));
        if (c.send_rate)
            lines.push(
                t('campaigns.rate', {
                    rate: new Intl.NumberFormat(intl, {
                        maximumFractionDigits: 1,
                    }).format(c.send_rate),
                }),
            );
    }
    const resends = over
        ? null
        : resendText(t, p.waiting, c.progress?.next_retry_at, (at) =>
              tz.format(at),
          );
    const now = controls.actions.filter(
        (a): a is Exclude<CampaignAction, 'delete'> => a !== 'delete',
    );
    return (
        <GroupBox testID="campaign-status">
            <View style={{ gap: spacing.md }}>
                {showName ? (
                    <Text
                        role="heading"
                        selectable
                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                        style={[systemType.title, { color: colors.text }]}
                    >
                        {c.name}
                    </Text>
                ) : null}
                <View
                    style={{
                        flexDirection: 'row',
                        flexWrap: 'wrap',
                        gap: spacing.sm,
                    }}
                >
                    <StatusPill
                        icon={STATUS_ICON[c.status]}
                        tone={statusTone(c.status)}
                        label={statusText(t, c)}
                    />
                    {isActive(c.status) && rt === 'connected' ? (
                        <StatusPill
                            icon={Radio}
                            tone="success"
                            label={t('campaigns.live')}
                        />
                    ) : null}
                </View>
                {lines.map((x) => (
                    <Muted key={x}>{x}</Muted>
                ))}
                {c.status !== 'draft' &&
                p.total > 0 &&
                !(over && !p.pending) ? (
                    <View
                        testID="campaign-progress"
                        accessible
                        accessibilityRole="progressbar"
                        accessibilityLabel={t('campaigns.progress')}
                        accessibilityValue={{
                            min: 0,
                            max: 100,
                            now: Math.round(p.ratio * 100),
                            text: t('campaigns.rowProgress', {
                                done: count(p.done, intl),
                                total: count(p.round, intl),
                            }),
                        }}
                        style={{ gap: 6 }}
                    >
                        <View
                            style={{
                                flexDirection: 'row',
                                alignItems: 'baseline',
                                justifyContent: 'space-between',
                                flexWrap: 'wrap',
                                columnGap: spacing.md,
                            }}
                        >
                            <Text
                                maxFontSizeMultiplier={MAX_FONT_SCALE}
                                style={[
                                    systemType.title,
                                    { color: colors.text },
                                ]}
                            >
                                {percent(p.ratio, intl)}
                            </Text>
                            <Muted>
                                {t('campaigns.rowProgress', {
                                    done: count(p.done, intl),
                                    total: count(p.round, intl),
                                })}
                            </Muted>
                        </View>
                        <ProgressBar
                            done={p.done}
                            failed={p.failed}
                            total={p.round}
                            height={10}
                        />
                    </View>
                ) : null}
                <ProtectionNotice campaign={c} />
                {resends ? (
                    <View testID="campaign-resends" style={{ gap: 2 }}>
                        <Text
                            maxFontSizeMultiplier={MAX_FONT_SCALE}
                            style={[systemType.subhead, { color: colors.text }]}
                        >
                            {resends}
                        </Text>
                        <Muted>{t('campaigns.resends.why')}</Muted>
                    </View>
                ) : null}
                <ResendPlanBlock campaign={c} />
                {c.last_error ? (
                    <Notice
                        testID="campaign-last-error"
                        tone="danger"
                        icon={TriangleAlert}
                        title={t('campaigns.lastErrorTitle')}
                        body={c.last_error}
                    />
                ) : null}
                {controls.readOnly &&
                (c.status === 'draft' || c.status.startsWith('paused')) ? (
                    <Notice tone="warning" title={t('campaigns.readOnly')} />
                ) : null}
                {now.length ? (
                    <View style={{ gap: spacing.xs }}>
                        {now.map((a) => (
                            <SheetButton
                                key={a}
                                testID={`campaign-${a}`}
                                icon={ACTION_ICON[a]}
                                label={t(`campaigns.actions.${a}`)}
                                plain={a === 'cancel'}
                                destructive={a === 'cancel'}
                                loading={controls.pending === a}
                                disabled={controls.busy}
                                onPress={() => controls.ask(a)}
                            />
                        ))}
                    </View>
                ) : null}
            </View>
        </GroupBox>
    );
}

function Muted({ children }: { children: string }) {
    const { colors } = useTheme();
    return (
        <Text
            maxFontSizeMultiplier={MAX_FONT_SCALE}
            style={[systemType.subhead, { color: colors.textMuted }]}
        >
            {children}
        </Text>
    );
}

/** The message with the values one of its recipients gets. */
function Message({
    campaign: c,
    started,
}: {
    campaign: Campaign;
    started: boolean;
}) {
    const { t } = useI18n();
    const can = useCan();
    const { ws } = useApi();
    const headers = useAuthHeaders(ws);
    const numbers = usePhoneNumbers();
    const account = numbers.data?.find(
        (n) => n.id === c.phone_number_id,
    )?.account_id;
    const templates = useTemplateList(account);
    const people = can('contacts.read');
    const recipient = useCampaignRecipient(c.id, people && started);
    const sample = useAudienceSample(c.audience, people && !started);
    const template = templates.data?.find(
        (x) => x.name === c.template_name && x.language === c.template_language,
    );
    const person = started ? recipient.data : sample.data?.contacts[0];
    const contact: SampleContact | undefined = person
        ? {
              ...person,
              name: contactLabel(t, person),
          }
        : undefined;
    if (templates.isPending) return <StateView kind="loading" />;
    return (
        <GroupBox
            title={t('campaigns.message')}
            padded={!template}
            footer={
                template
                    ? contact?.name
                        ? t('campaigns.messageFor', { name: contact.name })
                        : undefined
                    : undefined
            }
        >
            {template ? (
                <TemplatePreviewBubble
                    testID="campaign-message"
                    label={t('campaigns.message')}
                    ws={ws}
                    headers={headers}
                    view={messageView(
                        template,
                        valuesFromParams(c.template_params, shapeOf(template)),
                        contact,
                        (id) => libraryAssetUrl(ws, id),
                    )}
                />
            ) : templates.isError ? (
                <ErrorNotice
                    title={errorMessage(t, templates.error)}
                    onRetry={() => void templates.refetch()}
                />
            ) : (
                <Notice title={t('campaigns.templateGone')} />
            )}
        </GroupBox>
    );
}

function Facts({ campaign: c }: { campaign: Campaign }) {
    const { t } = useI18n();
    const tz = useTimeZone();
    const numbers = usePhoneNumbers();
    const number = numbers.data?.find((n) => n.id === c.phone_number_id);
    const audience = useAudienceName(c.audience);
    return (
        <SheetSection title={t('campaigns.details')}>
            <SheetInfo
                icon={Megaphone}
                label={t('campaigns.wizard.name')}
                value={c.name}
            />
            <SheetInfo
                icon={UsersRound}
                label={t('campaigns.audience')}
                value={
                    audience.name
                        ? `${audience.name} (${audience.kind})`
                        : audience.kind
                }
            />
            <SheetInfo
                icon={LayoutTemplate}
                label={t('campaigns.template')}
                value={`${c.template_name} · ${languageName(c.template_language)}`}
            />
            <SheetInfo
                icon={Hash}
                label={t('campaigns.number')}
                value={
                    number
                        ? `${number.verified_name || number.account_name} · ${number.display_phone_number}`
                        : '–'
                }
            />
            <SheetInfo
                icon={CalendarPlus}
                label={t('campaigns.createdAt')}
                value={tz.format(c.created_at)}
            />
            {c.created_by_api_key ? (
                <SheetInfo
                    icon={KeyRound}
                    label={t('campaigns.suggested.viaApi')}
                    value={c.created_by_api_key.name}
                />
            ) : null}
            {c.started_at ? (
                <SheetInfo
                    icon={CalendarClock}
                    label={t('campaigns.startedAt')}
                    value={tz.format(c.started_at)}
                />
            ) : null}
            {c.finished_at ? (
                <SheetInfo
                    icon={CalendarClock}
                    label={t('campaigns.finishedAt')}
                    value={tz.format(c.finished_at)}
                />
            ) : null}
        </SheetSection>
    );
}

/** Who was not reached: the reasons by size, then each of them. */
function NotReached({ campaign: c }: { campaign: Campaign }) {
    const { t, intl } = useI18n();
    const { spacing } = useTheme();
    const [open, setOpen] = useState(false);
    const analytics = useCampaignAnalytics(c.id, c.status);
    const q = useFailedRecipients(c.id);
    const rows = q.data?.pages.flatMap((p) => p.data) ?? [];
    const total = q.data?.pages[0]?.meta.total ?? rows.length;
    const reasons = Object.entries(analytics.data?.classes ?? {})
        .filter(([k, v]) => k !== 'reached' && v > 0)
        .sort((a, b) => b[1] - a[1]);
    const unreached = reasons.reduce((a, [, v]) => a + v, 0);
    if (!unreached && !rows.length && !q.isError) return null;
    return (
        <>
            {reasons.length ? (
                <GroupBox
                    testID="campaign-unreached"
                    title={t('campaigns.unreachedTitle', {
                        count: count(unreached, intl),
                    })}
                >
                    <View style={{ gap: spacing.lg }}>
                        {reasons.map(([k, v]) => (
                            <AmountRow
                                key={k}
                                testID={`unreached-${k}`}
                                label={unreachedLabel(t, k)}
                                hint={unreachedHint(t, k)}
                                value={count(v, intl)}
                                detail={percent(v / unreached, intl)}
                                ratio={v / unreached}
                                tone="danger"
                            />
                        ))}
                    </View>
                </GroupBox>
            ) : null}
            {q.isError ? (
                <ErrorNotice
                    title={errorMessage(t, q.error)}
                    onRetry={() => void q.refetch()}
                />
            ) : null}
            {rows.length ? (
                <SheetSection title={t('campaigns.failedPeople')}>
                    {(open ? rows : rows.slice(0, 3)).map((r) => (
                        <SheetRow
                            key={r.id}
                            testID={`failed-${r.id}`}
                            title={contactLabel(t, r)}
                            subtitle={[
                                r.name ? contactAddress(r) : null,
                                failureReason(t, r),
                            ]
                                .filter(Boolean)
                                .join('\n')}
                        />
                    ))}
                    {!open && total > 3 ? (
                        <SheetButton
                            plain
                            testID="failed-all"
                            icon={ChevronDown}
                            label={t('campaigns.wizard.showAll', {
                                count: count(total, intl),
                            })}
                            onPress={() => setOpen(true)}
                        />
                    ) : open && q.hasNextPage ? (
                        <SheetButton
                            plain
                            testID="failed-more"
                            icon={ChevronDown}
                            label={t('library.loadMore')}
                            loading={q.isFetchingNextPage}
                            onPress={() => void q.fetchNextPage()}
                        />
                    ) : null}
                </SheetSection>
            ) : null}
        </>
    );
}
