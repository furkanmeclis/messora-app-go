import {
    Check,
    ChevronDown,
    Filter,
    Globe,
    History,
    Search,
    Tag,
    UsersRound,
    type LucideIcon,
} from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';

import { useTags } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import { useCampaignAnalytics } from '@/features/analytics/api';
import { formatWhen } from '@/features/notifications/center';
import { useI18n } from '@/i18n/i18n';
import { fold } from '@/i18n/text';
import {
    ChoiceCard,
    FieldFrame,
    MAX_FONT_SCALE,
    Notice,
    RadioMark,
    SheetButton,
    StateView,
    systemType,
    TextField,
    type useFormErrors,
} from '@/ui/kit';

import {
    useAudienceSample,
    useEndedCampaigns,
    useGroups,
    useSegment,
    useSegments,
} from './api';
import {
    AUDIENCE_KINDS,
    audienceOf,
    count,
    RETRY_CLASSES,
    UNREACHED_CLASSES,
    type AudienceKind,
    type UnreachedClass,
    type WizardState,
} from './model';

const ICON: Record<AudienceKind, LucideIcon> = {
    segment: Filter,
    group: UsersRound,
    tag: Tag,
    all: Globe,
    previous: History,
};

const PAGE = 6;

type Option = { id: string; name: string; hint?: string };

/** One row with a mark at its start, round or square. */
function PickRow({
    title,
    hint,
    trailing,
    selected,
    multiple,
    onPress,
    testID,
}: {
    title: string;
    hint?: string;
    trailing?: string;
    selected: boolean;
    multiple?: boolean;
    onPress: () => void;
    testID?: string;
}) {
    const { colors, spacing } = useTheme();
    return (
        <Pressable
            testID={testID}
            role={multiple ? 'checkbox' : 'radio'}
            accessibilityLabel={[title, trailing, hint]
                .filter(Boolean)
                .join(', ')}
            accessibilityState={{ checked: selected }}
            onPress={onPress}
            style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.md,
                minHeight: 48,
                paddingVertical: 8,
                paddingHorizontal: spacing.md,
                borderRadius: 12,
                backgroundColor: selected
                    ? colors.primarySoft
                    : pressed
                      ? colors.surfaceSunken
                      : 'transparent',
            })}
        >
            {multiple ? (
                <View
                    style={{
                        width: 22,
                        height: 22,
                        borderRadius: 6,
                        alignItems: 'center',
                        justifyContent: 'center',
                        borderWidth: selected ? 0 : 1.5,
                        borderColor: colors.borderStrong,
                        backgroundColor: selected
                            ? colors.primary
                            : colors.surface,
                    }}
                >
                    {selected ? (
                        <Check
                            color={colors.onPrimary}
                            size={15}
                            strokeWidth={3}
                        />
                    ) : null}
                </View>
            ) : (
                <RadioMark selected={selected} />
            )}
            <View style={{ flex: 1, gap: 1 }}>
                <Text
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[
                        systemType.callout,
                        {
                            color: selected
                                ? colors.onPrimarySoft
                                : colors.text,
                            fontWeight: selected ? '600' : '400',
                        },
                    ]}
                >
                    {title}
                </Text>
                {hint ? (
                    <Text
                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                        style={[
                            systemType.footnote,
                            { color: colors.textMuted },
                        ]}
                    >
                        {hint}
                    </Text>
                ) : null}
            </View>
            {trailing ? (
                <Text
                    maxFontSizeMultiplier={1.4}
                    style={[
                        systemType.subhead,
                        {
                            color: colors.textMuted,
                            fontVariant: ['tabular-nums'],
                        },
                    ]}
                >
                    {trailing}
                </Text>
            ) : null}
        </Pressable>
    );
}

