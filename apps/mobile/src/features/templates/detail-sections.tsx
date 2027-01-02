import {
    CheckCheck,
    ChevronDown,
    CircleCheck,
    CircleX,
    Clock,
    Eye,
    Gauge,
    Gift,
    Megaphone,
    MessageCircleReply,
    Pencil,
    Send,
    Tag,
    Workflow,
    type LucideIcon,
} from 'lucide-react-native';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useTheme } from '@/design/theme';
import { Stat } from '@/features/analytics/parts';
import { count, percent } from '@/features/campaigns/model';
import { useI18n } from '@/i18n/i18n';
import type { MessageKey } from '@/i18n/translate';
import {
    ErrorNotice,
    Segmented,
    SheetButton,
    SheetIcon,
    SheetInfo,
    SheetRow,
    SheetSection,
    SheetText,
    StateView,
    type PillTone,
} from '@/ui/kit';

import {
    useTemplateStats,
    useTemplateTimeline,
    type TemplateUsage,
    type TimelineEntry,
} from './api';
import { useTemplateDates } from './dates';
import { statusTone } from './draft';
import { timelineText } from './insight';

/** Rows of the history and of a kind of use before "show all". */
const FIRST = 5;

const PERIODS = ['7', '30', '90', '365'] as const;
type Period = (typeof PERIODS)[number];

/** What was sent with the template in a period; nothing on older servers. */
export function TemplateFigures({ id }: { id: string }) {
    const { t, intl } = useI18n();
    const { spacing } = useTheme();
    const [period, setPeriod] = useState<Period>('30');
    const q = useTemplateStats(id, Number(period));
    const s = q.data;
    if (s === null || (q.isPending && period === '30')) return null;
    const share = (part: number, whole: number) => ({
        value: whole ? percent(part / whole, intl) : '–',
        note: t('campaigns.analytics.partOf', {
            part: count(part, intl),
            whole: count(whole, intl),
        }),
    });
    return (
        <View testID="template-figures" style={{ gap: spacing.sm }}>
            <SheetText kind="heading">{t('templates.figures.title')}</SheetText>
            <Segmented<Period>
                testID="template-period"
                label={t('templates.figures.period')}
                value={period}
                onChange={setPeriod}
                options={PERIODS.map((p) => ({
                    value: p,
                    label: t('campaigns.analytics.days', { count: Number(p) }),
                }))}
            />
            {q.isError ? (
                <ErrorNotice
                    title={errorMessage(t, q.error)}
                    onRetry={() => void q.refetch()}
                />
            ) : !s ? (
                <StateView kind="loading" />
            ) : s.sent + s.failed === 0 ? (
                <SheetText kind="note">{t('templates.figures.none')}</SheetText>
            ) : (
                <>
                    <SheetText>
                        {t('templates.figures.sent', {
                            count: count(s.sent, intl),
                        })}
                    </SheetText>
                    <View
                        style={{
                            flexDirection: 'row',
                            flexWrap: 'wrap',
                            gap: spacing.sm,
                        }}
                    >
                        <Stat
                            testID="template-delivered"
                            icon={CheckCheck}
                            label={t('campaigns.stats.delivered')}
                            {...share(s.delivered, s.sent)}
                        />
                        <Stat
                            testID="template-read"
                            icon={Eye}
                            label={t('campaigns.stats.read')}
                            {...share(s.read, s.delivered)}
                        />
                        <Stat
                            testID="template-replied"
                            icon={MessageCircleReply}
                            label={t('campaigns.stats.replied')}
                            {...share(s.replied, s.delivered)}
                        />
                        <Stat
                            testID="template-failed"
                            icon={CircleX}
                            label={t('campaigns.stats.failed')}
                            value={count(s.failed, intl)}
                            note={t('templates.figures.failedNote')}
                        />
                    </View>
                    <SheetText kind="note">
                        {t('templates.figures.scope')}
                    </SheetText>
                </>
            )}
        </View>
    );
}