/** The tags, groups, segments or campaigns to pick one from. */
function Options({
    options,
    loading,
    selected,
    onPick,
    empty,
}: {
    options: Option[];
    loading: boolean;
    selected?: string;
    onPick: (id: string) => void;
    empty: string;
}) {
    const { t } = useI18n();
    const [q, setQ] = useState('');
    const [all, setAll] = useState(false);
    if (loading) return <StateView kind="loading" />;
    if (!options.length) return <Notice title={empty} />;
    const needle = fold(q.trim());
    const found = options.filter(
        (o) => !needle || fold(o.name).includes(needle),
    );
    const shown =
        all || needle
            ? found
            : found.filter((o, i) => i < PAGE || o.id === selected);
    return (
        <View role="radiogroup" style={{ gap: 4 }}>
            {options.length > PAGE ? (
                <TextField
                    testID="wizard-audience-search"
                    label={t('common.search')}
                    icon={Search}
                    value={q}
                    onChangeText={setQ}
                    autoCapitalize="none"
                    autoCorrect={false}
                    style={{ marginBottom: 6 }}
                />
            ) : null}
            {shown.map((o) => (
                <PickRow
                    key={o.id}
                    testID={`wizard-audience-${o.id}`}
                    title={o.name}
                    trailing={o.hint}
                    selected={o.id === selected}
                    onPress={() => onPick(o.id)}
                />
            ))}
            {needle && !found.length ? (
                <Notice title={t('campaigns.wizard.noMatch')} />
            ) : null}
            {shown.length < found.length ? (
                <SheetButton
                    plain
                    icon={ChevronDown}
                    label={t('campaigns.wizard.showAll', {
                        count: found.length,
                    })}
                    onPress={() => setAll(true)}
                />
            ) : null}
        </View>
    );
}

/** The customers an earlier campaign did not reach, by why. */
function PreviousClasses({
    campaignId,
    classes,
    onChange,
}: {
    campaignId: string;
    classes: readonly UnreachedClass[];
    onChange: (c: UnreachedClass[]) => void;
}) {
    const { t, intl } = useI18n();
    const { colors } = useTheme();
    const analytics = useCampaignAnalytics(campaignId);
    const counts = analytics.data?.classes;
    return (
        <View style={{ gap: 4 }}>
            <Text
                role="heading"
                maxFontSizeMultiplier={MAX_FONT_SCALE}
                style={[
                    systemType.subhead,
                    { color: colors.text, fontWeight: '600', marginTop: 4 },
                ]}
            >
                {t('campaigns.previous.classes')}
            </Text>
            {UNREACHED_CLASSES.map((c) => (
                <PickRow
                    key={c}
                    multiple
                    testID={`wizard-class-${c}`}
                    title={t(`campaigns.unreached.${c}`)}
                    hint={t(`campaigns.unreachedHint.${c}`)}
                    trailing={counts ? count(counts[c] ?? 0, intl) : undefined}
                    selected={classes.includes(c)}
                    onPress={() =>
                        onChange(
                            classes.includes(c)
                                ? classes.filter((x) => x !== c)
                                : [...classes, c],
                        )
                    }
                />
            ))}
            <Text
                maxFontSizeMultiplier={MAX_FONT_SCALE}
                style={[
                    systemType.footnote,
                    { color: colors.textMuted, marginTop: 4 },
                ]}
            >
                {t('campaigns.previous.hardBlocks')}
            </Text>
        </View>
    );
}

/**
 * Who receives the campaign: one card per kind of audience, as in the
 * panel, and in the picked card the segment, group, tag or earlier campaign
 * to choose, with the number of contacts.
 */