/** Where the template is used: each opens; without the right, how many. */
export function TemplateUses({ usage: u }: { usage: TemplateUsage }) {
    const { t } = useI18n();
    const router = useRouter();
    const [all, setAll] = useState(false);
    const open = (path: string) => () => router.push(path as never);
    const status = (s?: string) => {
        if (!s) return undefined;
        const key = `campaigns.status.${s}`;
        const text = t(key as MessageKey);
        return text === key ? undefined : text;
    };
    const line = (...parts: (string | undefined)[]) =>
        parts.filter(Boolean).join(' · ');
    const rows = [
        ...u.automations.map((x) => (
            <SheetRow
                key={`a-${x.id}`}
                testID={`template-use-${x.id}`}
                icon={Workflow}
                title={x.name}
                subtitle={line(
                    t('templates.usage.automation'),
                    x.active === undefined
                        ? undefined
                        : t(
                              x.active
                                  ? 'templates.usage.on'
                                  : 'templates.usage.off',
                          ),
                )}
                chevron
                onPress={open(`/automations/${x.id}`)}
            />
        )),
        ...u.offers.map((x) => (
            <SheetRow
                key={`o-${x.id}`}
                testID={`template-use-${x.id}`}
                icon={Gift}
                title={x.name}
                subtitle={t('templates.usage.offer')}
                chevron
                onPress={open(`/offers/${x.id}`)}
            />
        )),
        ...u.campaigns.map((x) => (
            <SheetRow
                key={`c-${x.id}`}
                testID={`template-use-${x.id}`}
                icon={Megaphone}
                title={x.name}
                subtitle={line(t('templates.usage.campaign'), status(x.status))}
                chevron
                onPress={open(`/campaigns/${x.id}`)}
            />
        )),
    ];
    const more = u.campaign_count - u.campaigns.length;
    const noNames = u.automation_count - u.automations.length;
    const short = !all && rows.length > FIRST + 1;
    const none = !rows.length && more <= 0 && noNames <= 0;
    return (
        <SheetSection
            testID="template-usage"
            title={t('templates.usage.title')}
            footer={
                u.customer_messages
                    ? t('templates.usage.customerMessages')
                    : undefined
            }
        >
            {none ? (
                <SheetInfo
                    icon={Megaphone}
                    label={t('templates.usage.title')}
                    value={t('templates.usage.none')}
                />
            ) : null}
            {short ? rows.slice(0, FIRST) : rows}
            {short ? (
                <SheetButton
                    plain
                    testID="template-usage-all"
                    icon={ChevronDown}
                    label={t('templates.timeline.all', { count: rows.length })}
                    onPress={() => setAll(true)}
                />
            ) : null}
            {noNames > 0 ? (
                <SheetInfo
                    icon={Workflow}
                    label={t('templates.usage.automation')}
                    value={t('templates.usage.automations', { count: noNames })}
                />
            ) : null}
            {more > 0 && !short ? (
                <SheetInfo
                    icon={Megaphone}
                    label={t('templates.usage.campaign')}
                    value={t(
                        u.campaigns.length
                            ? 'templates.usage.moreCampaigns'
                            : 'templates.usage.campaigns',
                        { count: more },
                    )}
                />
            ) : null}
        </SheetSection>
    );
}

function look(e: TimelineEntry): { icon: LucideIcon; tone: PillTone } {
    switch (e.type) {
        case 'submitted':
            return { icon: Send, tone: 'primary' };
        case 'edited':
            return { icon: Pencil, tone: 'primary' };
        case 'quality':
            return {
                icon: Gauge,
                tone:
                    e.to === 'RED'
                        ? 'danger'
                        : e.to === 'YELLOW'
                          ? 'warning'
                          : e.to === 'GREEN'
                            ? 'success'
                            : 'neutral',
            };
        case 'category':
        case 'category_announced':
            return { icon: Tag, tone: 'warning' };
        default: {
            const tone = statusTone(e.to ?? '');
            return {
                tone,
                icon:
                    tone === 'success'
                        ? CircleCheck
                        : tone === 'danger'
                          ? CircleX
                          : Clock,
            };
        }
    }
}

/** What happened to the template, newest first. */
export function TemplateTimeline({ id }: { id: string }) {
    const { t } = useI18n();
    const { spacing } = useTheme();
    const { when, day } = useTemplateDates();
    const [all, setAll] = useState(false);
    const q = useTemplateTimeline(id);
    const rows = (q.data ?? []).flatMap((e) => {
        const text = timelineText(t, e, day);
        return text ? [{ e, text }] : [];
    });
    if (!rows.length) return null;
    const short = !all && rows.length > FIRST + 1;
    return (
        <SheetSection
            testID="template-timeline"
            title={t('templates.timeline.title')}
        >
            {(short ? rows.slice(0, FIRST) : rows).map(({ e, text }, i) => {
                const { icon, tone } = look(e);
                const note = [when(e.at), e.by?.name]
                    .filter(Boolean)
                    .join(' · ');
                return (
                    <View
                        key={`${e.at}-${e.type}-${i}`}
                        accessible
                        accessibilityLabel={[text.title, text.note, note]
                            .filter(Boolean)
                            .join(', ')}
                        style={{
                            flexDirection: 'row',
                            gap: spacing.md,
                            paddingHorizontal: spacing.lg,
                            paddingVertical: 10,
                        }}
                    >
                        <SheetIcon icon={icon} tone={tone} />
                        <View style={{ flex: 1, gap: 2 }}>
                            <SheetText>{text.title}</SheetText>
                            {text.note ? (
                                <SheetText kind="note">{text.note}</SheetText>
                            ) : null}
                            <SheetText kind="note">{note}</SheetText>
                        </View>
                    </View>
                );
            })}
            {short ? (
                <SheetButton
                    plain
                    testID="template-timeline-all"
                    icon={ChevronDown}
                    label={t('templates.timeline.all', { count: rows.length })}
                    onPress={() => setAll(true)}
                />
            ) : null}
        </SheetSection>
    );
}