export function AudienceStep({
    state: s,
    update,
    errors,
}: {
    state: WizardState;
    update: (patch: Partial<WizardState>) => void;
    errors: ReturnType<typeof useFormErrors<string>>;
}) {
    const { t, intl } = useI18n();
    const { spacing } = useTheme();
    const kind = s.audienceKind;
    const tags = useTags();
    const groups = useGroups(kind === 'group');
    const segments = useSegments(kind === 'segment');
    const ended = useEndedCampaigns(kind === 'previous');
    const segment = useSegment(kind === 'segment' ? s.audienceId : undefined);
    const everyone = useAudienceSample({ all: true }, kind === 'all');
    const members = (n: number | undefined) =>
        n === undefined ? undefined : count(n, intl);

    const total =
        kind === 'all'
            ? everyone.data?.total
            : kind === 'tag'
              ? tags.data?.find((x) => x.id === s.audienceId)?.contact_count
              : kind === 'group'
                ? groups.data?.find((x) => x.id === s.audienceId)?.member_count
                : kind === 'segment'
                  ? segment.data?.contact_count
                  : undefined;
    const pick = (id: string) => {
        errors.clear('audience');
        update({
            audienceId: id,
            ...(kind === 'previous' && !s.classes.length
                ? { classes: RETRY_CLASSES }
                : {}),
        });
    };
    const estimate =
        audienceOf(s) && typeof total === 'number' ? (
            <Notice
                testID="wizard-audience-total"
                tone={total > 0 ? 'success' : 'warning'}
                icon={UsersRound}
                title={t('campaigns.wizard.aboutContacts', {
                    count: count(total, intl),
                })}
                body={t('campaigns.wizard.skipsNote')}
            />
        ) : null;

    const inside: Record<AudienceKind, ReactNode> = {
        all: estimate,
        tag: (
            <>
                <Options
                    options={(tags.data ?? []).map((x) => ({
                        id: x.id,
                        name: x.name,
                        hint: members(x.contact_count),
                    }))}
                    loading={tags.isPending}
                    selected={s.audienceId}
                    onPick={pick}
                    empty={t('campaigns.wizard.none.tag')}
                />
                {estimate}
            </>
        ),
        group: (
            <>
                <Options
                    options={(groups.data ?? []).map((x) => ({
                        id: x.id,
                        name: x.name,
                        hint: members(x.member_count),
                    }))}
                    loading={groups.isPending}
                    selected={s.audienceId}
                    onPick={pick}
                    empty={t('campaigns.wizard.none.group')}
                />
                {estimate}
            </>
        ),
        segment: (
            <>
                <Options
                    options={(segments.data ?? []).map((x) => ({
                        id: x.id,
                        name: x.name,
                        hint: members(
                            x.id === s.audienceId
                                ? segment.data?.contact_count
                                : x.contact_count,
                        ),
                    }))}
                    loading={segments.isPending}
                    selected={s.audienceId}
                    onPick={pick}
                    empty={t('campaigns.wizard.none.segment')}
                />
                {estimate}
            </>
        ),
        previous: (
            <>
                <Options
                    options={(ended.data ?? []).map((x) => ({
                        id: x.id,
                        name: x.name,
                        hint: formatWhen(x.finished_at ?? x.created_at, intl),
                    }))}
                    loading={ended.isPending}
                    selected={s.audienceId}
                    onPick={pick}
                    empty={t('campaigns.previous.none')}
                />
                {s.audienceId ? (
                    <PreviousClasses
                        campaignId={s.audienceId}
                        classes={s.classes}
                        onChange={(classes) => {
                            errors.clear('audience');
                            update({ classes });
                        }}
                    />
                ) : null}
            </>
        ),
    };
    return (
        <FieldFrame
            {...errors.field('audience')}
            errorTestID="wizard-audience-error"
        >
            <View
                testID="wizard-audience"
                role="radiogroup"
                accessibilityLabel={t('campaigns.wizard.audienceKind')}
                style={{ gap: spacing.sm }}
            >
                {AUDIENCE_KINDS.map((k) => (
                    <ChoiceCard
                        key={k}
                        testID={`wizard-kind-${k}`}
                        icon={ICON[k]}
                        title={t(`campaigns.wizard.kinds.${k}`)}
                        body={t(`campaigns.wizard.kindHints.${k}`)}
                        selected={k === kind}
                        onPress={() => {
                            if (k === kind) return;
                            errors.clear('audience');
                            update({
                                audienceKind: k,
                                audienceId: undefined,
                                classes: [],
                            });
                        }}
                    >
                        {inside[k]}
                    </ChoiceCard>
                ))}
            </View>
        </FieldFrame>
    );
}
